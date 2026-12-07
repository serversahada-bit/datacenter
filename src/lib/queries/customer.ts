import "server-only";
import type { RowDataPacket } from "mysql2";
import { db, query } from "@/lib/db";
import { aktif, hpBersih, likeParam, num, omsetSql, spDate, spPage, spStr } from "@/lib/sql";

export const CUSTOMER_PAGE_SIZE = 25;
export const CUSTOMER_EXPORT_LIMIT = 50000;

/** Kode klasifikasi di kolom data_customer.klasifikasi. */
export const KLASIFIKASI: Record<string, string> = { "1": "Silver", "2": "Gold", "3": "Platinum" };

/** Customer dari marketplace tidak dihitung sebagai repeat order (sama seperti aplikasi PHP). */
const MARKETPLACE = ["Shopee", "TikTok", "Lazada", "Tokopedia"];

export type CustomerFilter = {
  q?: string;
  dari?: string;
  sampai?: string;
  /** Hanya customer repeat order (RO) */
  ro?: boolean;
  klas?: "1" | "2" | "3" | "belum";
  page: number;
};

export function parseCustomerFilter(sp: Record<string, string | string[] | undefined>): CustomerFilter {
  const klas = spStr(sp, "klas");
  return {
    q: spStr(sp, "q"),
    dari: spDate(sp, "dari"),
    sampai: spDate(sp, "sampai"),
    ro: spStr(sp, "ro") === "1",
    klas: klas === "1" || klas === "2" || klas === "3" || klas === "belum" ? klas : undefined,
    page: spPage(sp),
  };
}

export function customerFilterParams(f: CustomerFilter) {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.dari) p.set("dari", f.dari);
  if (f.sampai) p.set("sampai", f.sampai);
  if (f.ro) p.set("ro", "1");
  if (f.klas) p.set("klas", f.klas);
  return p;
}

function buildWhere(f: CustomerFilter) {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.q) {
    const digits = f.q.replace(/[^\d]/g, "");
    // Nomor HP: cocokkan angka saja (abaikan +, spasi, dan awalan 0 → 62)
    if (digits.length >= 5 && digits.length >= f.q.replace(/\s/g, "").length - 1) {
      const d = digits.startsWith("0") ? "62" + digits.slice(1) : digits;
      where.push("c.hp_customer LIKE ?");
      params.push(likeParam(d));
    } else {
      where.push("c.nama_customer LIKE ?");
      params.push(likeParam(f.q));
    }
  }
  if (f.dari) {
    where.push("c.tgl_terakhir >= ?");
    params.push(f.dari);
  }
  if (f.sampai) {
    where.push("c.tgl_terakhir < ? + INTERVAL 1 DAY");
    params.push(f.sampai);
  }
  if (f.ro) {
    where.push("c.tgl_reg <> c.tgl_terakhir AND COALESCE(c.adv, '') NOT IN (?)");
    params.push(MARKETPLACE);
  }
  if (f.klas === "belum") where.push("(c.klasifikasi IS NULL OR c.klasifikasi = '')");
  else if (f.klas) {
    where.push("c.klasifikasi = ?");
    params.push(f.klas);
  }
  return { sql: where.length ? "WHERE " + where.join(" AND ") : "", params };
}

type CustomerBase = {
  id_customer: number;
  nama_customer: string | null;
  alamat_customer: string | null;
  hp_customer: string | null;
  desa: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  tgl_reg: string | null;
  tgl_terakhir: string | null;
  adv: string | null;
  crm: string | null;
  ro_sheet: string | null;
  ro_count: string | null;
  klasifikasi: string | null;
  hp: string;
};

export type OrderTerakhir = {
  kode_booking: string;
  tanggal_proses: string | null;
  barang_1: string | null;
  jumlah_1: string | null;
  omset: number;
};

export type CustomerRow = CustomerBase & {
  jumlah_order: number;
  total_belanja: number;
  terakhir: OrderTerakhir | null;
};

const SELECT_CUSTOMER = `c.id_customer, c.nama_customer, c.alamat_customer, c.hp_customer, c.desa, c.kecamatan,
  c.kabupaten, c.provinsi, c.tgl_reg, c.tgl_terakhir, c.adv, c.crm, c.ro_sheet, c.ro_count, c.klasifikasi,
  ${hpBersih()} AS hp`;

/** Tambahkan ringkasan order (jumlah, total belanja, order terakhir) untuk sekumpulan customer. */
async function withOrders(rows: CustomerBase[]): Promise<CustomerRow[]> {
  const hps = [...new Set(rows.map((r) => r.hp).filter(Boolean))];
  if (hps.length === 0) return rows.map((r) => ({ ...r, jumlah_order: 0, total_belanja: 0, terakhir: null }));

  // Sedikit customer (satu halaman): ambil order mereka saja lewat indeks contack.
  // Banyak customer (export): satu kali baca semua transaksi jauh lebih cepat (±3 dtk)
  // daripada puluhan query IN (…) (±50 dtk untuk 44 rb customer).
  const few = hps.length <= 500;
  const orders = await query<RowDataPacket & OrderTerakhir & { contack: string }>(
    `SELECT dt.contack, dt.kode_booking, dt.tanggal_proses, dt.barang_1, dt.jumlah_1, ${omsetSql()} AS omset
       FROM data_transaksi dt
      WHERE ${few ? "dt.contack IN (?) AND" : ""} dt.tanggal_proses IS NOT NULL AND ${aktif()}
      ORDER BY dt.tanggal_proses DESC, dt.id DESC`,
    few ? [hps] : [],
  );

  const byHp = new Map<string, { n: number; total: number; last: OrderTerakhir }>();
  for (const o of orders) {
    const cur = byHp.get(o.contack);
    if (cur) {
      cur.n++;
      cur.total += Number(o.omset);
    } else {
      byHp.set(o.contack, {
        n: 1,
        total: Number(o.omset),
        last: {
          kode_booking: o.kode_booking,
          tanggal_proses: o.tanggal_proses,
          barang_1: o.barang_1,
          jumlah_1: o.jumlah_1,
          omset: Number(o.omset),
        },
      });
    }
  }
  return rows.map((r) => {
    const o = byHp.get(r.hp);
    return { ...r, jumlah_order: o?.n ?? 0, total_belanja: o?.total ?? 0, terakhir: o?.last ?? null };
  });
}

export async function getCustomers(f: CustomerFilter) {
  const w = buildWhere(f);
  const offset = (f.page - 1) * CUSTOMER_PAGE_SIZE;
  const periode = !!(f.dari || f.sampai);

  const [rows, [count], periodeSum] = await Promise.all([
    query<RowDataPacket & CustomerBase>(
      `SELECT ${SELECT_CUSTOMER}
         FROM data_customer c
         ${w.sql}
        ORDER BY c.tgl_terakhir DESC, c.id_customer DESC
        LIMIT ? OFFSET ?`,
      [...w.params, CUSTOMER_PAGE_SIZE, offset],
    ),
    query<RowDataPacket & { n: number }>(`SELECT COUNT(*) AS n FROM data_customer c ${w.sql}`, w.params),
    // Bila ada periode: order customer-customer ini di dalam periode yang sama.
    periode
      ? query<RowDataPacket & { orders: number; barang: number | null; omset: number | null }>(
          `SELECT COUNT(*) AS orders, SUM(${num("dt.jumlah_1")}) AS barang, SUM(${omsetSql()}) AS omset
             FROM data_customer c
             JOIN data_transaksi dt ON dt.contack = ${hpBersih()}
             ${w.sql ? w.sql + " AND" : "WHERE"} ${aktif()}
              ${f.dari ? "AND dt.tanggal_proses >= ?" : ""}
              ${f.sampai ? "AND dt.tanggal_proses <= ?" : ""}`,
          [...w.params, ...(f.dari ? [f.dari] : []), ...(f.sampai ? [f.sampai] : [])],
        )
      : Promise.resolve(null),
  ]);

  const total = Number(count?.n ?? 0);
  const p = periodeSum?.[0];
  return {
    rows: await withOrders(rows as CustomerBase[]),
    total,
    pages: Math.max(1, Math.ceil(total / CUSTOMER_PAGE_SIZE)),
    periode: p ? { orders: Number(p.orders), barang: Number(p.barang ?? 0), omset: Number(p.omset ?? 0) } : null,
  };
}

export async function getCustomersExport(f: CustomerFilter) {
  const w = buildWhere(f);
  const rows = await query<RowDataPacket & CustomerBase>(
    `SELECT ${SELECT_CUSTOMER}
       FROM data_customer c
       ${w.sql}
      ORDER BY c.tgl_terakhir ASC, c.id_customer ASC
      LIMIT ?`,
    [...w.params, CUSTOMER_EXPORT_LIMIT + 1],
  );
  const truncated = rows.length > CUSTOMER_EXPORT_LIMIT;
  return { rows: await withOrders(rows.slice(0, CUSTOMER_EXPORT_LIMIT) as CustomerBase[]), truncated };
}

/** Customer berdasarkan nomor HP tanpa "+" / spasi (dipakai di URL /customer/[hp]). */
export async function getCustomerByHp(hp: string) {
  const rows = await query<RowDataPacket & CustomerBase>(
    `SELECT ${SELECT_CUSTOMER} FROM data_customer c WHERE c.hp_customer IN (?, ?) OR ${hpBersih()} = ? LIMIT 1`,
    ["+" + hp, hp, hp],
  );
  return (rows[0] as CustomerBase | undefined) ?? null;
}

export type RiwayatOrder = {
  kode_booking: string;
  tanggal_proses: string | null;
  time_stamp: string | null;
  first_name: string | null;
  alamat: string | null;
  kota: string | null;
  provinsi: string | null;
  barang_1: string | null;
  jumlah_1: string | null;
  barang_2: string | null;
  jumlah_2: string | null;
  barang_3: string | null;
  jumlah_3: string | null;
  barang_4: string | null;
  jumlah_4: string | null;
  barang_5: string | null;
  jumlah_5: string | null;
  omset: number;
  cs: string | null;
  adv: string | null;
  ekspedisi: string | null;
  resi: string | null;
  tipe_pembayaran: string | null;
  status_paket: string | null;
};

/** Semua order milik satu nomor HP, terbaru dulu. */
export async function getRiwayatOrder(hp: string) {
  const rows = await query<RowDataPacket & RiwayatOrder>(
    `SELECT dt.kode_booking, dt.tanggal_proses, dt.time_stamp, dt.first_name, dt.alamat, dt.kota, dt.provinsi,
            dt.barang_1, dt.jumlah_1, dt.barang_2, dt.jumlah_2, dt.barang_3, dt.jumlah_3,
            dt.barang_4, dt.jumlah_4, dt.barang_5, dt.jumlah_5,
            ${omsetSql()} AS omset, dt.cs, dt.adv, dt.ekspedisi, dt.resi, dt.tipe_pembayaran, t.status_paket
       FROM data_transaksi dt
       LEFT JOIN tracking t ON t.tracking_id = dt.resi
      WHERE dt.contack = ? AND ${aktif()}
      ORDER BY dt.tanggal_proses DESC, dt.id DESC`,
    [hp],
  );
  return rows as RiwayatOrder[];
}

export async function setKlasifikasi(id: number, klas: string | null) {
  const [res] = await db.query("UPDATE data_customer SET klasifikasi = ? WHERE id_customer = ?", [klas, id]);
  return (res as { affectedRows?: number }).affectedRows ?? 0;
}

/**
 * Klasifikasi otomatis untuk customer yang belum punya klasifikasi, berdasarkan repeat order
 * (kolom ro_count): 1–4 = Silver, 5–10 = Gold, >10 = Platinum. Sama dengan aplikasi PHP dan dengan
 * klasifikasi saat impor sheet. Customer dengan ro_count kosong/0 dibiarkan (sama dengan PHP).
 */
export async function klasifikasiOtomatis() {
  const ro = "(c.ro_count + 0)";
  const [res] = await db.query(
    `UPDATE data_customer c
        SET c.klasifikasi = CASE WHEN ${ro} > 10 THEN '3' WHEN ${ro} >= 5 THEN '2' ELSE '1' END
      WHERE (c.klasifikasi IS NULL OR c.klasifikasi = '') AND ${ro} >= 1`,
  );
  return (res as { affectedRows?: number }).affectedRows ?? 0;
}

export async function countBelumKlasifikasi() {
  const [r] = await query<RowDataPacket & { n: number }>(
    "SELECT COUNT(*) AS n FROM data_customer WHERE klasifikasi IS NULL OR klasifikasi = ''",
  );
  return Number(r?.n ?? 0);
}
