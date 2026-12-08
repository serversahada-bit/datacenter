import "server-only";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";

// Satu pool dipakai ulang (juga saat hot-reload di mode dev).
const globalForDb = globalThis as unknown as { __dbPool?: Pool };

/**
 * Kunci publik RSA server MySQL (isi /var/lib/mysql/public_key.pem di container database).
 * MySQL 8+/9 memakai caching_sha2_password: setelah database restart, login pertama harus lewat
 * "jalur lengkap" yang butuh TLS atau kunci ini. Tanpa kunci, mysql2 menolak dengan
 * PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED. Isian boleh multiline, satu baris, atau pakai "\n".
 */
function serverPublicKey(): string | undefined {
  const raw = process.env.DB_SERVER_PUBLIC_KEY?.trim();
  if (!raw) return undefined;
  const body = raw
    .replace(/\\n/g, "\n")
    .replace(/-----(BEGIN|END) [A-Z ]*PUBLIC KEY-----/g, "")
    .replace(/\s+/g, "");
  if (!body) return undefined;
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----\n`;
}

function createPool(): Pool {
  return mysql.createPool({
    serverPublicKey: serverPublicKey(),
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
