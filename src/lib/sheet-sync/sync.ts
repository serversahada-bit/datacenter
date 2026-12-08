import "server-only";
import { createHash } from "node:crypto";
import type { RowDataPacket } from "mysql2";
import { db, query } from "@/lib/db";
import { parseSheetId, readSheet, SheetError, type SheetData } from "@/lib/google-sheets";
import { imporSheetTransaksi, type RingkasanImpor } from "@/lib/import/transaksi-sheet";
import { imporSheetTracking, TRACKING_RANGE, type RingkasanTracking } from "@/lib/import/tracking-sheet";
import { nowJakarta } from "@/lib/import/upload-log";
import { formatNumber } from "@/lib/format";
import { jadwalBerikutnya, parseJam, slotDari } from "./jadwal";

// "Tarik otomatis": satu spreadsheet + tab yang dikunci per jenis, ditarik pada jam-jam (WIB) yang dipilih.
// Pengaturan & status disimpan di tabel sheet_auto_sync (lihat sql/sheet_auto_sync.sql).
// Pemicunya src/instrumentation.ts → POST /api/sheet-sync setiap 5 menit → jalankanTerjadwal().

export type JenisSync = "transaksi" | "tracking";
export const OPERATOR_OTOMATIS = "Otomatis";
/** Penanda "sedang jalan" yang lebih lama dari ini dianggap macet (mis. server mati di tengah tarikan). */
const KUNCI_MACET_MENIT = 30;

type Def = {
  menu: string;
  range: string;
  jalankan: (sheet: SheetData, opts: { simpan: boolean; operator: string }) => Promise<string>;
};

const ringkasTransaksi = (h: RingkasanImpor) =>
  `${formatNumber(h.transaksiBaru)} transaksi baru, ${formatNumber(h.transaksiUpdate)} diperbarui; ` +
  `${formatNumber(h.customerBaru)} customer baru, ${formatNumber(h.customerUpdate)} diperbarui.`;

const ringkasTracking = (h: RingkasanTracking) =>
  `${formatNumber(h.baru)} resi baru, ${formatNumber(h.update)} diperbarui.`;

export const DEF_SYNC: Record<JenisSync, Def> = {
  transaksi: {
    menu: "/update-data/google-sheets",
    range: "A1:BK",
    jalankan: async (sheet, opts) => ringkasTransaksi(await imporSheetTransaksi(sheet, opts)),
  },
  tracking: {
    menu: "/update-data/sheets-tracking",
    range: TRACKING_RANGE,
    jalankan: async (sheet, opts) => ringkasTracking(await imporSheetTracking(sheet, opts)),
  },
};

export const SEMUA_JENIS = Object.keys(DEF_SYNC) as JenisSync[];
export const isJenisSync = (s: string): s is JenisSync => s in DEF_SYNC;

type Row = RowDataPacket & {
  jenis: JenisSync;
  link: string;
  spreadsheet_id: string;
  judul: string;
  tab: string;
  jam: string;
  aktif: number;
  terakhir_jalan: string | null;
  status_terakhir: "berhasil" | "gagal" | null;
  pesan_terakhir: string | null;
  pemicu_terakhir: string | null;
  slot_terakhir: string | null;
  hash_terakhir: string | null;
  sedang_jalan: string | null;
  diubah_oleh: string | null;
  diubah_pada: string | null;
};

/** Pengaturan + status yang ditampilkan di halaman. */
export type InfoSync = {
  tabelAda: boolean;
  link: string;
  judul: string;
  tab: string;
  jam: number[];
  aktif: boolean;
  terakhirJalan: string | null;
  status: "berhasil" | "gagal" | null;
  pesan: string | null;
  pemicu: string | null;
  sedangJalan: boolean;
  berikutnya: string | null;
  diubahOleh: string | null;
  diubahPada: string | null;
};

const isNoTable = (e: unknown) => (e as { code?: string } | null)?.code === "ER_NO_SUCH_TABLE";

const batasMacet = () => nowJakarta(new Date(Date.now() - KUNCI_MACET_MENIT * 60_000));

async function bacaBaris(jenis: JenisSync): Promise<Row | null> {
  const rows = await query<Row>("SELECT * FROM sheet_auto_sync WHERE jenis = ?", [jenis]);
  return rows[0] ?? null;
}

export async function getInfoSync(jenis: JenisSync): Promise<InfoSync> {
  let r: Row | null = null;
  let tabelAda = true;
  try {
    r = await bacaBaris(jenis);
  } catch (e) {
    if (!isNoTable(e)) throw e;
    tabelAda = false;
  }
  const jam = parseJam(r?.jam);
  const aktif = !!r && Number(r.aktif) === 1 && !!r.spreadsheet_id;
  return {
    tabelAda,
    link: r?.link ?? "",
    judul: r?.judul ?? "",
    tab: r?.tab ?? "",
    jam,
    aktif,
    terakhirJalan: r?.terakhir_jalan ?? null,
    status: r?.status_terakhir ?? null,
    pesan: r?.pesan_terakhir ?? null,
    pemicu: r?.pemicu_terakhir ?? null,
    sedangJalan: !!r?.sedang_jalan && r.sedang_jalan >= batasMacet(),
    berikutnya: aktif ? jadwalBerikutnya(jam, nowJakarta(), r?.slot_terakhir ?? null) : null,
    diubahOleh: r?.diubah_oleh ?? null,
    diubahPada: r?.diubah_pada ?? null,
  };
}

/** Menu (href) yang tarik otomatisnya aktif tapi tarikan terakhirnya gagal — untuk tanda merah di sidebar. */
export async function getMenuSyncGagal(): Promise<string[]> {
  try {
    const rows = await query<RowDataPacket & { jenis: string }>(
      "SELECT jenis FROM sheet_auto_sync WHERE aktif = 1 AND status_terakhir = 'gagal'",
    );
    return rows.filter((r) => isJenisSync(r.jenis)).map((r) => DEF_SYNC[r.jenis as JenisSync].menu);
  } catch (e) {
    if (!isNoTable(e)) console.error("[sheet-sync]", e);
    return [];
  }
}

export class SyncError extends Error {}

/**
 * Simpan pengaturan. Bila diaktifkan, sheet dicoba dibaca dulu supaya kesalahan link/tab/izin
 * langsung ketahuan saat menyimpan, bukan saat jadwal jalan.
 */
export async function simpanPengaturan(
  jenis: JenisSync,
  input: { link: string; tab: string; jam: number[]; aktif: boolean },
  operator: string,
) {
  const link = input.link.trim();
  const tab = input.tab.trim();
  const id = link ? parseSheetId(link) : null;
  if (link && !id) throw new SyncError("Link Google Sheets tidak valid. Salin link dari address bar browser.");
  if (input.aktif) {
    if (!id) throw new SyncError("Isi link Google Sheets untuk mengaktifkan tarik otomatis.");
    if (!tab) throw new SyncError("Isi nama tab (sheet) yang mau ditarik.");
    if (!input.jam.length) throw new SyncError("Pilih minimal satu jam tarik.");
  }

  let judul = "";
  let tabFix = tab;
  if (id && tab) {
    try {
      const s = await readSheet(id, tab, "A1:A2");
      judul = s.title;
      tabFix = s.tab;
    } catch (e) {
      // Saat menonaktifkan, sheet yang tidak bisa dibaca tidak perlu menghalangi.
      if (input.aktif) throw e;
    }
  }

  const waktu = nowJakarta();
  try {
    // hash_terakhir dikosongkan: tarikan berikutnya selalu memproses sheet penuh.
    await db.query(
      `INSERT INTO sheet_auto_sync (jenis, link, spreadsheet_id, judul, tab, jam, aktif, hash_terakhir, diubah_oleh, diubah_pada)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
       ON DUPLICATE KEY UPDATE link = VALUES(link), spreadsheet_id = VALUES(spreadsheet_id), judul = VALUES(judul),
         tab = VALUES(tab), jam = VALUES(jam), aktif = VALUES(aktif), hash_terakhir = NULL,
         diubah_oleh = VALUES(diubah_oleh), diubah_pada = VALUES(diubah_pada)`,
      [jenis, link, id ?? "", judul, tabFix, input.jam.join(","), input.aktif ? 1 : 0, operator, waktu],
    );
  } catch (e) {
    if (isNoTable(e)) throw new SyncError("Tabel sheet_auto_sync belum dibuat. Jalankan sql/sheet_auto_sync.sql di database.");
    throw e;
  }
}

export type HasilTarik = { status: "berhasil" | "gagal" | "dilewati"; pesan: string; adaPerubahan: boolean };

/**
 * Tarik satu jenis sekarang. `slot` diisi bila dipanggil oleh jadwal (sekali per jam terjadwal);
 * tanpa `slot` = tombol "Tarik sekarang" (selalu diproses penuh walau sheet tidak berubah).
 */
async function tarik(jenis: JenisSync, operator: string, slot: string | null): Promise<HasilTarik> {
  const def = DEF_SYNC[jenis];
  const mulai = nowJakarta();

  // Klaim atomik: hanya satu proses yang bisa menarik pada satu waktu (termasuk saat 2 container hidup
  // bersamaan ketika redeploy), dan satu slot jadwal hanya dijalankan sekali.
  const [res] = slot
    ? await db.query(
        `UPDATE sheet_auto_sync SET sedang_jalan = ?, slot_terakhir = ?
          WHERE jenis = ? AND aktif = 1 AND spreadsheet_id <> ''
            AND (sedang_jalan IS NULL OR sedang_jalan < ?)
            AND (slot_terakhir IS NULL OR slot_terakhir <> ?)`,
        [mulai, slot, jenis, batasMacet(), slot],
      )
    : await db.query(
        `UPDATE sheet_auto_sync SET sedang_jalan = ?
          WHERE jenis = ? AND spreadsheet_id <> '' AND (sedang_jalan IS NULL OR sedang_jalan < ?)`,
        [mulai, jenis, batasMacet()],
      );
  if (!(res as { affectedRows?: number }).affectedRows) {
    return { status: "dilewati", pesan: "Tarikan lain sedang berjalan. Coba lagi sebentar.", adaPerubahan: false };
  }

  const r = (await bacaBaris(jenis))!;
  let hasil: HasilTarik;
  let hash = r.hash_terakhir;
  try {
    const sheet = await readSheet(r.spreadsheet_id, r.tab, def.range);
    hash = createHash("sha256").update(sheet.tab).update("\0").update(JSON.stringify(sheet.values)).digest("hex");
    if (slot && hash === r.hash_terakhir && r.status_terakhir === "berhasil") {
      hasil = { status: "berhasil", pesan: "Tidak ada perubahan di sheet sejak tarikan terakhir.", adaPerubahan: false };
    } else {
      hasil = { status: "berhasil", pesan: await def.jalankan(sheet, { simpan: true, operator }), adaPerubahan: true };
    }
  } catch (e) {
    if (!(e instanceof SheetError)) console.error(`[sheet-sync] ${jenis}`, e);
    hasil = {
      status: "gagal",
      pesan:
        e instanceof SheetError ? e.message : "Terjadi kesalahan saat memproses data. Tidak ada data yang disimpan.",
      adaPerubahan: false,
    };
  }

  await db.query(
    `UPDATE sheet_auto_sync
        SET sedang_jalan = NULL, terakhir_jalan = ?, status_terakhir = ?, pesan_terakhir = ?, pemicu_terakhir = ?,
            hash_terakhir = ?
      WHERE jenis = ?`,
    [nowJakarta(), hasil.status, hasil.pesan, operator, hasil.status === "berhasil" ? hash : r.hash_terakhir, jenis],
  );
  return hasil;
}

/** Tombol "Tarik sekarang". */
export async function tarikSekarang(jenis: JenisSync, operator: string) {
  try {
    return await tarik(jenis, operator, null);
  } catch (e) {
    if (isNoTable(e)) throw new SyncError("Tabel sheet_auto_sync belum dibuat. Jalankan sql/sheet_auto_sync.sql di database.");
    throw e;
  }
}

/** Dipanggil pemicu tiap 5 menit: jalankan jenis yang aktif dan jamnya sudah tiba (sekali per jam terjadwal). */
export async function jalankanTerjadwal() {
  let rows: Row[];
  try {
    rows = await query<Row>("SELECT * FROM sheet_auto_sync WHERE aktif = 1 AND spreadsheet_id <> ''");
  } catch (e) {
    if (isNoTable(e)) return [];
    throw e;
  }
  const now = nowJakarta();
  const slot = slotDari(now);
  const jamSekarang = Number(now.slice(11, 13));
  const hasil: ({ jenis: JenisSync } & HasilTarik)[] = [];
  for (const r of rows) {
    if (!isJenisSync(r.jenis)) continue;
    if (!parseJam(r.jam).includes(jamSekarang) || r.slot_terakhir === slot) continue;
    hasil.push({ jenis: r.jenis, ...(await tarik(r.jenis, OPERATOR_OTOMATIS, slot)) });
  }
  return hasil;
}
