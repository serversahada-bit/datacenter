import "server-only";
import type { RowDataPacket } from "mysql2";
import { db, query } from "@/lib/db";
import { statusGroupSql, type StatusGroup } from "@/lib/status-paket";
import { aktif, likeParam, num, omsetSql, spDate, spList, spPage, spStr } from "@/lib/sql";

export const PAGE_SIZE = 25;
/** Batas baris untuk download Excel, supaya server tidak kehabisan memori. */
export const EXPORT_LIMIT = 60000;

export type Pembayaran = "lunas" | "belum";

/**
 * Filter List Transaksi. Tim, channel, produk, dan status bisa dipilih lebih dari satu
 * (seperti aplikasi PHP): dalam satu filter digabung dengan OR, antar filter dengan AND.
 * Array kosong = tidak difilter.
 */
export type TransaksiFilter = {
  q?: string;
  cs: string[];
  adv: string[];
  kcs: string[];
  kadv: string[];
  channel: string[];
  produk: string[];
  dari?: string;
  sampai?: string;
  status: StatusGroup[];
  bayar?: Pembayaran;
  page: number;
};

const STATUS_VALUES: StatusGroup[] = ["selesai", "proses", "retur", "kosong"];
const LIST_KEYS = ["cs", "adv", "kcs", "kadv", "channel", "produk", "status"] as const;
const SINGLE_KEYS = ["q", "dari", "sampai", "bayar"] as const;
type ListKey = (typeof LIST_KEYS)[number];

/** Baca & bersihkan filter dari query string URL (kunci berulang, mis. `?cs=A&cs=B`). */
export function parseFilter(sp: Record<string, string | string[] | undefined>): TransaksiFilter {
  const bayar = spStr(sp, "bayar") as Pembayaran | undefined;
  return {
    q: spStr(sp, "q"),
    cs: spList(sp, "cs"),
    adv: spList(sp, "adv"),
    kcs: spList(sp, "kcs"),
    kadv: spList(sp, "kadv"),
    channel: spList(sp, "channel"),
    produk: spList(sp, "produk"),
    dari: spDate(sp, "dari"),
    sampai: spDate(sp, "sampai"),
    status: spList(sp, "status").filter((s): s is StatusGroup => STATUS_VALUES.includes(s as StatusGroup)),
    bayar: bayar === "lunas" || bayar === "belum" ? bayar : undefined,
    page: spPage(sp),
  };
}

export function hasFilter(f: TransaksiFilter) {
  return SINGLE_KEYS.some((k) => f[k] !== undefined) || LIST_KEYS.some((k) => f[k].length > 0);
}

/** Ada filter tim/channel/produk yang aktif (untuk membuka panel filter lanjutan). */
export function hasAdvancedFilter(f: TransaksiFilter) {
  return LIST_KEYS.some((k: ListKey) => k !== "status" && f[k].length > 0);
}

/** Query string dari filter (tanpa halaman). */
export function filterToParams(f: TransaksiFilter) {
  const p = new URLSearchParams();
  for (const k of ["q", "dari", "sampai"] as const) {
    const v = f[k];
    if (v) p.set(k, v);
  }
  for (const k of LIST_KEYS) for (const v of f[k]) p.append(k, v);
  if (f.bayar) p.set("bayar", f.bayar);
  return p;
}

function buildWhere(f: TransaksiFilter, range?: { dari?: string; sampai?: string }) {
  const where: string[] = [aktif()];
  const params: unknown[] = [];
  const dari = range ? range.dari : f.dari;
  const sampai = range ? range.sampai : f.sampai;

  if (f.q) {
    const like = likeParam(f.q);
    where.push("(dt.kode_booking LIKE ? OR dt.resi LIKE ? OR dt.first_name LIKE ? OR dt.contack LIKE ?)");
    params.push(like, like, like, like);
  }
  // Array sebagai parameter `IN (?)` dijabarkan mysql2 menjadi daftar nilai yang di-escape.
  if (f.cs.length) {
    where.push("dt.cs IN (?)");
    params.push(f.cs);
  }
  if (f.adv.length) {
    where.push("dt.adv IN (?)");
    params.push(f.adv);
  }
  if (f.kcs.length) {
    where.push("dt.cs IN (SELECT nama_cs FROM data_cs WHERE jenis_kelompok_cs IN (?))");
    params.push(f.kcs);
  }
  if (f.kadv.length) {
    where.push("dt.adv IN (SELECT nama_adv FROM data_adv WHERE jenis_kelompok_adv IN (?))");
    params.push(f.kadv);
  }
  if (f.channel.length) {
    // Channel → kelompok ADV (data_channel) → nama ADV (data_adv), sama seperti aplikasi PHP.
    where.push(
      `dt.adv IN (SELECT a.nama_adv FROM data_adv a
                    JOIN data_channel ch ON ch.kelompok_adv = a.jenis_kelompok_adv
                   WHERE ch.kelompok_channel IN (?))`,
    );
    params.push(f.channel);
  }
  if (f.produk.length) {
    // Transaksi cocok bila salah satu dari barang_1 … barang_5 termasuk produk yang dipilih.
    where.push(
      "(dt.barang_1 IN (?) OR dt.barang_2 IN (?) OR dt.barang_3 IN (?) OR dt.barang_4 IN (?) OR dt.barang_5 IN (?))",
    );
    params.push(f.produk, f.produk, f.produk, f.produk, f.produk);
  }
  if (dari) {
    where.push("dt.tanggal_proses >= ?");
    params.push(dari);
  }
  if (sampai) {
    where.push("dt.tanggal_proses <= ?");
    params.push(sampai);
  }
  if (f.status.length) {
    const parts = f.status.map(statusGroupSql);
    where.push("(" + parts.map((s) => `(${s.sql})`).join(" OR ") + ")");
    for (const s of parts) params.push(...s.params);
  }
  if (f.bayar === "lunas") where.push("n.id_tracking IS NOT NULL");
  if (f.bayar === "belum") where.push("n.id_tracking IS NULL");

  return {
    sql: "WHERE " + where.join(" AND "),
    params,
    needsTracking: f.status.length > 0,
    needsNinja: !!f.bayar,
  };
}

const JOIN_TRACKING = "LEFT JOIN tracking t ON t.tracking_id = dt.resi";
// excel_ninja_express berisi resi yang dananya sudah cair → "Sudah terbayar".
const JOIN_NINJA = "LEFT JOIN excel_ninja_express n ON n.id_tracking = dt.resi AND dt.resi <> ''";

/** Kolom lengkap satu transaksi (dipakai daftar, detail, dan Excel). */
const SELECT_FULL = `
  dt.id, dt.kode_booking, dt.tanggal_proses, dt.time_stamp, dt.first_name, dt.contack,
  dt.alamat, dt.kecamatan, dt.kota, dt.provinsi,
  dt.barang_1, dt.jumlah_1, dt.harga_1, dt.barang_2, dt.jumlah_2, dt.harga_2,
  dt.barang_3, dt.jumlah_3, dt.harga_3, dt.barang_4, dt.jumlah_4, dt.harga_4,
  dt.barang_5, dt.jumlah_5, dt.harga_5,
  ${num("dt.total_harga")} AS total_harga, ${num("dt.ongkir")} AS ongkir,
  ${num("dt.fee")} AS fee, ${num("dt.diskon")} AS diskon, ${omsetSql()} AS omset,
  dt.cs, dt.adv,
  (SELECT jenis_kelompok_cs FROM data_cs WHERE nama_cs = dt.cs LIMIT 1) AS kelompok_cs,
  (SELECT jenis_kelompok_adv FROM data_adv WHERE nama_adv = dt.adv LIMIT 1) AS kelompok_adv,
  dt.tipe_pembayaran,
  (SELECT nama_ringkas_cara_bayar FROM data_cara_bayar WHERE nama_asli_cara_bayar = dt.tipe_pembayaran LIMIT 1) AS cara_bayar,
  dt.ekspedisi, dt.resi, dt.ro, dt.promo, dt.keterangan, dt.hadiah, dt.gudang,
  t.status_paket, t.tgl_st_terakhir,
  (n.id_tracking IS NOT NULL) AS lunas`;

export type TransaksiRow = {
  id: number;
  kode_booking: string;
  tanggal_proses: string | null;
  time_stamp: string | null;
  first_name: string | null;
  contack: string | null;
  alamat: string | null;
  kecamatan: string | null;
  kota: string | null;
  provinsi: string | null;
  total_harga: number;
  ongkir: number;
  fee: number;
  diskon: number;
  omset: number;
  cs: string | null;
  adv: string | null;
  kelompok_cs: string | null;
  kelompok_adv: string | null;
  tipe_pembayaran: string | null;
  cara_bayar: string | null;
  ekspedisi: string | null;
  resi: string | null;
  ro: string | null;
  promo: string | null;
  keterangan: string | null;
  hadiah: string | null;
  gudang: string | null;
  status_paket: string | null;
  tgl_st_terakhir: string | null;
  lunas: number;
} & {
  [K in `${"barang" | "jumlah" | "harga"}_${1 | 2 | 3 | 4 | 5}`]: string | null;
};

/** Daftar produk dalam satu transaksi (barang_1 … barang_5). */
export function produkList(r: TransaksiRow) {
  const out: { barang: string; jumlah: string | null; harga: string | null }[] = [];
  for (const i of [1, 2, 3, 4, 5] as const) {
    const b = r[`barang_${i}`]?.trim();
    if (b) out.push({ barang: b, jumlah: r[`jumlah_${i}`], harga: r[`harga_${i}`] });
  }
  return out;
}

type Totals = RowDataPacket & { n: number; omset: number | null; barang: number | null };

async function totals(f: TransaksiFilter, range?: { dari?: string; sampai?: string }) {
  const w = buildWhere(f, range);
  const [t] = await query<Totals>(
    `SELECT COUNT(*) AS n, SUM(${omsetSql()}) AS omset,
            SUM(${num("dt.jumlah_1")} + ${num("dt.jumlah_2")} + ${num("dt.jumlah_3")} + ${num("dt.jumlah_4")} + ${num("dt.jumlah_5")}) AS barang
       FROM data_transaksi dt
       ${w.needsTracking ? JOIN_TRACKING : ""}
       ${w.needsNinja ? JOIN_NINJA : ""}
       ${w.sql}`,
    w.params,
  );
  return { n: Number(t?.n ?? 0), omset: Number(t?.omset ?? 0), barang: Number(t?.barang ?? 0) };
}

/** Periode pembanding: rentang dengan panjang sama tepat sebelum periode yang dipilih. */
export function previousRange(dari: string, sampai: string) {
  const d0 = Date.parse(dari + "T00:00:00Z");
  const d1 = Date.parse(sampai + "T00:00:00Z");
  if (!(d1 >= d0)) return null;
  const days = Math.round((d1 - d0) / 86400000) + 1;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
  return { dari: iso(d0 - days * 86400000), sampai: iso(d0 - 86400000), days };
}

export async function getTransaksi(f: TransaksiFilter) {
  const w = buildWhere(f);
  const offset = (f.page - 1) * PAGE_SIZE;
  const prev = f.dari && f.sampai ? previousRange(f.dari, f.sampai) : null;

  const [rows, sum, prevSum] = await Promise.all([
    query<RowDataPacket & TransaksiRow>(
      `SELECT ${SELECT_FULL}
         FROM data_transaksi dt
         ${JOIN_TRACKING}
         ${JOIN_NINJA}
         ${w.sql}
        ORDER BY dt.tanggal_proses DESC, dt.id DESC
        LIMIT ? OFFSET ?`,
      [...w.params, PAGE_SIZE, offset],
    ),
    totals(f),
    prev ? totals(f, prev) : Promise.resolve(null),
  ]);

  return {
    rows: rows as TransaksiRow[],
    total: sum.n,
    omset: sum.omset,
    barang: sum.barang,
    pages: Math.max(1, Math.ceil(sum.n / PAGE_SIZE)),
    pembanding: prev && prevSum ? { ...prev, ...prevSum } : null,
  };
}

/** Semua baris sesuai filter, untuk download Excel (terlama dulu, seperti aplikasi PHP). */
export async function getTransaksiExport(f: TransaksiFilter) {
  const w = buildWhere(f);
  const rows = await query<RowDataPacket & TransaksiRow>(
    `SELECT ${SELECT_FULL}
       FROM data_transaksi dt
       ${JOIN_TRACKING}
       ${JOIN_NINJA}
       ${w.sql}
      ORDER BY dt.tanggal_proses ASC, dt.id ASC
      LIMIT ?`,
    [...w.params, EXPORT_LIMIT + 1],
  );
  return { rows: rows.slice(0, EXPORT_LIMIT) as TransaksiRow[], truncated: rows.length > EXPORT_LIMIT };
}

export async function getTransaksiByKode(kode: string) {
  const rows = await query<RowDataPacket & TransaksiRow>(
    `SELECT ${SELECT_FULL}
       FROM data_transaksi dt
       ${JOIN_TRACKING}
       ${JOIN_NINJA}
      WHERE dt.kode_booking = ? AND ${aktif()}
      LIMIT 1`,
    [kode],
  );
  return (rows[0] as TransaksiRow | undefined) ?? null;
}

/** Tandai transaksi sebagai dihapus (st_transaksi = 1), sama seperti aplikasi PHP. */
export async function hapusTransaksi(kode: string) {
  const [res] = await db.query(
    "UPDATE data_transaksi SET st_transaksi = 1 WHERE kode_booking = ? AND st_transaksi IS NULL",
    [kode],
  );
  return (res as { affectedRows?: number }).affectedRows ?? 0;
}
