// Fungsi bantu untuk membaca data impor (Google Sheets / Excel ekspedisi).
// Tidak menyentuh database, jadi aman dipakai di mana saja dan mudah dites.

const BULAN: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, peb: 2, februari: 2, pebruari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agus: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

export type Tanggal = { date: string; time: string | null };

const p2 = (n: number) => String(n).padStart(2, "0");

function build(y: number, mo: number, d: number, h?: string, mi?: string, s?: string): Tanggal | null {
  if (y < 100) y += 2000;
  if (y < 1990 || y > 2100 || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCMonth() !== mo - 1) return null; // mis. 31/02
  const date = `${y}-${p2(mo)}-${p2(d)}`;
  if (h === undefined) return { date, time: null };
  const hh = Number(h), mm = Number(mi ?? 0), ss = Number(s ?? 0);
  if (hh > 23 || mm > 59 || ss > 59) return { date, time: null };
  return { date, time: `${p2(hh)}:${p2(mm)}:${p2(ss)}` };
}

function fromUtcDate(d: Date): Tanggal | null {
  if (Number.isNaN(d.getTime())) return null;
  const t = build(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  if (!t) return null;
  const time = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
  return { date: t.date, time: time === "00:00:00" ? null : time };
}

const TIME = String.raw`(?:[ T]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?`;
const RE_DMY = new RegExp(String.raw`^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4}|\d{2})${TIME}`);
const RE_YMD = new RegExp(String.raw`^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})${TIME}`);
const RE_D_MON_Y = new RegExp(String.raw`^(\d{1,2})[\s\-]+([A-Za-z]+)\.?[\s\-]+(\d{4})${TIME}`);
const RE_MON_D_Y = new RegExp(String.raw`^([A-Za-z]+)\.?\s+(\d{1,2})\s+(\d{4})${TIME}`);

/**
 * Baca tanggal dari berbagai format yang muncul di sheet & file ekspedisi:
 * "14/09/2025 10:22:01", "14-09-2025", "2025-09-14 10:22", "14 September 2025",
 * "14 Agustus 2025", nomor seri Excel (45914), atau objek Date dari file Excel.
 * Format dengan garis miring selalu dibaca hari/bulan/tahun (seperti aplikasi PHP).
 */
export function parseTanggal(input: unknown): Tanggal | null {
  if (input == null) return null;
  if (input instanceof Date) return fromUtcDate(input);
  if (typeof input === "number") return fromSerial(input);

  let s = String(input).replace(/ /g, " ").trim();
  if (!s) return null;
  if (/^\d{5}(\.\d+)?$/.test(s)) return fromSerial(Number(s));

  s = s.replace(/^[A-Za-z]+,\s*/, "").replace(/,/g, " ").replace(/\s+/g, " ").trim();
  let m = s.match(RE_YMD);
  if (m) return build(+m[1], +m[2], +m[3], m[4], m[5], m[6]);
  m = s.match(RE_DMY);
  if (m) return build(+m[3], +m[2], +m[1], m[4], m[5], m[6]);
  m = s.match(RE_D_MON_Y);
  if (m) {
    const mo = BULAN[m[2].toLowerCase()];
    return mo ? build(+m[3], mo, +m[1], m[4], m[5], m[6]) : null;
  }
  m = s.match(RE_MON_D_Y);
  if (m) {
    const mo = BULAN[m[1].toLowerCase()];
    return mo ? build(+m[3], mo, +m[2], m[4], m[5], m[6]) : null;
  }
  return null;
}

/** Nomor seri tanggal Excel / Google Sheets (hari sejak 30-12-1899). */
function fromSerial(n: number): Tanggal | null {
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null;
  return fromUtcDate(new Date(Math.round((n - 25569) * 86400) * 1000));
}

/** "YYYY-MM-DD" atau null. */
export function toDate(t: Tanggal | null) {
  return t?.date ?? null;
}

/** "YYYY-MM-DD HH:MM:SS" atau null. */
export function toDateTime(t: Tanggal | null) {
  return t ? `${t.date} ${t.time ?? "00:00:00"}` : null;
}

/**
 * Nomor HP customer dalam format +62… (aturan aplikasi PHP):
 * 0812… → +62812…, 62812… → +62812…, 812… → +62812…, sisanya apa adanya.
 */
export function normalizeHp(raw: string) {
  const hp = raw.trim();
  if (hp.startsWith("+")) return hp;
  if (hp.startsWith("0")) return "+62" + hp.slice(1);
  if (hp.startsWith("6")) return "+" + hp;
  if (hp.startsWith("8")) return "+62" + hp;
  return hp;
}

/** Kode klasifikasi dari jumlah order: 1–4 Silver, 5–10 Gold, >10 Platinum. */
export function klasifikasiDariRo(n: number) {
  if (n >= 1 && n <= 4) return "1";
  if (n >= 5 && n <= 10) return "2";
  if (n > 10) return "3";
  return "";
}

/** Teks sel Excel (exceljs) → string. */
export function cellText(v: unknown): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString();
  if (typeof v === "object") {
    const o = v as { text?: unknown; result?: unknown; richText?: { text: string }[]; error?: string };
    if (Array.isArray(o.richText)) return o.richText.map((r) => r.text).join("").trim();
    if (o.result !== undefined) return cellText(o.result);
    if (o.text !== undefined) return cellText(o.text);
    return "";
  }
  return String(v).trim();
}

/** Nilai mentah sel Excel (untuk tanggal: Date/number dipertahankan). */
export function cellRaw(v: unknown): unknown {
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as { result?: unknown };
    if (o.result !== undefined) return o.result;
    return cellText(v);
  }
  return typeof v === "string" ? v.trim() : v;
}

/** Bagi array menjadi potongan. */
export function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}
