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

const VALUE: Record<string, Omit<ExcelColumn<Row>, "header">> = {
  tanggal_proses: { value: (r) => r.tanggal_proses, width: 12 },
  timestamp: { value: (r) => r.time_stamp, width: 19 },
  kode_boking: { value: (r) => r.kode_booking, width: 16 },
  resi: { value: (r) => r.resi, width: 18 },
  nama: { value: (r) => r.first_name, width: 22 },
  alamat: {
    value: (r) => [r.alamat, r.kecamatan, r.kota, r.provinsi].filter(Boolean).join(", "),
    width: 48,
  },
  kota_kabupaten: { value: (r) => r.kota },
  kecamatan: { value: (r) => r.kecamatan },
  provinsi: { value: (r) => r.provinsi },
  no_tlp: { value: (r) => r.contack, width: 15 },
  harga_total: { value: (r) => r.omset, type: "rupiah" },
  ongkir: { value: (r) => r.ongkir, type: "rupiah" },
  fee: { value: (r) => r.fee, type: "rupiah" },
  diskon: { value: (r) => r.diskon, type: "rupiah" },
  promo: { value: (r) => r.promo },
  ekspedisi: { value: (r) => r.ekspedisi, width: 12 },
  cara_bayar: { value: (r) => r.cara_bayar ?? r.tipe_pembayaran, width: 14 },
  status_pembayaran: { value: (r) => (Number(r.lunas) ? "Sudah terbayar" : "Belum terbayar"), width: 15 },
  status_paket: { value: (r) => r.status_ringkas, width: 16 },
  tanggal_selesai: { value: (r) => r.tgl_st_terakhir, width: 12 },
  adv: { value: (r) => r.kelompok_adv ?? r.adv },
  cs: { value: (r) => r.kelompok_cs ?? r.cs },
  adv_mentah: { value: (r) => r.adv },
  cs_mentah: { value: (r) => r.cs },
  ro_sheet: { value: (r) => r.ro, width: 10 },
  keterangan: { value: (r) => r.keterangan, width: 24 },
  hadiah: { value: (r) => r.hadiah, width: 20 },
  ...Object.fromEntries(
    ([1, 2, 3, 4, 5] as const).flatMap((i) => [
      [`barang_${i}`, { value: (r: Row) => r[`barang_${i}`], width: 18 }],
      [`jumlah_${i}`, { value: (r: Row) => num(r[`jumlah_${i}`]), type: "number" as const, width: 9 }],
      [`harga_${i}`, { value: (r: Row) => num(r[`harga_${i}`]), type: "rupiah" as const }],
    ]),
  ),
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
    sheet: "Transaksi",
    notes: [
      "List Transaksi — PT Sahada Laku Utama",
      periode,
      filters.length ? `Filter: ${filters.join(", ")}` : "Filter: tidak ada",
      `${formatNumber(data.length)} transaksi${truncated ? ` (dibatasi ${formatNumber(EXPORT_LIMIT)} baris pertama — persempit filter untuk data lengkap)` : ""}`,
    ],
    columns: picked.map((c) => ({ header: c.label, ...VALUE[c.key] })),
    rows: data,
  });

  const name = `Transaksi_${f.dari ?? "awal"}_sd_${f.sampai ?? todayJakarta()}.xlsx`;
  return xlsxResponse(buffer, name);
}
