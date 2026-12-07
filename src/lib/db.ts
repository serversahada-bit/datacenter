import "server-only";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";

// Satu pool dipakai ulang (juga saat hot-reload di mode dev).
const globalForDb = globalThis as unknown as { __dbPool?: Pool };

function createPool(): Pool {
  return mysql.createPool({
    host: process.env.DB_HOST ?? "127.0.0.1",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASS ?? "",
    database: process.env.DB_NAME,
    connectionLimit: 10,
    // Kolom DATE/DATETIME dikembalikan apa adanya (string), tanpa konversi zona waktu.
    dateStrings: true,
    // Tabel lama memakai latin1; utf8mb4 di sisi koneksi aman untuk dibaca.
    charset: "utf8mb4",
    decimalNumbers: true,
  });
}

export const db: Pool = globalForDb.__dbPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.__dbPool = db;

/**
 * Jalankan query dengan parameter (selalu pakai `?`, jangan menyambung string),
 * sehingga aman dari SQL injection.
 */
export async function query<T extends RowDataPacket = RowDataPacket>(
  sql: string,
  params: unknown[] = [],
): Promise<T[]> {
  const [rows] = await db.query<T[]>(sql, params);
  return rows;
}
