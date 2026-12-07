import "server-only";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { statusGroupSql, type StatusGroup } from "@/lib/status-paket";
import { likeParam, omsetSql, spDate, spPage, spStr } from "@/lib/sql";

export const TRACKING_PAGE_SIZE = 50;
const STATUS_VALUES: StatusGroup[] = ["selesai", "proses", "retur", "kosong"];

export type TrackingFilter = {
  dari?: string;
  sampai?: string;
  status?: StatusGroup;
  q?: string;
  page: number;
};

export function parseTrackingFilter(sp: Record<string, string | string[] | undefined>): TrackingFilter {
  const status = spStr(sp, "status") as StatusGroup | undefined;
  return {
    dari: spDate(sp, "dari"),
    sampai: spDate(sp, "sampai"),
    status: status && STATUS_VALUES.includes(status) ? status : undefined,
    q: spStr(sp, "q"),
    page: spPage(sp),
  };
}

/** Tanggal resi terbaru yang ada di tabel tracking (untuk tampilan awal). */
export async function getLatestTrackingDate() {
  const [r] = await query<RowDataPacket & { d: string | null }>(
    "SELECT DATE(MAX(order_creation_date)) AS d FROM tracking WHERE order_creation_date <= NOW() + INTERVAL 1 DAY",
  );
  return r?.d ?? null;
}

// Transaksi yang dihapus tidak ikut dijumlahkan.
const JOIN = "LEFT JOIN data_transaksi dt ON dt.resi = t.tracking_id AND dt.st_transaksi IS NULL";
const SELESAI = statusGroupSql("selesai");
const RETUR = statusGroupSql("retur");

function buildWhere(f: Required<Pick<TrackingFilter, "dari" | "sampai">> & TrackingFilter, withStatus = true) {
  const where = ["t.order_creation_date >= ?", "t.order_creation_date < ? + INTERVAL 1 DAY"];
  const params: unknown[] = [f.dari, f.sampai];
  if (withStatus && f.status) {
    const s = statusGroupSql(f.status);
    where.push(s.sql);
    params.push(...s.params);
  }
  if (f.q) {
    where.push("(t.tracking_id LIKE ? OR dt.kode_booking LIKE ? OR dt.first_name LIKE ?)");
    const l = likeParam(f.q);
    params.push(l, l, l);
  }
  return { sql: "WHERE " + where.join(" AND "), params };
}

export type TrackingHarian = {
  tanggal: string;
  resi: number;
  tanpa_transaksi: number;
  omset: number;
  selesai: number;
  omset_selesai: number;
  retur: number;
  rata_kirim: number | null;
};

/** Ringkasan per tanggal resi: omset & omset completed (seperti subtotal di aplikasi PHP). */
export async function getTrackingHarian(f: TrackingFilter & { dari: string; sampai: string }) {
  const w = buildWhere(f, false);
  const rows = await query<RowDataPacket & TrackingHarian>(
    `SELECT DATE(t.order_creation_date) AS tanggal,
            COUNT(*) AS resi,
            SUM(dt.id IS NULL) AS tanpa_transaksi,
            SUM(CASE WHEN dt.id IS NULL THEN 0 ELSE ${omsetSql()} END) AS omset,
            SUM(${SELESAI.sql}) AS selesai,
            SUM(CASE WHEN dt.id IS NOT NULL AND ${SELESAI.sql} THEN ${omsetSql()} ELSE 0 END) AS omset_selesai,
            SUM(${RETUR.sql}) AS retur,
            AVG(CASE WHEN t.tgl_st_terakhir IS NOT NULL AND ${SELESAI.sql}
                     THEN DATEDIFF(t.tgl_st_terakhir, DATE(t.order_creation_date)) END) AS rata_kirim
       FROM tracking t
       ${JOIN}
       ${w.sql}
      GROUP BY tanggal
      ORDER BY tanggal`,
    [...SELESAI.params, ...SELESAI.params, ...RETUR.params, ...SELESAI.params, ...w.params],
  );
  return rows.map((r) => ({
    tanggal: r.tanggal,
    resi: Number(r.resi),
    tanpa_transaksi: Number(r.tanpa_transaksi),
    omset: Number(r.omset ?? 0),
    selesai: Number(r.selesai),
    omset_selesai: Number(r.omset_selesai ?? 0),
    retur: Number(r.retur),
    rata_kirim: r.rata_kirim === null ? null : Number(r.rata_kirim),
  }));
}

export type TrackingRow = {
  tracking_id: string;
  order_creation_date: string | null;
  tgl_st_terakhir: string | null;
  status_paket: string | null;
  cargo: string | null;
  rts_reason: string | null;
  kode_booking: string | null;
  first_name: string | null;
  kecamatan: string | null;
  kota: string | null;
  provinsi: string | null;
  barang_1: string | null;
  jumlah_1: string | null;
  omset: number | null;
  lama_kirim: number | null;
};

export async function getTrackingRows(f: TrackingFilter & { dari: string; sampai: string }) {
  const w = buildWhere(f);
  const offset = (f.page - 1) * TRACKING_PAGE_SIZE;
  const [rows, [c]] = await Promise.all([
    query<RowDataPacket & TrackingRow>(
      `SELECT t.tracking_id, t.order_creation_date, t.tgl_st_terakhir, t.status_paket, t.\`3pl\` AS cargo, t.rts_reason,
              dt.kode_booking, dt.first_name, dt.kecamatan, dt.kota, dt.provinsi, dt.barang_1, dt.jumlah_1,
              CASE WHEN dt.id IS NULL THEN NULL ELSE ${omsetSql()} END AS omset,
              DATEDIFF(t.tgl_st_terakhir, DATE(t.order_creation_date)) AS lama_kirim
         FROM tracking t
         ${JOIN}
         ${w.sql}
        ORDER BY t.order_creation_date ASC, t.id ASC
        LIMIT ? OFFSET ?`,
      [...w.params, TRACKING_PAGE_SIZE, offset],
    ),
    query<RowDataPacket & { n: number }>(`SELECT COUNT(*) AS n FROM tracking t ${JOIN} ${w.sql}`, w.params),
  ]);
  const total = Number(c?.n ?? 0);
  return {
    rows: rows as TrackingRow[],
    total,
    pages: Math.max(1, Math.ceil(total / TRACKING_PAGE_SIZE)),
  };
}
