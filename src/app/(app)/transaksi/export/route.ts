import type { NextRequest } from "next/server";
import { findMenu } from "@/lib/dal";
import { buildXlsx, xlsxResponse, type ExcelColumn } from "@/lib/excel";
import { pickColumns, TRANSAKSI_COLUMNS } from "@/lib/export-columns";
import { getTransaksiExport, parseFilter, EXPORT_LIMIT, type TransaksiRow } from "@/lib/queries/transaksi";
import { getStatusRingkasMap, statusRingkas } from "@/lib/queries/lookup";
import { STATUS_GROUP_LABEL } from "@/lib/status-paket";
import { formatDate, formatNumber } from "@/lib/format";
import { spFromUrl, todayJakarta } from "@/lib/sql";

type Row = TransaksiRow & { status_ringkas: string | null };

const num = (v: string | null) => {
  if (v === null || v.trim() === "") return null;
  const n = Number(v.includes(",") ? v.replace(/\./g, "").replace(",", ".") : v);
  return Number.isFinite(n) ? n : v;
};

// Lebar kolom diambil dari file Excel lama (piksel ÷ 7 ≈ lebar karakter Excel).
const VALUE: Record<string, Omit<ExcelColumn<Row>, "header">> = {
  tanggal_proses: { value: (r) => r.tanggal_proses, width: 14 },
  timestamp: { value: (r) => r.time_stamp, width: 17 },
  kode_boking: { value: (r) => r.kode_booking, width: 20 },
  resi: { value: (r) => r.resi, width: 27 },
  nama: { value: (r) => r.first_name, width: 30 },
  alamat: {
    value: (r) => [r.alamat, r.kecamatan, r.kota, r.provinsi].filter(Boolean).join(", "),
    width: 36,
    align: "left",
  },
  kota_kabupaten: { value: (r) => r.kota, width: 25 },
  kecamatan: { value: (r) => r.kecamatan, width: 25 },
  provinsi: { value: (r) => r.provinsi, width: 22 },
  no_tlp: { value: (r) => r.contack, type: "text", width: 17 },
  // Seperti file lama: Harga Total = total harga barang; ongkir, fee, diskon di kolom sendiri.
  harga_total: { value: (r) => r.total_harga, type: "number", width: 11 },
  ongkir: { value: (r) => r.ongkir, type: "number", width: 9 },
  ekspedisi: { value: (r) => r.ekspedisi, width: 16 },
  cara_bayar: { value: (r) => r.cara_bayar ?? r.tipe_pembayaran, width: 15 },
  adv: { value: (r) => r.kelompok_adv ?? r.adv, width: 10 },
  cs: { value: (r) => r.kelompok_cs ?? r.cs, width: 16 },
  ro_sheet: { value: (r) => r.ro, width: 9 },
  fee: { value: (r) => r.fee, type: "number", width: 8 },
  diskon: { value: (r) => r.diskon, type: "number", width: 8 },
  promo: { value: (r) => r.promo, width: 18 },
  keterangan: { value: (r) => r.keterangan, width: 24 },
  ...Object.fromEntries(
    ([1, 2, 3, 4, 5] as const).flatMap((i) => [
      [`barang_${i}`, { value: (r: Row) => r[`barang_${i}`], width: 20 }],
      [`jumlah_${i}`, { value: (r: Row) => num(r[`jumlah_${i}`]), type: "number" as const, width: 8 }],
      [`harga_${i}`, { value: (r: Row) => num(r[`harga_${i}`]), type: "number" as const, width: 9 }],
    ]),
  ),
  hadiah: { value: (r) => r.hadiah, width: 20 },
  status_pembayaran: {
    value: (r) => (Number(r.lunas) ? "Sudah terbayar" : "Belum terbayar"),
    width: 16,
    color: "FFFF0000",
  },
  status_paket: { value: (r) => r.status_ringkas, width: 14 },
  tanggal_selesai: { value: (r) => r.tgl_st_terakhir, width: 13 },
  adv_mentah: { value: (r) => r.adv, width: 13 },
  cs_mentah: { value: (r) => r.cs, width: 20 },
};

export async function GET(request: NextRequest) {
  if (!(await findMenu("/transaksi"))) {
    return new Response("Tidak punya akses ke menu List Transaksi.", { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const f = parseFilter(spFromUrl(sp));
  const picked = pickColumns(TRANSAKSI_COLUMNS, sp.getAll("kolom"));

  const [{ rows, truncated }, statusMap] = await Promise.all([getTransaksiExport(f), getStatusRingkasMap()]);
  const data: Row[] = rows.map((r) => ({ ...r, status_ringkas: statusRingkas(statusMap, r.status_paket) }));

  const periode =
    f.dari || f.sampai
      ? `Periode tanggal proses: ${formatDate(f.dari) === "—" ? "awal" : formatDate(f.dari)} s.d. ${formatDate(f.sampai) === "—" ? "sekarang" : formatDate(f.sampai)}`
      : "Periode tanggal proses: semua";
  const filters = [
    f.q && `cari "${f.q}"`,
    f.kcs.length && `kelompok CS ${f.kcs.join(" atau ")}`,
    f.kadv.length && `kelompok ADV ${f.kadv.join(" atau ")}`,
    f.cs.length && `CS ${f.cs.join(" atau ")}`,
    f.adv.length && `ADV ${f.adv.join(" atau ")}`,
    f.channel.length && `channel ${f.channel.join(" atau ")}`,
    f.produk.length && `produk ${f.produk.join(" atau ")}`,
    f.status.length && `status ${f.status.map((s) => STATUS_GROUP_LABEL[s].toLowerCase()).join(" atau ")}`,
    f.bayar && (f.bayar === "lunas" ? "sudah terbayar" : "belum terbayar"),
  ].filter(Boolean);

  const buffer = await buildXlsx<Row>({
    sheet: `Data_Transaksi_dari_${f.dari ?? "awal"}`,
    style: "klasik",
    noHeader: "NO",
    infoSheet: {
      name: "Keterangan",
      lines: [
        "List Transaksi — PT Sahada Laku Utama",
        periode,
        filters.length ? `Filter: ${filters.join(", ")}` : "Filter: tidak ada",
        `${formatNumber(data.length)} transaksi${truncated ? ` (dibatasi ${formatNumber(EXPORT_LIMIT)} baris pertama — persempit filter untuk data lengkap)` : ""}`,
      ],
    },
    columns: picked.map((c) => ({ header: c.header ?? c.label, ...VALUE[c.key] })),
    rows: data,
  });

  const name = `Data_Transaksi_dari_${f.dari ?? "awal"}_sampai_${f.sampai ?? todayJakarta()}.xlsx`;
  return xlsxResponse(buffer, name);
}
