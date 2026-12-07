import "server-only";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { aktif, num, omsetSql } from "@/lib/sql";
import type { Month } from "@/lib/queries/dashboard";

export type PerformaPoint = {
  hari: number;
  tanggal: string;
  customerBaru: number;
  transaksi: number;
  barang1: number;
  barang2: number;
  barang3: number;
  barang: number;
  omset: number;
};

/**
 * Data harian halaman Performa (sama dengan aplikasi PHP):
 * customer baru (tgl daftar), jumlah transaksi, barang 1/2/3, dan omset bersih per tanggal proses.
 */
export async function getPerforma(m: Month) {
  const [tx, cust] = await Promise.all([
    query<
      RowDataPacket & {
        hari: number;
        transaksi: number;
        b1: number | null;
        b2: number | null;
        b3: number | null;
        omset: number | null;
      }
    >(
      `SELECT DAY(dt.tanggal_proses) AS hari,
              COUNT(*) AS transaksi,
              SUM(${num("dt.jumlah_1")}) AS b1,
              SUM(${num("dt.jumlah_2")}) AS b2,
              SUM(${num("dt.jumlah_3")}) AS b3,
              SUM(${omsetSql()}) AS omset
         FROM data_transaksi dt
        WHERE dt.tanggal_proses BETWEEN ? AND ? AND ${aktif()}
        GROUP BY hari`,
      [m.start, m.end],
    ),
    query<RowDataPacket & { hari: number; n: number }>(
      `SELECT DAY(tgl_reg) AS hari, COUNT(*) AS n
         FROM data_customer
        WHERE tgl_reg >= ? AND tgl_reg < ? + INTERVAL 1 DAY
        GROUP BY hari`,
      [m.start, m.end],
    ),
  ]);

  const byDay = new Map(tx.map((r) => [Number(r.hari), r]));
  const custByDay = new Map(cust.map((r) => [Number(r.hari), Number(r.n)]));
  const points: PerformaPoint[] = Array.from({ length: m.days }, (_, i) => {
    const hari = i + 1;
    const r = byDay.get(hari);
    const b1 = Number(r?.b1 ?? 0);
    const b2 = Number(r?.b2 ?? 0);
    const b3 = Number(r?.b3 ?? 0);
    return {
      hari,
      tanggal: `${m.value}-${String(hari).padStart(2, "0")}`,
      customerBaru: custByDay.get(hari) ?? 0,
      transaksi: Number(r?.transaksi ?? 0),
      barang1: b1,
      barang2: b2,
      barang3: b3,
      barang: b1 + b2 + b3,
      omset: Number(r?.omset ?? 0),
    };
  });

  const sum = (k: keyof PerformaPoint) => points.reduce((s, p) => s + Number(p[k]), 0);
  return {
    points,
    total: {
      customerBaru: sum("customerBaru"),
      transaksi: sum("transaksi"),
      barang: sum("barang"),
      omset: sum("omset"),
    },
  };
}
