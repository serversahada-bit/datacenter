import type { NextRequest } from "next/server";
import { findMenu } from "@/lib/dal";
import { buildXlsx, xlsxResponse } from "@/lib/excel";
import { CS_EXPORT_LIMIT, getRekapFuExport, HASIL_LABEL, type RekapRow } from "@/lib/queries/cs";
import { KLASIFIKASI } from "@/lib/queries/customer";
import { formatDate, formatNumber } from "@/lib/format";
import { parseRekapFilter } from "../filter";

/** Excel rekap aktivitas follow up (PHP: fn_control/period12). */
export async function GET(request: NextRequest) {
  if (!(await findMenu("/cs/rekap"))) {
    return new Response("Tidak punya akses ke menu Rekap Aktivitas.", { status: 403 });
  }
  const f = await parseRekapFilter(Object.fromEntries(request.nextUrl.searchParams.entries()));
  const { rows, truncated } = await getRekapFuExport(f);

  const buffer = await buildXlsx<RekapRow>({
    sheet: "Rekap Follow Up",
    notes: [
      "Rekap Aktivitas Follow Up — PT Sahada Laku Utama",
      `Tanggal follow up: ${formatDate(f.dari)} s.d. ${formatDate(f.sampai)}`,
      [f.hasil && `respon ${HASIL_LABEL[f.hasil]}`, f.q && `cari "${f.q}"`].filter(Boolean).join(", ") || "Filter: tidak ada",
      `${formatNumber(rows.length)} follow up${truncated ? ` (dibatasi ${formatNumber(CS_EXPORT_LIMIT)} baris)` : ""}`,
    ],
    columns: [
      { header: "Tanggal Follow Up", value: (r) => r.tgl_fu, width: 19 },
      { header: "Customer", value: (r) => r.nama_cust, width: 24 },
      { header: "No. HP", value: (r) => r.hp_cust, width: 16 },
      {
        header: "Alamat",
        value: (r) =>
          [r.alamat_customer, r.kecamatan, r.kabupaten, r.provinsi && `Prov. ${r.provinsi}`].filter(Boolean).join(", "),
        width: 50,
      },
      { header: "Repeat order", value: (r) => r.ro_count, type: "number", width: 12 },
      { header: "Transaksi terakhir", value: (r) => r.tgl_terakhir, width: 19 },
      { header: "Klasifikasi", value: (r) => (r.klasifikasi ? KLASIFIKASI[r.klasifikasi.trim()] : null), width: 11 },
      { header: "Respon", value: (r) => (r.hasil_fu ? (HASIL_LABEL[r.hasil_fu] ?? r.hasil_fu) : null), width: 10 },
      { header: "Catatan", value: (r) => r.keterangan, width: 30 },
      { header: "CS", value: (r) => r.nama_cs, width: 14 },
    ],
    rows,
  });
  return xlsxResponse(buffer, `Rekap_Follow_Up_${f.dari}_sd_${f.sampai}.xlsx`);
}
