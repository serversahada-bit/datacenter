import { findMenu } from "@/lib/dal";
import { buildXlsx, xlsxResponse } from "@/lib/excel";
import { getCustomerByHp, getRiwayatOrder, type RiwayatOrder } from "@/lib/queries/customer";
import { getStatusRingkasMap, statusRingkas } from "@/lib/queries/lookup";

/** Riwayat order satu customer dalam Excel (pengganti "Download Excel" di modal detail customer PHP). */
export async function GET(_req: Request, ctx: RouteContext<"/customer/[hp]/export">) {
  if (!(await findMenu("/customer"))) {
    return new Response("Tidak punya akses ke menu Customer.", { status: 403 });
  }
  const { hp } = await ctx.params;
  if (!/^\d{5,20}$/.test(hp)) return new Response("Nomor tidak valid.", { status: 400 });

  const [c, orders, statusMap] = await Promise.all([getCustomerByHp(hp), getRiwayatOrder(hp), getStatusRingkasMap()]);
  const nama = c?.nama_customer || orders[0]?.first_name || hp;

  const produk = (o: RiwayatOrder, i: 1 | 2 | 3 | 4 | 5) => o[`barang_${i}`];
  const jumlah = (o: RiwayatOrder, i: 1 | 2 | 3 | 4 | 5) => o[`jumlah_${i}`];

  const buffer = await buildXlsx<RiwayatOrder>({
    sheet: "Riwayat order",
    notes: [`Riwayat order ${nama} (${c?.hp_customer ?? hp})`, `${orders.length} order`],
    columns: [
      { header: "Tanggal proses", value: (o) => o.tanggal_proses, width: 12 },
      { header: "Timestamp", value: (o) => o.time_stamp, width: 19 },
      { header: "Kode booking", value: (o) => o.kode_booking, width: 16 },
      { header: "Nama", value: (o) => o.first_name, width: 22 },
      ...([1, 2, 3, 4, 5] as const).flatMap((i) => [
        { header: `Produk ${i}`, value: (o: RiwayatOrder) => produk(o, i), width: 18 },
        { header: `Jumlah ${i}`, value: (o: RiwayatOrder) => jumlah(o, i), type: "number" as const, width: 9 },
      ]),
      { header: "Total bersih", value: (o) => o.omset, type: "rupiah" },
      { header: "CS", value: (o) => o.cs },
      { header: "ADV", value: (o) => o.adv },
      { header: "Ekspedisi", value: (o) => o.ekspedisi, width: 12 },
      { header: "Resi", value: (o) => o.resi, width: 18 },
      { header: "Cara bayar", value: (o) => o.tipe_pembayaran, width: 14 },
      { header: "Status paket", value: (o) => statusRingkas(statusMap, o.status_paket), width: 16 },
      { header: "Kota", value: (o) => o.kota },
      { header: "Alamat", value: (o) => o.alamat, width: 40 },
    ],
    rows: [...orders].reverse(),
  });
  return xlsxResponse(buffer, `Riwayat_${nama}_${hp}.xlsx`);
}
