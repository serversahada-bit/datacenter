import "server-only";
import type { RowDataPacket } from "mysql2";
import { db } from "@/lib/db";
import type { SheetData } from "@/lib/google-sheets";
import { chunk, parseTanggal, toDate, toDateTime } from "./parse";
import { logUpload } from "./upload-log";

// Impor status pengiriman dari Google Sheets ke tabel `tracking`
// (sama dengan data_cover_area/update_sheet_tracking di PHP: baris 2 dst, kolom A–Q berdasarkan posisi).

export const TRACKING_RANGE = "A2:AJ";

const KOLOM = [
  "tracking_id", "status", "granular_status", "cod", "senders_name", "sla", "nilai_sla", "dc", "week",
  "rts_reason", "tgl_st_terakhir", "order_creation_date", "nama_product", "3pl", "bantu", "status_paket", "retur_flag",
] as const;

/** Urutan kolom yang diharapkan di sheet (A s/d Q). */
export const TRACKING_JUDUL = [
  "Tracking ID", "Status", "Granular Status", "COD", "Sender's Name", "SLA", "Nilai SLA", "DC", "Week",
  "RTS Reason", "Tgl Status Terakhir", "Order Creation Date", "Nama Product", "3PL", "Bantu", "Status Paket", "Retur Flag",
];

export type ContohTracking = {
  baris: number;
  resi: string;
  order: string | null;
  statusTerakhir: string | null;
  status: string;
  ekspedisi: string;
  baru: boolean;
};

export type RingkasanTracking = {
  namaFile: string;
  tab: string;
  barisData: number;
  baru: number;
  update: number;
  dilewati: { alasan: string; jumlah: number }[];
  status: { status: string; jumlah: number }[];
  tanggalOrder: { dari: string; sampai: string } | null;
  contoh: ContohTracking[];
  disimpan: boolean;
};

const keyOf = (s: string) => s.trimEnd().toLowerCase();

export async function imporSheetTracking(
  sheet: SheetData,
  opts: { simpan: boolean; operator: string },
): Promise<RingkasanTracking> {
  const dilewati = new Map<string, number>();
  const lewati = (a: string) => dilewati.set(a, (dilewati.get(a) ?? 0) + 1);

  const data = sheet.values
    .map((ds, i) => ({ baris: i + 2, ds: KOLOM.map((_, c) => (ds[c] ?? "").trim()) }))
    .filter(({ ds }) => ds.some(Boolean))
    .filter(({ ds }) => (ds[0] ? true : (lewati("Tracking ID kosong"), false)));

  const ids = [...new Set(data.map((d) => d.ds[0]))];
  const lama = new Set<string>();
  for (const part of chunk(ids, 1000)) {
    const [rows] = await db.query<(RowDataPacket & { t: string })[]>(
      "SELECT tracking_id AS t FROM tracking WHERE tracking_id IN (?)",
      [part],
    );
    rows.forEach((r) => lama.add(keyOf(r.t)));
  }

  const dilihat = new Set<string>();
  const status = new Map<string, number>();
  const tanggal: string[] = [];
  const rows = data.map(({ baris, ds }) => {
    const k = keyOf(ds[0]);
    const baru = !lama.has(k) && !dilihat.has(k);
    dilihat.add(k);
    const stTerakhir = ds[10] ? toDate(parseTanggal(ds[10])) : null;
    const order = toDateTime(parseTanggal(ds[11]));
    if (!order) lewati("Order Creation Date tidak terbaca (tanggal lama dipertahankan)");
    else tanggal.push(order.slice(0, 10));
    const st = ds[15] || "(kosong)";
    status.set(st, (status.get(st) ?? 0) + 1);
    const val: (string | null)[] = [...ds];
    val[10] = stTerakhir;
    val[11] = order;
    return { baris, ds, baru, val };
  });

  if (opts.simpan && rows.length) {
    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();
      await logUpload(conn, sheet.title, sheet.tab, opts.operator);
      const cols = KOLOM.map((c) => `\`${c}\``).join(", ");
      const upd = KOLOM.filter((c) => c !== "tracking_id")
        .map((c) =>
          c === "order_creation_date"
            ? "order_creation_date = COALESCE(VALUES(order_creation_date), order_creation_date)"
            : `\`${c}\` = VALUES(\`${c}\`)`,
        )
        .join(", ");
      for (const part of chunk(rows, 500)) {
        await conn.query(`INSERT INTO tracking (${cols}) VALUES ? ON DUPLICATE KEY UPDATE ${upd}`, [
          part.map((r) => r.val),
        ]);
      }
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  tanggal.sort();
  const baru = rows.filter((r) => r.baru).length;
  return {
    namaFile: sheet.title,
    tab: sheet.tab,
    barisData: rows.length,
    baru,
    update: rows.length - baru,
    dilewati: [...dilewati].map(([alasan, jumlah]) => ({ alasan, jumlah })),
    status: [...status]
      .map(([s, jumlah]) => ({ status: s, jumlah }))
      .sort((a, b) => b.jumlah - a.jumlah)
      .slice(0, 8),
    tanggalOrder: tanggal.length ? { dari: tanggal[0], sampai: tanggal[tanggal.length - 1] } : null,
    contoh: rows.slice(0, 8).map((r) => ({
      baris: r.baris,
      resi: r.ds[0],
      order: r.val[11],
      statusTerakhir: r.val[10],
      status: r.ds[15],
      ekspedisi: r.ds[13],
      baru: r.baru,
    })),
    disimpan: opts.simpan,
  };
}
