import "server-only";
import type { RowDataPacket } from "mysql2";
import { db, query } from "@/lib/db";
import { aktif, likeParam, num } from "@/lib/sql";
import { nowJakarta } from "@/lib/import/upload-log";

// Menu khusus CS (level 117) — padanan fn_control + data_masuk_model di aplikasi PHP.
// Akun level 117 melihat data semua CS (sama dengan PHP).

/** Jumlah customer di jadwal follow up per hari (PHP: LIMIT 100). */
export const FU_JADWAL = 100;
/** Customer masuk jadwal lagi bila follow up terakhir ≥ 14 hari lalu. */
export const FU_JEDA_HARI = 14;
export const CS_PAGE_SIZE = 50;
export const CS_EXPORT_LIMIT = 20000;

export type HasilFu = "1" | "0";
export const HASIL_LABEL: Record<string, string> = { "1": "Positif", "0": "Negatif" };

/** "2026-12-05" → "2026-11-21" */
export function geserTanggal(tanggal: string, hari: number) {
  const d = new Date(`${tanggal}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + hari);
  return d.toISOString().slice(0, 10);
}

/** Selisih hari kalender dari `dari` ke `sampai` (keduanya YYYY-MM-DD…). null bila tanggal kosong/0000. */
export function selisihHari(dari: string | null, sampai: string) {
  if (!dari || dari.startsWith("0000")) return null;
  const a = Date.parse(`${dari.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${sampai.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

// ---------------- Transaksi per bulan ----------------

/** Bulan (YYYY-MM) yang punya transaksi menurut time_stamp, terbaru dulu. */
export async function getBulanTransaksi(limit = 36): Promise<string[]> {
  const rows = await query<RowDataPacket & { m: string }>(
    `SELECT DATE_FORMAT(time_stamp, '%Y-%m') AS m
       FROM data_transaksi
      WHERE time_stamp >= '2000-01-01'
      GROUP BY m
      ORDER BY m DESC
      LIMIT ?`,
    [limit],
  );
  return rows.map((r) => r.m);
}

export type CsTransaksiRow = RowDataPacket & {
  kode_booking: string;
  resi: string | null;
  time_stamp: string | null;
  first_name: string | null;
  alamat: string | null;
  kecamatan: string | null;
  kota: string | null;
  provinsi: string | null;
  contack: string | null;
  ongkir: number;
  ekspedisi: string | null;
  tipe_pembayaran: string | null;
  adv: string | null;
  cs: string | null;
  ro: string | null;
  barang_1: string | null; jumlah_1: number; harga_1: number;
  barang_2: string | null; jumlah_2: number; harga_2: number;
  barang_3: string | null; jumlah_3: number; harga_3: number;
  barang_4: string | null; jumlah_4: number; harga_4: number;
  barang_5: string | null; jumlah_5: number; harga_5: number;
  total_harga: number;
  fee: number;
};

const barangCols = [1, 2, 3, 4, 5]
  .map((i) => `dt.barang_${i}, ${num(`dt.jumlah_${i}`)} AS jumlah_${i}, ${num(`dt.harga_${i}`)} AS harga_${i}`)
  .join(",\n         ");

const TRANSAKSI_SELECT = `
  SELECT dt.kode_booking, dt.resi, dt.time_stamp, dt.first_name, dt.alamat, dt.kecamatan, dt.kota, dt.provinsi,
         dt.contack, ${num("dt.ongkir")} AS ongkir, dt.ekspedisi, dt.tipe_pembayaran, dt.adv, dt.cs, dt.ro,
         ${barangCols},
         ${num("dt.total_harga")} AS total_harga, ${num("dt.fee")} AS fee
    FROM data_transaksi dt`;

export type CsTransaksiFilter = { bulan: string; q?: string; page: number };

function transaksiWhere(f: CsTransaksiFilter) {
  const [y, m] = f.bulan.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  const where = [`dt.time_stamp >= ?`, `dt.time_stamp < ?`, aktif()];
  const params: unknown[] = [`${f.bulan}-01`, next];
  if (f.q) {
    where.push(`(dt.kode_booking LIKE ? OR dt.resi LIKE ? OR dt.first_name LIKE ? OR dt.contack LIKE ? OR dt.cs LIKE ?)`);
    const like = likeParam(f.q);
    params.push(like, like, like, like.replace(/^%\+?0?/, "%"), like);
  }
  return { sql: where.join(" AND "), params };
}

/** Transaksi satu bulan (menurut time_stamp), urut no. HP lalu waktu — sama dengan PHP. */
export async function getCsTransaksi(f: CsTransaksiFilter) {
  const w = transaksiWhere(f);
  const [[c], rows] = await Promise.all([
    query<RowDataPacket & { n: number; omset: number | null }>(
      `SELECT COUNT(*) AS n, SUM(${num("dt.total_harga")}) AS omset FROM data_transaksi dt WHERE ${w.sql}`,
      w.params,
    ),
    query<CsTransaksiRow>(
      `${TRANSAKSI_SELECT} WHERE ${w.sql} ORDER BY dt.contack ASC, dt.time_stamp ASC LIMIT ? OFFSET ?`,
      [...w.params, CS_PAGE_SIZE, (f.page - 1) * CS_PAGE_SIZE],
    ),
  ]);
  const total = Number(c?.n ?? 0);
  return { rows, total, totalHarga: Number(c?.omset ?? 0), pages: Math.max(1, Math.ceil(total / CS_PAGE_SIZE)) };
}

export async function getCsTransaksiExport(f: CsTransaksiFilter) {
  const w = transaksiWhere(f);
  const rows = await query<CsTransaksiRow>(
    `${TRANSAKSI_SELECT} WHERE ${w.sql} ORDER BY dt.contack ASC, dt.time_stamp ASC LIMIT ?`,
    [...w.params, CS_EXPORT_LIMIT + 1],
  );
  const truncated = rows.length > CS_EXPORT_LIMIT;
  return { rows: truncated ? rows.slice(0, CS_EXPORT_LIMIT) : rows, truncated };
}

// ---------------- Jadwal follow up ----------------

export type RiwayatFu = { tgl_fu: string; hasil_fu: string | null; nama_cs: string | null; keterangan: string | null };

export type JadwalRow = RowDataPacket & {
  id_customer: number;
  nama_customer: string | null;
  alamat_customer: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  hp_customer: string;
  ro_count: string | null;
  tgl_terakhir: string | null;
  tgl_foll_terakhir: string | null;
  klasifikasi: string | null;
  crm: string | null;
  /** Hasil follow up hari ini (null = belum) */
  hasil_hari_ini: string | null;
  riwayat: RiwayatFu[];
};

/**
 * Jadwal follow up hari ini: customer yang follow up terakhirnya ≥ 14 hari lalu, ditambah yang
 * sudah di-follow up hari ini, urut transaksi terakhir paling lama, maksimal 100 (sama dengan PHP).
 * Customer yang belum pernah di-follow up memakai tanggal registrasinya. Customer dengan no. HP
 * yang tidak bisa dihubungi (tersamar "******24", "#N/A", terlalu pendek) tidak dimasukkan.
 */
export async function getJadwalFu(hariIni: string): Promise<JadwalRow[]> {
  const batas = geserTanggal(hariIni, -FU_JEDA_HARI);
  const besok = geserTanggal(hariIni, 1);
  const rows = await query<JadwalRow>(
    `SELECT c.id_customer, c.nama_customer, c.alamat_customer, c.kecamatan, c.kabupaten, c.provinsi,
            c.hp_customer, c.ro_count, c.tgl_terakhir, c.tgl_foll_terakhir, c.klasifikasi, c.crm
       FROM data_customer c
      WHERE c.hp_customer REGEXP '^[+]?[0-9][0-9 .-]{7,}[0-9]'
        AND (COALESCE(c.tgl_foll_terakhir, c.tgl_reg) <= ?
             OR (c.tgl_foll_terakhir >= ? AND c.tgl_foll_terakhir < ?))
      ORDER BY c.tgl_terakhir ASC, c.id_customer ASC
      LIMIT ?`,
    [batas, hariIni, besok, FU_JADWAL],
  );
  if (!rows.length) return rows;

  const fu = await query<RowDataPacket & RiwayatFu & { hp_cust: string }>(
    `SELECT hp_cust, tgl_fu, hasil_fu, nama_cs, keterangan
       FROM rekap_fu
      WHERE hp_cust IN (?)
      ORDER BY tgl_fu DESC, id_cs DESC`,
    [rows.map((r) => r.hp_customer)],
  );
  const perHp = new Map<string, RiwayatFu[]>();
  for (const f of fu) {
    const k = f.hp_cust.toLowerCase();
    const list = perHp.get(k) ?? [];
    if (list.length < 10) list.push({ tgl_fu: f.tgl_fu, hasil_fu: f.hasil_fu, nama_cs: f.nama_cs, keterangan: f.keterangan });
    perHp.set(k, list);
  }
  for (const r of rows) {
    r.riwayat = perHp.get(r.hp_customer.toLowerCase()) ?? [];
    const terbaru = r.riwayat[0];
    r.hasil_hari_ini = terbaru && terbaru.tgl_fu.slice(0, 10) === hariIni ? terbaru.hasil_fu : null;
  }
  return rows;
}

/**
 * Catat hasil follow up. Satu catatan per customer per hari: bila hari ini sudah ada,
 * hasilnya diganti (PHP berniat mencegah dobel tapi pengecekannya tidak pernah berhasil).
 * Nama CS yang dicatat = CRM customer (sama dengan PHP), atau user yang login bila kosong.
 */
export async function simpanFu(hp: string, hasil: HasilFu, keterangan: string | null, user: string) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [cust] = await conn.query<(RowDataPacket & { nama_customer: string | null; hp_customer: string; crm: string | null })[]>(
      "SELECT nama_customer, hp_customer, crm FROM data_customer WHERE hp_customer = ? LIMIT 1 FOR UPDATE",
      [hp],
    );
    const c = cust[0];
    if (!c) {
      await conn.rollback();
      return null;
    }
    const waktu = nowJakarta();
    const hariIni = waktu.slice(0, 10);
    const [ada] = await conn.query<(RowDataPacket & { id_cs: number })[]>(
      `SELECT id_cs FROM rekap_fu WHERE hp_cust = ? AND tgl_fu >= ? AND tgl_fu < ? ORDER BY tgl_fu DESC LIMIT 1`,
      [c.hp_customer, hariIni, geserTanggal(hariIni, 1)],
    );
    const namaCs = c.crm?.trim() || user;
    if (ada[0]) {
      await conn.query("UPDATE rekap_fu SET tgl_fu = ?, hasil_fu = ?, keterangan = ?, nama_cs = ? WHERE id_cs = ?", [
        waktu,
        hasil,
        keterangan,
        namaCs,
        ada[0].id_cs,
      ]);
    } else {
      await conn.query(
        "INSERT INTO rekap_fu (nama_cs, tgl_fu, hasil_fu, keterangan, nama_cust, hp_cust) VALUES (?, ?, ?, ?, ?, ?)",
        [namaCs, waktu, hasil, keterangan, c.nama_customer, c.hp_customer],
      );
    }
    await conn.query("UPDATE data_customer SET tgl_foll_terakhir = ? WHERE hp_customer = ?", [waktu, c.hp_customer]);
    await conn.commit();
    return { nama: c.nama_customer ?? c.hp_customer, diganti: !!ada[0] };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}

// ---------------- Rekap aktivitas follow up ----------------

export type RekapFilter = { dari: string; sampai: string; hasil?: HasilFu; q?: string; page: number };

export type RekapRow = RowDataPacket & {
  id_cs: number;
  tgl_fu: string;
  hasil_fu: string | null;
  nama_cs: string | null;
  keterangan: string | null;
  nama_cust: string | null;
  hp_cust: string | null;
  alamat_customer: string | null;
  kecamatan: string | null;
  kabupaten: string | null;
  provinsi: string | null;
  ro_count: string | null;
  tgl_terakhir: string | null;
  klasifikasi: string | null;
};

function rekapWhere(f: RekapFilter) {
  const where = ["r.tgl_fu >= ?", "r.tgl_fu < ?"];
  const params: unknown[] = [f.dari, geserTanggal(f.sampai, 1)];
  if (f.hasil) {
    where.push("r.hasil_fu = ?");
    params.push(f.hasil);
  }
  if (f.q) {
    where.push("(r.nama_cust LIKE ? OR r.hp_cust LIKE ? OR r.nama_cs LIKE ?)");
    const like = likeParam(f.q);
    params.push(like, like, like);
  }
  return { sql: where.join(" AND "), params };
}

const REKAP_SELECT = `
  SELECT r.id_cs, r.tgl_fu, r.hasil_fu, r.nama_cs, r.keterangan, r.nama_cust, r.hp_cust,
         c.alamat_customer, c.kecamatan, c.kabupaten, c.provinsi, c.ro_count, c.tgl_terakhir, c.klasifikasi
    FROM rekap_fu r
    LEFT JOIN data_customer c ON c.hp_customer = r.hp_cust`;

export async function getRekapFu(f: RekapFilter) {
  const w = rekapWhere(f);
  const [[s], rows] = await Promise.all([
    query<RowDataPacket & { n: number; positif: number | null; negatif: number | null; customer: number }>(
      `SELECT COUNT(*) AS n, SUM(r.hasil_fu = '1') AS positif, SUM(r.hasil_fu = '0') AS negatif,
              COUNT(DISTINCT r.hp_cust) AS customer
         FROM rekap_fu r WHERE ${w.sql}`,
      w.params,
    ),
    query<RekapRow>(`${REKAP_SELECT} WHERE ${w.sql} ORDER BY r.tgl_fu DESC, r.id_cs DESC LIMIT ? OFFSET ?`, [
      ...w.params,
      CS_PAGE_SIZE,
      (f.page - 1) * CS_PAGE_SIZE,
    ]),
  ]);
  const total = Number(s?.n ?? 0);
  return {
    rows,
    total,
    positif: Number(s?.positif ?? 0),
    negatif: Number(s?.negatif ?? 0),
    customer: Number(s?.customer ?? 0),
    pages: Math.max(1, Math.ceil(total / CS_PAGE_SIZE)),
  };
}

export async function getRekapFuExport(f: RekapFilter) {
  const w = rekapWhere(f);
  const rows = await query<RekapRow>(`${REKAP_SELECT} WHERE ${w.sql} ORDER BY r.tgl_fu DESC, r.id_cs DESC LIMIT ?`, [
    ...w.params,
    CS_EXPORT_LIMIT + 1,
  ]);
  const truncated = rows.length > CS_EXPORT_LIMIT;
  return { rows: truncated ? rows.slice(0, CS_EXPORT_LIMIT) : rows, truncated };
}

/** Tanggal follow up terakhir yang tercatat (YYYY-MM-DD), untuk rentang bawaan rekap. */
export async function getFuTerakhir(): Promise<string | null> {
  const [r] = await query<RowDataPacket & { t: string | null }>("SELECT DATE(MAX(tgl_fu)) AS t FROM rekap_fu");
  return r?.t ?? null;
}

// ---------------- Performa harian ----------------

export type FuHarian = { tanggal: string; positif: number; negatif: number };

/**
 * Jumlah customer yang di-follow up per hari & hasilnya. Bila satu customer tercatat lebih dari
 * sekali di hari yang sama (data lama), yang dihitung hasil terakhirnya.
 */
export async function getFuHarian(dari: string, sampai: string): Promise<FuHarian[]> {
  const rows = await query<RowDataPacket & { tanggal: string; positif: number | null; negatif: number | null }>(
    `SELECT t.tanggal, SUM(r.hasil_fu = '1') AS positif, SUM(r.hasil_fu = '0') AS negatif
       FROM (SELECT DATE(tgl_fu) AS tanggal, hp_cust, MAX(id_cs) AS id_cs
               FROM rekap_fu
              WHERE tgl_fu >= ? AND tgl_fu < ?
              GROUP BY DATE(tgl_fu), hp_cust) t
       JOIN rekap_fu r ON r.id_cs = t.id_cs
      GROUP BY t.tanggal
      ORDER BY t.tanggal`,
    [dari, geserTanggal(sampai, 1)],
  );
  const map = new Map(rows.map((r) => [r.tanggal, r]));
  const out: FuHarian[] = [];
  for (let d = dari; d <= sampai; d = geserTanggal(d, 1)) {
    const r = map.get(d);
    out.push({ tanggal: d, positif: Number(r?.positif ?? 0), negatif: Number(r?.negatif ?? 0) });
  }
  return out;
}

/** Follow up per CS pada rentang tanggal (hasil terakhir per customer per hari). */
export async function getFuPerCs(dari: string, sampai: string) {
  const rows = await query<RowDataPacket & { nama_cs: string | null; positif: number | null; negatif: number | null }>(
    `SELECT r.nama_cs, SUM(r.hasil_fu = '1') AS positif, SUM(r.hasil_fu = '0') AS negatif
       FROM (SELECT MAX(id_cs) AS id_cs
               FROM rekap_fu
              WHERE tgl_fu >= ? AND tgl_fu < ?
              GROUP BY DATE(tgl_fu), hp_cust) t
       JOIN rekap_fu r ON r.id_cs = t.id_cs
      GROUP BY r.nama_cs
      ORDER BY COUNT(*) DESC`,
    [dari, geserTanggal(sampai, 1)],
  );
  return rows.map((r) => ({
    cs: r.nama_cs?.trim() || "—",
    positif: Number(r.positif ?? 0),
    negatif: Number(r.negatif ?? 0),
  }));
}
