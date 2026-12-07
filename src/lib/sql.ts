// Potongan SQL yang dipakai bersama oleh banyak query.
// Hanya berisi nama kolom/alias dari kode kita sendiri — nilai dari user selalu lewat parameter `?`.

/**
 * Ubah kolom teks berisi angka menjadi angka.
 * Data dari Google Sheets tidak seragam: "380000", "19.000,00" (format Indonesia).
 * Bila ada koma → titik dibuang (pemisah ribuan) dan koma jadi titik desimal.
 * (Aplikasi PHP lama membaca "19.000,00" sebagai 19.)
 */
export function num(col: string) {
  return `COALESCE(CASE WHEN ${col} LIKE '%,%' THEN REPLACE(REPLACE(${col}, '.', ''), ',', '.') ELSE ${col} END + 0, 0)`;
}

/** Omset bersih satu transaksi = total harga + ongkir + fee − diskon (sama seperti aplikasi PHP). */
export function omsetSql(a = "dt") {
  return `(${num(`${a}.total_harga`)} + ${num(`${a}.ongkir`)} + ${num(`${a}.fee`)} - ${num(`${a}.diskon`)})`;
}

/** Transaksi yang dihapus lewat menu "Hapus Transaksi" ditandai st_transaksi = 1 dan disembunyikan. */
export function aktif(a = "dt") {
  return `${a}.st_transaksi IS NULL`;
}

/** Nomor HP customer tanpa "+" dan spasi — dipakai untuk mencocokkan ke data_transaksi.contack. */
export function hpBersih(col = "c.hp_customer") {
  return `REPLACE(REPLACE(${col}, '+', ''), ' ', '')`;
}

/** Escape karakter khusus LIKE lalu bungkus dengan %…%. */
export function likeParam(s: string) {
  return `%${s.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
}

export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_RE = /^\d{4}-\d{2}$/;

/** Ambil satu nilai string dari searchParams (dibatasi panjangnya). */
export function spStr(sp: Record<string, string | string[] | undefined>, key: string, max = 100) {
  const v = sp[key];
  const s = (Array.isArray(v) ? v[0] : v)?.trim();
  return s ? s.slice(0, max) : undefined;
}

/**
 * Ambil banyak nilai dari searchParams (filter pilihan ganda, mis. `?cs=A&cs=B`).
 * Nilai kosong dibuang, duplikat dihapus, jumlah & panjang dibatasi.
 */
export function spList(sp: Record<string, string | string[] | undefined>, key: string, max = 100, maxItems = 300) {
  const v = sp[key];
  const arr = Array.isArray(v) ? v : v === undefined ? [] : [v];
  const out = new Set<string>();
  for (const raw of arr) {
    const s = raw.trim();
    if (s) out.add(s.slice(0, max));
    if (out.size >= maxItems) break;
  }
  return [...out];
}

/** URLSearchParams → objek seperti searchParams halaman (kunci berulang jadi array). */
export function spFromUrl(params: URLSearchParams) {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}

export function spDate(sp: Record<string, string | string[] | undefined>, key: string) {
  const s = spStr(sp, key, 10);
  return s && DATE_RE.test(s) ? s : undefined;
}

export function spPage(sp: Record<string, string | string[] | undefined>) {
  return Math.max(1, Math.min(100000, Number(spStr(sp, "page")) || 1));
}

/** Tanggal hari ini (zona Asia/Jakarta) dalam format YYYY-MM-DD. */
export function todayJakarta() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}
