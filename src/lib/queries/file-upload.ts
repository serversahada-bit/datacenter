import "server-only";
import type { RowDataPacket } from "mysql2";
import { query } from "@/lib/db";
import { likeParam } from "@/lib/sql";

export const FILE_PAGE_SIZE = 25;

export type FileUploadRow = {
  id: number;
  tgl_upload: string;
  nama_file: string;
  sheet: string;
  operator_upload: string | null;
};

/** Riwayat file Google Sheets / Excel yang pernah diimpor (tabel file_upload_sheet), terbaru dulu. */
export async function getFileUploads(page: number, q?: string) {
  const where = q ? "WHERE nama_file LIKE ? OR sheet LIKE ? OR operator_upload LIKE ?" : "";
  const params = q ? [likeParam(q), likeParam(q), likeParam(q)] : [];
  const [rows, [c]] = await Promise.all([
    query<RowDataPacket & FileUploadRow>(
      `SELECT id, tgl_upload, nama_file, sheet, operator_upload
         FROM file_upload_sheet ${where}
        ORDER BY id DESC LIMIT ? OFFSET ?`,
      [...params, FILE_PAGE_SIZE, (page - 1) * FILE_PAGE_SIZE],
    ),
    query<RowDataPacket & { n: number }>(`SELECT COUNT(*) AS n FROM file_upload_sheet ${where}`, params),
  ]);
  const total = Number(c?.n ?? 0);
  return { rows: rows as FileUploadRow[], total, pages: Math.max(1, Math.ceil(total / FILE_PAGE_SIZE)) };
}
