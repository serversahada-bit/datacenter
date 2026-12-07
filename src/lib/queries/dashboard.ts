import "server-only";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { aktif, num, omsetSql } from "@/lib/sql";

export type Month = { value: string; start: string; end: string; days: number };

const MONTH_RE = /^(\d{4})-(\d{2})$/;

export function toMonth(value: string): Month {
  const [, y, mm] = MONTH_RE.exec(value)!;
  const year = Number(y);
  const month = Number(mm);
  const days = new Date(year, month, 0).getDate();
  return {
    value,
    start: `${value}-01`,
    end: `${value}-${String(days).padStart(2, "0")}`,
    days,
  };
}

export function shiftMonth(value: string, delta: number): string {
  const [, y, mm] = MONTH_RE.exec(value)!;
  const d = new Date(Number(y), Number(mm) - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

/** Daftar bulan yang punya transaksi (terbaru dulu). */
export async function getAvailableMonths(limit = 24): Promise<string[]> {
  const rows = await query<RowDataPacket & { m: string }>(
    `SELECT DATE_FORMAT(tanggal_proses, '%Y-%m') AS m
       FROM data_transaksi
      WHERE tanggal_proses >= '2000-01-01'
      GROUP BY m
      ORDER BY m DESC
      LIMIT ?`,
    [limit],
  );
  return rows.map((r) => r.m);
}

/**
 * Bulan yang ditampilkan: dari URL bila valid; kalau tidak, bulan berjalan;
 * kalau bulan berjalan belum ada transaksi, bulan terakhir yang ada datanya.
 */
export async function resolveMonth(param: string | undefined, available: string[]): Promise<Month> {
  if (param && MONTH_RE.test(param)) return toMonth(param);
  const now = currentMonth();
  if (available.includes(now) || available.length === 0) return toMonth(now);
  return toMonth(available[0]);
}

type SummaryRow = RowDataPacket & { transaksi: number; barang: number | null; omset: number | null };

async function monthSummary(m: Month) {
  const [t] = await query<SummaryRow>(
    `SELECT COUNT(*) AS transaksi,
            SUM(${num("dt.jumlah_1")}) AS barang,
            SUM(${omsetSql()}) AS omset
       FROM data_transaksi dt
      WHERE dt.tanggal_proses BETWEEN ? AND ? AND ${aktif()}`,
    [m.start, m.end],
  );
  const [c] = await query<RowDataPacket & { n: number }>(
    `SELECT COUNT(*) AS n FROM data_customer WHERE tgl_reg >= ? AND tgl_reg < ? + INTERVAL 1 DAY`,
    [m.start, m.end],
  );
  return {
    transaksi: Number(t?.transaksi ?? 0),
    barang: Number(t?.barang ?? 0),
    omset: Number(t?.omset ?? 0),
    customerBaru: Number(c?.n ?? 0),
  };
}

export type Summary = Awaited<ReturnType<typeof monthSummary>>;

export async function getSummary(m: Month) {
  const prev = toMonth(shiftMonth(m.value, -1));
  const [current, previous] = await Promise.all([monthSummary(m), monthSummary(prev)]);
  return { current, previous, previousMonth: prev.value };
}

export type DailyPoint = {
  hari: number;
  tanggal: string;
  transaksi: number;
  omset: number;
  barang: number;
  customerBaru: number;
};

export async function getDaily(m: Month): Promise<DailyPoint[]> {
  const [tx, cust] = await Promise.all([
    query<RowDataPacket & { hari: number; transaksi: number; omset: number | null; barang: number | null }>(
      `SELECT DAY(dt.tanggal_proses) AS hari,
              COUNT(*) AS transaksi,
              SUM(${omsetSql()}) AS omset,
              SUM(${num("dt.jumlah_1")}) AS barang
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
  return Array.from({ length: m.days }, (_, i) => {
    const hari = i + 1;
    const r = byDay.get(hari);
    return {
      hari,
      tanggal: `${m.value}-${String(hari).padStart(2, "0")}`,
      transaksi: Number(r?.transaksi ?? 0),
      omset: Number(r?.omset ?? 0),
      barang: Number(r?.barang ?? 0),
      customerBaru: custByDay.get(hari) ?? 0,
    };
  });
}

export type TopCs = { cs: string; transaksi: number; omset: number };

export async function getTopCs(m: Month, limit = 8): Promise<TopCs[]> {
  const rows = await query<RowDataPacket & { cs: string | null; transaksi: number; omset: number | null }>(
    `SELECT NULLIF(TRIM(dt.cs), '') AS cs, COUNT(*) AS transaksi, SUM(${omsetSql()}) AS omset
       FROM data_transaksi dt
      WHERE dt.tanggal_proses BETWEEN ? AND ? AND ${aktif()}
      GROUP BY NULLIF(TRIM(dt.cs), '')
      ORDER BY omset DESC
      LIMIT ?`,
    [m.start, m.end, limit],
  );
  return rows.map((r) => ({
    cs: r.cs ?? "(tanpa CS)",
    transaksi: Number(r.transaksi),
    omset: Number(r.omset ?? 0),
  }));
}
