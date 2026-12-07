import "server-only";
import ExcelJS from "exceljs";
import type { RowDataPacket } from "mysql2";
import { db } from "@/lib/db";
import { cellRaw, cellText, chunk, parseTanggal } from "./parse";
import { logUpload } from "./upload-log";

// Upload file Excel pembayaran COD dari ekspedisi ke tabel excel_ninja_express.
// Posisi kolom sama dengan excel_model.php di aplikasi PHP (indeks mulai 0).

export type Ekspedisi = "ninja" | "jne" | "jnt" | "pos";

type Format = {
  label: string;
  kode: string;
  /** Baris & kolom judul yang dipakai untuk memastikan file-nya benar */
  judul: { baris: number; kolom: number; teks: string };
  mulai: number;
  kolom: { tanggal: number; resi: number; customer: number; nominal: number; stBayar?: number };
  /** Hapus titik pemisah ribuan pada nominal teks */
  buangTitik: boolean;
  simpanJam: boolean;
};

export const FORMAT_EKSPEDISI: Record<Ekspedisi, Format> = {
  ninja: {
    label: "Ninja Express",
    kode: "NINJA",
    judul: { baris: 3, kolom: 1, teks: "tracking id" },
    mulai: 4,
    kolom: { tanggal: 0, resi: 1, customer: 2, nominal: 4 },
    buangTitik: false,
    simpanJam: false,
  },
  jne: {
    label: "JNE",
    kode: "JNE",
    judul: { baris: 0, kolom: 5, teks: "cnote no" },
    mulai: 1,
    kolom: { tanggal: 6, resi: 5, customer: 4, nominal: 22 },
    buangTitik: false,
    simpanJam: false,
  },
  jnt: {
    label: "J&T",
    kode: "JNT",
    judul: { baris: 0, kolom: 0, teks: "no. waybill" },
    mulai: 1,
    kolom: { tanggal: 1, resi: 0, customer: 4, nominal: 6 },
    buangTitik: true,
    simpanJam: true,
  },
  pos: {
    label: "POS Indonesia",
    kode: "POS",
    judul: { baris: 0, kolom: 1, teks: "resi" },
    mulai: 1,
    kolom: { tanggal: 19, resi: 1, customer: 6, nominal: 15, stBayar: 18 },
    buangTitik: true,
    simpanJam: false,
  },
};

const kolomHuruf = (i: number) => {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
};

/** Contoh: "kolom B baris 4 berisi 'Tracking ID'" — untuk petunjuk di form. */
export function petunjukFormat(e: Ekspedisi) {
  const j = FORMAT_EKSPEDISI[e].judul;
  return `Sheet pertama, sel ${kolomHuruf(j.kolom)}${j.baris + 1} berisi "${j.teks}"`;
}

export class FormatError extends Error {}

export type RingkasanExcel = {
  ekspedisi: string;
  namaFile: string;
  sheet: string;
  barisData: number;
  baru: number;
  update: number;
  totalNominal: number;
  tanggal: { dari: string; sampai: string } | null;
  dilewati: { alasan: string; jumlah: number }[];
};

function nominalText(v: unknown, buangTitik: boolean) {
  if (typeof v === "number") return String(v);
  const s = cellText(v);
  return buangTitik ? s.replace(/\./g, "") : s;
}

function nominalAngka(s: string) {
  const t = s.includes(",") ? s.replace(/\./g, "").replace(",", ".") : s;
  const n = Number(t.replace(/[^\d.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export async function imporExcelEkspedisi(
  jenis: Ekspedisi,
  file: { name: string; buffer: ArrayBuffer },
  operator: string,
): Promise<RingkasanExcel> {
  const f = FORMAT_EKSPEDISI[jenis];
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(file.buffer);
  } catch {
    throw new FormatError("File tidak bisa dibaca. Pastikan formatnya .xlsx (bukan .xls atau .csv).");
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new FormatError("File tidak berisi sheet.");

  const rows: unknown[][] = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const vals = ws.getRow(r).values;
    rows.push(Array.isArray(vals) ? vals.slice(1) : []);
  }

  const judul = cellText(rows[f.judul.baris]?.[f.judul.kolom]).toLowerCase();
  if (judul !== f.judul.teks) {
    throw new FormatError(
      `Ini bukan file ${f.label}: sel ${kolomHuruf(f.judul.kolom)}${f.judul.baris + 1} seharusnya "${f.judul.teks}"` +
        (judul ? `, tapi berisi "${judul}".` : ", tapi kosong."),
    );
  }

  const dilewati = new Map<string, number>();
  const lewati = (a: string) => dilewati.set(a, (dilewati.get(a) ?? 0) + 1);
  const data = new Map<string, (string | null)[]>();
  const tanggal: string[] = [];
  let total = 0;

  for (const row of rows.slice(f.mulai)) {
    const resi = cellText(row[f.kolom.resi]).replace(/'/g, "");
    if (!resi) continue;
    if (f.kolom.stBayar !== undefined) {
      const st = cellText(row[f.kolom.stBayar]).toLowerCase();
      if (!st || st === "retur") {
        lewati(st ? "Status bayar retur" : "Status bayar kosong");
        continue;
      }
    }
    const t = parseTanggal(cellRaw(row[f.kolom.tanggal]));
    if (!t) lewati("Tanggal tidak terbaca (disimpan kosong)");
    else tanggal.push(t.date);
    const nominal = nominalText(row[f.kolom.nominal], f.buangTitik);
    total += nominalAngka(nominal);
    // Resi yang sama muncul dua kali → baris terakhir yang dipakai (seperti PHP).
    data.set(resi.toLowerCase(), [
      resi,
      cellText(row[f.kolom.customer]),
      nominal,
      t?.date ?? null,
      f.kode,
      f.simpanJam ? t?.time ?? null : null,
    ]);
  }

  const list = [...data.values()];
  if (!list.length) throw new FormatError("Tidak ada baris resi yang bisa disimpan di file ini.");
  const lama = new Set<string>();
  for (const part of chunk(list.map((r) => r[0] as string), 1000)) {
    const [rs] = await db.query<(RowDataPacket & { t: string })[]>(
      "SELECT id_tracking AS t FROM excel_ninja_express WHERE id_tracking IN (?)",
      [part],
    );
    rs.forEach((r) => lama.add(r.t.trimEnd().toLowerCase()));
  }

  const namaFile = file.name.replace(/\.[^.]+$/, "");
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await logUpload(conn, namaFile, ws.name, operator);
    const upd = ["nama_customer", "nominal", "tanggal", "ekspedisi", ...(f.simpanJam ? ["jam"] : [])]
      .map((c) => `${c} = VALUES(${c})`)
      .join(", ");
    for (const part of chunk(list, 500)) {
      await conn.query(
        `INSERT INTO excel_ninja_express (id_tracking, nama_customer, nominal, tanggal, ekspedisi, jam) VALUES ?
         ON DUPLICATE KEY UPDATE ${upd}`,
        [part],
      );
    }
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  tanggal.sort();
  const baru = list.filter((r) => !lama.has((r[0] as string).trimEnd().toLowerCase())).length;
  return {
    ekspedisi: f.label,
    namaFile,
    sheet: ws.name,
    barisData: list.length,
    baru,
    update: list.length - baru,
    totalNominal: total,
    tanggal: tanggal.length ? { dari: tanggal[0], sampai: tanggal[tanggal.length - 1] } : null,
    dilewati: [...dilewati].map(([alasan, jumlah]) => ({ alasan, jumlah })),
  };
}
