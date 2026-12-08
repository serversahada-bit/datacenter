import "server-only";
import type { PoolConnection } from "mysql2/promise";

/** Waktu sekarang (atau `at`) di Asia/Jakarta dalam format DATETIME MySQL. */
export function nowJakarta(at: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")}:${get("second")}`;
}

/** Catat file yang diimpor ke tabel file_upload_sheet (tampil di menu File Upload). */
export async function logUpload(conn: PoolConnection, namaFile: string, sheet: string, operator: string) {
  await conn.query(
    "INSERT INTO file_upload_sheet (nama_file, tgl_upload, sheet, operator_upload) VALUES (?, ?, ?, ?)",
    [namaFile, nowJakarta(), sheet, operator],
  );
}
