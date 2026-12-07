import { findMenu } from "@/lib/dal";
import { buildXlsx, xlsxResponse } from "@/lib/excel";
import { getJadwalFu, HASIL_LABEL, selisihHari, type JadwalRow } from "@/lib/queries/cs";
import { KLASIFIKASI } from "@/lib/queries/customer";
import { formatDate, formatNumber } from "@/lib/format";
import { todayJakarta } from "@/lib/sql";

/** Excel jadwal follow up hari ini (PHP: fn_control/costumer2). */
export async function GET() {
  if (!(await findMenu("/cs/customer"))) {
    return new Response("Tidak punya akses ke menu List Customer.", { status: 403 });
  }
  const hariIni = todayJakarta();
  const rows = await getJadwalFu(hariIni);
  const buffer = await buildXlsx<JadwalRow>({
    sheet: "Follow Up",
    notes: [
      "List Customer Follow Up — PT Sahada Laku Utama",
      `Jadwal tanggal ${formatDate(hariIni)}`,
      `${formatNumber(rows.length)} customer`,
    ],
    columns: [
      { header: "Customer", value: (r) => r.nama_customer, width: 24 },
      { header: "No. HP", value: (r) => r.hp_customer, width: 16 },
      {
        header: "Alamat",
        value: (r) =>
          [r.alamat_customer, r.kecamatan, r.kabupaten, r.provinsi && `Prov. ${r.provinsi}`].filter(Boolean).join(", "),
        width: 50,
      },
      { header: "CRM", value: (r) => r.crm, width: 14 },
      { header: "Repeat order", value: (r) => r.ro_count, type: "number", width: 12 },
      { header: "Transaksi terakhir", value: (r) => r.tgl_terakhir, width: 19 },
      { header: "Rentang (hari)", value: (r) => selisihHari(r.tgl_terakhir, hariIni), type: "number", width: 13 },
      { header: "Klasifikasi", value: (r) => (r.klasifikasi ? KLASIFIKASI[r.klasifikasi.trim()] : null), width: 11 },
      { header: "Follow up terakhir", value: (r) => r.tgl_foll_terakhir, width: 19 },
      {
        header: "Status hari ini",
        value: (r) => (r.hasil_hari_ini === null ? "Belum di-follow up" : HASIL_LABEL[r.hasil_hari_ini]),
        width: 18,
      },
    ],
    rows,
  });
  return xlsxResponse(buffer, `Follow_Up_${hariIni}.xlsx`);
}
