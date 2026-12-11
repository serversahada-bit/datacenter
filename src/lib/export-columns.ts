// Daftar kolom yang bisa dipilih saat download Excel. Kunci sama dengan aplikasi PHP
// (penyesuaian_top → "Aktif / Nonaktif Kolom Table Transaksi" dan data_cover_area).
// File ini dipakai di server (isi sel) dan di browser (daftar centang).

export type ColumnOption = {
  key: string;
  /** Nama di panel pilihan kolom. */
  label: string;
  group: string;
  /** Judul kolom di file Excel; kosong = sama dengan label. */
  header?: string;
};

// Urutan & judul kolom mengikuti file Excel lama (Data_Transaksi_dari_…_sampai_….xls),
// termasuk ejaannya, supaya file baru bisa langsung dipakai di rekap yang sudah ada.
export const TRANSAKSI_COLUMNS: ColumnOption[] = [
  { key: "tanggal_proses", label: "Tanggal proses", header: "Tanggal Prosess", group: "Transaksi" },
  { key: "timestamp", label: "Timestamp", header: "Timestamp", group: "Transaksi" },
  { key: "kode_boking", label: "Kode booking", header: "Kode Boking", group: "Transaksi" },
  { key: "resi", label: "Resi", header: "Resi", group: "Transaksi" },
  { key: "nama", label: "Nama", header: "Nama", group: "Customer" },
  { key: "alamat", label: "Alamat lengkap", header: "Alamat", group: "Customer" },
  { key: "kota_kabupaten", label: "Kota / kabupaten", header: "Kota/kabupaten", group: "Customer" },
  { key: "kecamatan", label: "Kecamatan", header: "kecamatan", group: "Customer" },
  { key: "provinsi", label: "Provinsi", header: "Provinsi", group: "Customer" },
  { key: "no_tlp", label: "No. telepon", header: "No.Tlp", group: "Customer" },
  { key: "harga_total", label: "Harga total", header: "Harga Total", group: "Nilai" },
  { key: "ongkir", label: "Ongkir", header: "Ongkir", group: "Nilai" },
  { key: "ekspedisi", label: "Ekspedisi", header: "Ekspedisi", group: "Pengiriman" },
  { key: "cara_bayar", label: "Cara bayar", header: "Cara Bayar", group: "Pengiriman" },
  { key: "adv", label: "ADV (kelompok)", header: "ADV", group: "Tim" },
  { key: "cs", label: "CS (kelompok)", header: "CS", group: "Tim" },
  { key: "ro_sheet", label: "RO sheet", header: "RO Sheets", group: "Tim" },
  { key: "fee", label: "Fee", header: "Fee", group: "Nilai" },
  { key: "diskon", label: "Diskon", header: "Diskon", group: "Nilai" },
  { key: "promo", label: "Promo", header: "Promo", group: "Nilai" },
  { key: "keterangan", label: "Keterangan", header: "Keterangan", group: "Lainnya" },
  ...([1, 2, 3, 4, 5] as const).flatMap((i) => [
    { key: `barang_${i}`, label: `Barang ${i}`, header: i === 5 ? "barang 5" : `Barang ${i}`, group: "Produk" },
    { key: `jumlah_${i}`, label: `Jumlah ${i}`, header: `Jumlah ${i}`, group: "Produk" },
    { key: `harga_${i}`, label: `Harga ${i}`, header: `Harga ${i}`, group: "Produk" },
  ]),
  { key: "hadiah", label: "Hadiah", header: "Hadiah", group: "Lainnya" },
  { key: "status_pembayaran", label: "Status pembayaran", header: "Status Pembayaran", group: "Pengiriman" },
  { key: "status_paket", label: "Status paket", header: "Status Paket", group: "Pengiriman" },
  { key: "tanggal_selesai", label: "Tanggal status terakhir", header: "Tanggal Selesai", group: "Pengiriman" },
  { key: "adv_mentah", label: "ADV mentah", header: "ADV Mentah", group: "Tim" },
  { key: "cs_mentah", label: "CS mentah", header: "CS Mentah", group: "Tim" },
];

export const CUSTOMER_COLUMNS: ColumnOption[] = [
  { key: "tanggal_terdaftar", label: "Tanggal terdaftar", group: "Customer" },
  { key: "nama", label: "Nama", group: "Customer" },
  { key: "alamat", label: "Alamat", group: "Customer" },
  { key: "kontak", label: "Kontak", group: "Customer" },
  { key: "ro_sheet", label: "RO sheet", group: "Order" },
  { key: "ro_count", label: "Jumlah order (RO count)", group: "Order" },
  { key: "order_terakhir", label: "Order terakhir", group: "Order" },
  { key: "produk", label: "Produk order terakhir", group: "Order" },
  { key: "qty_produk", label: "Qty produk", group: "Order" },
  { key: "total_harga", label: "Total harga order terakhir", group: "Order" },
  { key: "total_belanja", label: "Total belanja (semua order)", group: "Order" },
  { key: "klasifikasi", label: "Klasifikasi", group: "Customer" },
];

/** Ambil kolom yang dipilih dari query string `kolom`; kosong = semua. */
export function pickColumns(all: ColumnOption[], selected: string[]) {
  const set = new Set(selected);
  const picked = all.filter((c) => set.has(c.key));
  return picked.length ? picked : all;
}
