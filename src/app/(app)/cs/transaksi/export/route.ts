import type { NextRequest } from "next/server";
import { findMenu } from "@/lib/dal";
import { buildXlsx, xlsxResponse, type ExcelColumn } from "@/lib/excel";
import { CS_EXPORT_LIMIT, getBulanTransaksi, getCsTransaksiExport, type CsTransaksiRow } from "@/lib/queries/cs";
import { formatMonth, formatNumber } from "@/lib/format";
import { parseCsTransaksiFilter } from "../filter";

const barang: ExcelColumn<CsTransaksiRow>[] = ([1, 2, 3, 4, 5] as const).flatMap((i) => [
  { header: `Barang ${i}`, value: (r: CsTransaksiRow) => r[`barang_${i}`], width: 18 },
  { header: `Jumlah ${i}`, value: (r: CsTransaksiRow) => (r[`barang_${i}`] ? r[`jumlah_${i}`] : null), type: "number" as const },
  { header: `Harga ${i}`, value: (r: CsTransaksiRow) => (r[`barang_${i}`] ? r[`harga_${i}`] : null), type: "rupiah" as const },
]);

/** Excel transaksi satu bulan, kolom sama dengan PHP (fn_control/trans2). */
export async function GET(request: NextRequest) {
  if (!(await findMenu("/cs/transaksi"))) {
    return new Response("Tidak punya akses ke menu Transaksi.", { status: 403 });
  }
  const f = parseCsTransaksiFilter(Object.fromEntries(request.nextUrl.searchParams.entries()), await getBulanTransaksi());
  const { rows, truncated } = await getCsTransaksiExport(f);

  const buffer = await buildXlsx<CsTransaksiRow>({
    sheet: "Transaksi",
    notes: [
      "Transaksi — PT Sahada Laku Utama",
      `Bulan ${formatMonth(f.bulan)} (menurut timestamp)${f.q ? `, cari "${f.q}"` : ""}`,
      `${formatNumber(rows.length)} transaksi${truncated ? ` (dibatasi ${formatNumber(CS_EXPORT_LIMIT)} baris)` : ""}`,
    ],
    columns: [
      { header: "Tanggal", value: (r) => r.time_stamp, width: 19 },
      { header: "Kode Booking", value: (r) => r.kode_booking, width: 16 },
      { header: "No Resi", value: (r) => r.resi, width: 18 },
      { header: "Nama", value: (r) => r.first_name, width: 22 },
      {
        header: "Alamat",
        value: (r) => [r.alamat, r.kecamatan, r.kota, r.provinsi].filter(Boolean).join(", "),
        width: 50,
      },
      { header: "No. Tlp", value: (r) => (r.contack ? `+${r.contack.replace(/^\+/, "")}` : null), width: 16 },
      { header: "Ongkir", value: (r) => r.ongkir, type: "rupiah" },
      { header: "Ekspedisi", value: (r) => r.ekspedisi, width: 12 },
      { header: "Cara Bayar", value: (r) => r.tipe_pembayaran, width: 12 },
      { header: "ADV", value: (r) => r.adv, width: 14 },
      { header: "CS", value: (r) => r.cs, width: 14 },
      { header: "RO", value: (r) => r.ro, width: 6 },
      ...barang,
      { header: "Total Harga", value: (r) => r.total_harga, type: "rupiah" },
      { header: "Fee", value: (r) => r.fee, type: "rupiah" },
    ],
    rows,
  });
  return xlsxResponse(buffer, `Transaksi_${f.bulan}.xlsx`);
}
