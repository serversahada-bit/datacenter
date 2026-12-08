import { hostname } from "node:os";
import { sheetSyncToken } from "./token";

// Pemicu "Tarik otomatis": selama server Next.js menyala, setiap 5 menit memanggil
// POST /api/sheet-sync di server ini sendiri. Route itulah yang memutuskan apakah jadwalnya sudah tiba.
// (Logika impor tidak dipanggil langsung dari sini karena modulnya khusus lapisan server React.)
//
// Aktif otomatis di mode produksi (`next start`). Atur lewat SHEET_SYNC_SCHEDULER=on/off.

const INTERVAL_MS = 5 * 60_000;
const JEDA_AWAL_MS = 60_000;

export function startSheetSyncScheduler() {
  const g = globalThis as unknown as { __sheetSyncScheduler?: boolean };
  if (g.__sheetSyncScheduler) return;
  g.__sheetSyncScheduler = true;

  const mode = process.env.SHEET_SYNC_SCHEDULER?.trim().toLowerCase();
  const aktif = mode ? mode === "on" : process.env.NODE_ENV === "production";
  if (!aktif) return;

  const token = sheetSyncToken();
  if (!token) {
    console.warn("[sheet-sync] SESSION_SECRET kosong — tarik otomatis tidak dijalankan.");
    return;
  }

  const port = process.env.PORT || "3000";
  const kandidat = process.env.SHEET_SYNC_URL
    ? [process.env.SHEET_SYNC_URL.replace(/\/+$/, "")]
    : [`http://127.0.0.1:${port}`, `http://${hostname()}:${port}`];
  let base: string | null = null;
  let berjalan = false;

  async function panggil(url: string) {
    const res = await fetch(`${url}/api/sheet-sync`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) console.error(`[sheet-sync] ${url} → HTTP ${res.status}`);
  }

  async function tick() {
    if (berjalan) return; // tarikan sebelumnya belum selesai
    berjalan = true;
    try {
      if (base) {
        await panggil(base);
        return;
      }
      let galat: unknown;
      for (const url of kandidat) {
        try {
          await panggil(url);
          base = url;
          return;
        } catch (e) {
          galat = e;
        }
      }
      console.error("[sheet-sync] server tidak bisa dihubungi:", (galat as Error)?.message ?? galat);
    } catch (e) {
      base = null; // coba semua alamat lagi pada tick berikutnya
      console.error("[sheet-sync]", (e as Error)?.message ?? e);
    } finally {
      berjalan = false;
    }
  }

  setTimeout(tick, JEDA_AWAL_MS).unref();
  setInterval(tick, INTERVAL_MS).unref();
  console.log("[sheet-sync] tarik otomatis Google Sheets: pemeriksaan jadwal tiap 5 menit.");
}
