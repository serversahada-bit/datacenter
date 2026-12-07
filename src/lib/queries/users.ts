import "server-only";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db, query } from "@/lib/db";

// Data User, Jabatan dan Kelompok CS/ADV (controllers/user.php + models/user_model.php di PHP).
// Password tidak pernah dikirim ke browser.

export type UserRow = {
  id: number;
  user: string;
  nama_akun: string;
  st_akun: number;
  level_admin: number;
  ket_akun: string | null;
  kode_akun: string | null;
  nama_panggung: string | null;
};

const USER_COLS = "id, user, nama_akun, st_akun, level_admin, ket_akun, kode_akun, nama_panggung";

export async function getUsers() {
  const rows = await query<RowDataPacket & UserRow>(`SELECT ${USER_COLS} FROM admins ORDER BY st_akun DESC, user ASC`);
  return rows.map((r) => ({ ...r, st_akun: Number(r.st_akun), level_admin: Number(r.level_admin) })) as UserRow[];
}

export async function getUser(id: number) {
  const [r] = await query<RowDataPacket & UserRow>(`SELECT ${USER_COLS} FROM admins WHERE id = ?`, [id]);
  return r ? ({ ...r, st_akun: Number(r.st_akun), level_admin: Number(r.level_admin) } as UserRow) : null;
}

export async function usernameDipakai(user: string, kecualiId?: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    "SELECT id FROM admins WHERE user = ? AND id <> ? LIMIT 1",
    [user, kecualiId ?? 0],
  );
  return rows.length > 0;
}

export type UserInput = {
  user: string;
  nama_akun: string;
  nama_panggung: string;
  kode_akun: string;
  ket_akun: string;
  st_akun: number;
};

/** Akun baru selalu level 14 (Operator), menu mengikuti jabatan — sama dengan PHP. */
export async function createUser(u: UserInput, password: string) {
  const [res] = await db.query<ResultSetHeader>(
    `INSERT INTO admins (user, pass, nama_akun, st_akun, level_admin, ket_akun, nama_panggung, kode_akun)
     VALUES (?, ?, ?, ?, 14, ?, ?, ?)`,
    [u.user, password, u.nama_akun, u.st_akun, u.ket_akun, u.nama_panggung, u.kode_akun],
  );
  return res.insertId;
}

/** Ubah data akun. Level tidak diubah; password hanya diubah bila diisi. */
export async function updateUser(id: number, u: UserInput, password: string | null) {
  await db.query(
    `UPDATE admins SET user = ?, nama_akun = ?, st_akun = ?, ket_akun = ?, nama_panggung = ?, kode_akun = ?
       ${password !== null ? ", pass = ?" : ""}
     WHERE id = ?`,
    [u.user, u.nama_akun, u.st_akun, u.ket_akun, u.nama_panggung, u.kode_akun, ...(password !== null ? [password] : []), id],
  );
}

export async function setUserStatus(id: number, aktif: boolean) {
  await db.query("UPDATE admins SET st_akun = ? WHERE id = ?", [aktif ? 1 : 0, id]);
}

export async function cekPassword(id: number, password: string) {
  const rows = await query<RowDataPacket & { id: number }>(
    "SELECT id FROM admins WHERE id = ? AND pass = ? LIMIT 1",
    [id, password],
  );
  return rows.length === 1;
}

export async function updateAkunSendiri(id: number, user: string, password: string | null) {
  await db.query(`UPDATE admins SET user = ? ${password !== null ? ", pass = ?" : ""} WHERE id = ?`, [
    user,
    ...(password !== null ? [password] : []),
    id,
  ]);
}

// ---------------- Jabatan ----------------

export type MenuOption = { id: number; nama: string; induk: string | null };
export type KelengkapanOption = { id: number; nama: string };

export async function getMenuOptions() {
  const rows = await query<RowDataPacket & { id: number; nama: string; induk: string | null }>(
    `SELECT tm.id_menu AS id, tm.nama_display AS nama, ti.nama_menu_induk AS induk
       FROM table_menu tm LEFT JOIN table_induk ti ON tm.induk = ti.id_induk
      ORDER BY ti.id_induk, tm.id_menu`,
  );
  return rows as MenuOption[];
}

export async function getKelengkapanOptions() {
  const rows = await query<RowDataPacket & KelengkapanOption>(
    "SELECT id_kelengkapan AS id, nama_kelengkapan AS nama FROM table_kelengkapan ORDER BY id_kelengkapan",
  );
  return rows as KelengkapanOption[];
}

export type JabatanRow = {
  id: number;
  nama: string;
  menu: number[];
  kelengkapan: number[];
  jumlahUser: number;
};

const ids = (s: string | null) =>
  (s ?? "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

export async function getJabatanList() {
  const rows = await query<
    RowDataPacket & { id: number; nama: string; kelengkapan: string | null; fitur: string | null; n: number }
  >(
    `SELECT j.id_jabatan AS id, j.nama_jabatan AS nama, j.kelengkapan_tombol AS kelengkapan,
            (SELECT f.fitur_berapa FROM fitur_akun f
              WHERE f.id_jabatan_fitur = j.id_jabatan OR f.level = j.nama_jabatan
              ORDER BY f.id_jabatan_fitur = j.id_jabatan DESC LIMIT 1) AS fitur,
            (SELECT COUNT(*) FROM admins a WHERE a.ket_akun = j.nama_jabatan) AS n
       FROM jabatan j ORDER BY j.id_jabatan`,
  );
  return rows.map((r) => ({
    id: r.id,
    nama: r.nama,
    menu: ids(r.fitur),
    kelengkapan: ids(r.kelengkapan),
    jumlahUser: Number(r.n),
  })) as JabatanRow[];
}

export async function jabatanDipakai(nama: string, kecualiId?: number) {
  const rows = await query<RowDataPacket & { id: number }>(
    "SELECT id_jabatan AS id FROM jabatan WHERE nama_jabatan = ? AND id_jabatan <> ? LIMIT 1",
    [nama, kecualiId ?? 0],
  );
  return rows.length > 0;
}

export async function createJabatan(nama: string, menu: number[], kelengkapan: number[]) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [res] = await conn.query<ResultSetHeader>(
      "INSERT INTO jabatan (nama_jabatan, kelengkapan_tombol) VALUES (?, ?)",
      [nama, kelengkapan.join(",")],
    );
    await conn.query("INSERT INTO fitur_akun (level, fitur_berapa, id_jabatan_fitur) VALUES (?, ?, ?)", [
      nama,
      menu.join(","),
      res.insertId,
    ]);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

/**
 * Ubah jabatan. Bila namanya diganti, akun yang memakai jabatan itu ikut dipindah
 * (di PHP akun-akun tersebut kehilangan menunya).
 */
export async function updateJabatan(id: number, nama: string, menu: number[], kelengkapan: number[]) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [[lama]] = await conn.query<(RowDataPacket & { nama: string })[]>(
      "SELECT nama_jabatan AS nama FROM jabatan WHERE id_jabatan = ? FOR UPDATE",
      [id],
    );
    if (!lama) throw new Error("Jabatan tidak ditemukan");
    await conn.query("UPDATE jabatan SET nama_jabatan = ?, kelengkapan_tombol = ? WHERE id_jabatan = ?", [
      nama,
      kelengkapan.join(","),
      id,
    ]);
    const [upd] = await conn.query<ResultSetHeader>(
      "UPDATE fitur_akun SET level = ?, fitur_berapa = ?, id_jabatan_fitur = ? WHERE id_jabatan_fitur = ? OR level = ?",
      [nama, menu.join(","), id, id, lama.nama],
    );
    if (upd.affectedRows === 0) {
      await conn.query("INSERT INTO fitur_akun (level, fitur_berapa, id_jabatan_fitur) VALUES (?, ?, ?)", [
        nama,
        menu.join(","),
        id,
      ]);
    }
    if (lama.nama !== nama) {
      await conn.query("UPDATE admins SET ket_akun = ? WHERE ket_akun = ?", [nama, lama.nama]);
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// ---------------- Kelompok CS / ADV / Channel ----------------

export type Jenis = "cs" | "adv";

const T = {
  cs: { kumpulan: "kumpulan_cs", kNama: "nama_ringkas_cs", data: "data_cs", id: "id_cs", nama: "nama_cs", kelompok: "jenis_kelompok_cs" },
  adv: { kumpulan: "kumpulan_adv", kNama: "nama_ringkas_adv", data: "data_adv", id: "id_adv", nama: "nama_adv", kelompok: "jenis_kelompok_adv" },
} as const;

export type AnggotaRow = { id: number; nama: string; kelompok: string | null };

export async function getKelompok(jenis: Jenis) {
  const t = T[jenis];
  const [kelompok, anggota] = await Promise.all([
    query<RowDataPacket & { v: string }>(
      `SELECT ${t.kNama} AS v FROM ${t.kumpulan} WHERE TRIM(COALESCE(${t.kNama}, '')) <> '' ORDER BY v`,
    ),
    query<RowDataPacket & AnggotaRow>(
      `SELECT ${t.id} AS id, ${t.nama} AS nama, NULLIF(TRIM(${t.kelompok}), '') AS kelompok
         FROM ${t.data} WHERE TRIM(COALESCE(${t.nama}, '')) <> '' AND ${t.nama} NOT LIKE '#%'
        ORDER BY (NULLIF(TRIM(${t.kelompok}), '') IS NULL) DESC, ${t.nama}`,
    ),
  ]);
  return { kelompok: kelompok.map((k) => k.v), anggota: anggota as AnggotaRow[] };
}

/** Tambah nama kelompok (yang sudah ada dilewati). Mengembalikan jumlah yang benar-benar ditambah. */
export async function tambahKelompok(jenis: Jenis, nama: string[]) {
  const t = T[jenis];
  if (!nama.length) return 0;
  const [res] = await db.query<ResultSetHeader>(`INSERT IGNORE INTO ${t.kumpulan} (${t.kNama}) VALUES ?`, [
    nama.map((n) => [n]),
  ]);
  return res.affectedRows;
}

export async function kelompokAda(jenis: Jenis, nama: string) {
  const t = T[jenis];
  const rows = await query(`SELECT 1 FROM ${t.kumpulan} WHERE ${t.kNama} = ? LIMIT 1`, [nama]);
  return rows.length > 0;
}

export async function setKelompokAnggota(jenis: Jenis, id: number, kelompok: string | null) {
  const t = T[jenis];
  await db.query(`UPDATE ${t.data} SET ${t.kelompok} = ? WHERE ${t.id} = ?`, [kelompok, id]);
}

/** Tambah nama CS/ADV baru beserta kelompoknya; bila nama sudah ada, kelompoknya diperbarui. */
export async function simpanAnggota(jenis: Jenis, nama: string, kelompok: string) {
  const t = T[jenis];
  const [rows] = await db.query<(RowDataPacket & { id: number })[]>(
    `SELECT ${t.id} AS id FROM ${t.data} WHERE ${t.nama} = ? LIMIT 1`,
    [nama],
  );
  if (rows[0]) {
    await db.query(`UPDATE ${t.data} SET ${t.kelompok} = ? WHERE ${t.id} = ?`, [kelompok, rows[0].id]);
    return "update" as const;
  }
  await db.query(`INSERT INTO ${t.data} (${t.nama}, ${t.kelompok}) VALUES (?, ?)`, [nama, kelompok]);
  return "baru" as const;
}

export type ChannelRow = { id: number; channel: string; adv: string };

export async function getChannels() {
  const rows = await query<RowDataPacket & ChannelRow>(
    "SELECT id_channel AS id, kelompok_channel AS channel, kelompok_adv AS adv FROM data_channel ORDER BY kelompok_channel, kelompok_adv",
  );
  return rows as ChannelRow[];
}

export async function tambahChannel(channel: string, adv: string) {
  const rows = await query(
    "SELECT 1 FROM data_channel WHERE kelompok_channel = ? AND kelompok_adv = ? LIMIT 1",
    [channel, adv],
  );
  if (rows.length) return false;
  await db.query("INSERT INTO data_channel (kelompok_channel, kelompok_adv) VALUES (?, ?)", [channel, adv]);
  return true;
}

export async function hapusChannel(id: number) {
  await db.query("DELETE FROM data_channel WHERE id_channel = ?", [id]);
}
