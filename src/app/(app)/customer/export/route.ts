import type { NextRequest } from "next/server";
import { findMenu } from "@/lib/dal";
import { buildXlsx, xlsxResponse, type ExcelColumn } from "@/lib/excel";
import { CUSTOMER_COLUMNS, pickColumns } from "@/lib/export-columns";
import {
  CUSTOMER_EXPORT_LIMIT,
  getCustomersExport,
  KLASIFIKASI,
  parseCustomerFilter,
  type CustomerRow,
} from "@/lib/queries/customer";
import { formatDate, formatNumber } from "@/lib/format";
import { todayJakarta } from "@/lib/sql";

const VALUE: Record<string, Omit<ExcelColumn<CustomerRow>, "header">> = {
  tanggal_terdaftar: { value: (c) => c.tgl_reg, width: 19 },
  nama: { value: (c) => c.nama_customer, width: 24 },
  alamat: {
    value: (c) =>
      [c.alamat_customer, c.kecamatan, c.kabupaten, c.provinsi && `Prov. ${c.provinsi}`].filter(Boolean).join(", "),
    width: 50,
  },
  kontak: { value: (c) => c.hp_customer, width: 16 },
  ro_sheet: { value: (c) => c.ro_sheet, width: 9 },
  ro_count: { value: (c) => c.jumlah_order, type: "number" },
  order_terakhir: { value: (c) => c.tgl_terakhir, width: 19 },
  produk: { value: (c) => c.terakhir?.barang_1, width: 20 },
  qty_produk: { value: (c) => c.terakhir?.jumlah_1, type: "number" },
  total_harga: { value: (c) => c.terakhir?.omset, type: "rupiah" },
  total_belanja: { value: (c) => c.total_belanja, type: "rupiah", width: 15 },
  klasifikasi: { value: (c) => (c.klasifikasi ? KLASIFIKASI[c.klasifikasi.trim()] : null), width: 11 },
};

export async function GET(request: NextRequest) {
  if (!(await findMenu("/customer"))) {
    return new Response("Tidak punya akses ke menu Customer.", { status: 403 });
  }
  const sp = request.nextUrl.searchParams;
  const f = parseCustomerFilter(Object.fromEntries(sp.entries()));
  const picked = pickColumns(CUSTOMER_COLUMNS, sp.getAll("kolom"));
  const { rows, truncated } = await getCustomersExport(f);

  const buffer = await buildXlsx<CustomerRow>({
    sheet: "Customer",
    notes: [
      "Data Customer — PT Sahada Laku Utama",
      f.dari || f.sampai
        ? `Order terakhir: ${f.dari ? formatDate(f.dari) : "awal"} s.d. ${f.sampai ? formatDate(f.sampai) : "sekarang"}`
        : "Order terakhir: semua tanggal",
      [f.q && `cari "${f.q}"`, f.ro && "hanya repeat order", f.klas && `klasifikasi ${KLASIFIKASI[f.klas] ?? "belum ada"}`]
        .filter(Boolean)
        .join(", ") || "Filter: tidak ada",
      `${formatNumber(rows.length)} customer${truncated ? ` (dibatasi ${formatNumber(CUSTOMER_EXPORT_LIMIT)} baris)` : ""}`,
    ],
    columns: picked.map((c) => ({ header: c.label, ...VALUE[c.key] })),
    rows,
  });
  return xlsxResponse(buffer, `Data_Customer_${f.dari ?? "awal"}_sd_${f.sampai ?? todayJakarta()}.xlsx`);
}
