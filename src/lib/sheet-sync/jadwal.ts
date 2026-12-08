// Helper jadwal "Tarik otomatis" — tanpa akses server, jadi bisa dipakai juga di komponen client.

export const JAM_SEMUA = Array.from({ length: 24 }, (_, i) => i);

/** Tombol cepat "tiap N jam" (mulai jam 00). */
export const PRESET_JAM = [1, 2, 3, 4, 6, 12] as const;

export const tiapJam = (n: number) => JAM_SEMUA.filter((j) => j % n === 0);

/** "8,12,16" → [8, 12, 16] (hanya 0–23, unik, urut). */
export function parseJam(s: string | null | undefined): number[] {
  const list = (s ?? "")
    .split(",")
    .map((x) => x.trim())
    .filter((x) => /^\d{1,2}$/.test(x))
    .map(Number)
    .filter((n) => n >= 0 && n <= 23);
  return [...new Set(list)].sort((a, b) => a - b);
}

export const labelJam = (j: number) => `${String(j).padStart(2, "0")}:00`;

/** Ringkasan jadwal untuk ditampilkan, mis. "tiap 3 jam" atau "08:00, 12:00, 16:00". */
export function ringkasJadwal(jam: number[]) {
  if (!jam.length) return "belum dipilih";
  for (const n of PRESET_JAM) {
    const t = tiapJam(n);
    if (t.length === jam.length && t.every((j, i) => j === jam[i])) return n === 1 ? "tiap jam" : `tiap ${n} jam`;
  }
  return jam.map(labelJam).join(", ");
}

/** Slot jadwal = tanggal + jam (WIB), mis. "2026-12-08 14". `now` berformat "YYYY-MM-DD HH:mm:ss" (WIB). */
export const slotDari = (now: string) => now.slice(0, 13);

/**
 * Kapan tarikan otomatis berikutnya. `now` = waktu sekarang WIB ("YYYY-MM-DD HH:mm:ss"),
 * `slotTerakhir` = slot yang sudah dijalankan.
 */
export function jadwalBerikutnya(jam: number[], now: string, slotTerakhir: string | null) {
  if (!jam.length) return null;
  const h = Number(now.slice(11, 13));
  if (jam.includes(h) && slotTerakhir !== slotDari(now)) return "sebentar lagi (dalam ±5 menit)";
  const next = jam.find((j) => j > h);
  return next !== undefined ? `hari ini ${labelJam(next)} WIB` : `besok ${labelJam(jam[0])} WIB`;
}
