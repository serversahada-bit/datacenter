// Daftar kolom yang bisa dipilih saat download Excel. Kunci sama dengan aplikasi PHP
// (penyesuaian_top → "Aktif / Nonaktif Kolom Table Transaksi" dan data_cover_area).
// File ini dipakai di server (isi sel) dan di browser (daftar centang).

export type ColumnOption = { key: string; label: string; group: string };

export const TRANSAKSI_COLUMNS: ColumnOption[] = [
  { key: "tanggal_proses", label: "Tanggal proses", group: "Transaksi" },
  { key: "timestamp", label: "Timestamp", group: "Transaksi" },
  { key: "kode_boking", label: "Kode booking", group: "Transaksi" },
  { key: "resi", label: "Resi", group: "Transaksi" },
  { key: "nama", label: "Nama", group: "Customer" },
  { key: "alamat", label: "Alamat lengkap", group: "Customer" },
  { key: "kota_kabupaten", label: "Kota / kabupaten", group: "Customer" },
  { key: "kecamatan", label: "Kecamatan", group: "Customer" },
  { key: "provinsi", label: "Provinsi", group: "Customer" },
  { key: "no_tlp", label: "No. telepon", group: "Customer" },
  { key: "harga_total", label: "Harga total (bersih)", group: "Nilai" },
  { key: "ongkir", label: "Ongkir", group: "Nilai" },
  { key: "fee", label: "Fee", group: "Nilai" },
  { key: "diskon", label: "Diskon", group: "Nilai" },
  { key: "promo", label: "Promo", group: "Nilai" },
  { key: "ekspedisi", label: "Ekspedisi", group: "Pengiriman" },
  { key: "cara_bayar", label: "Cara bayar", group: "Pengiriman" },
  { key: "status_pembayaran", label: "Status pembayaran", group: "Pengiriman" },
  { key: "status_paket", label: "Status paket", group: "Pengiriman" },
  { key: "tanggal_selesai", label: "Tanggal status terakhir", group: "Pengiriman" },
  { key: "adv", label: "ADV (kelompok)", group: "Tim" },
  { key: "cs", label: "CS (kelompok)", group: "Tim" },
  { key: "adv_mentah", label: "ADV mentah", group: "Tim" },
  { key: "cs_mentah", label: "CS mentah", group: "Tim" },
  { key: "ro_sheet", label: "RO sheet", group: "Tim" },
  { key: "keterangan", label: "Keterangan", group: "Lainnya" },
  { key: "hadiah", label: "Hadiah", group: "Lainnya" },
  ...([1, 2, 3, 4, 5] as const).flatMap((i) => [
    { key: `barang_${i}`, label: `Barang ${i}`, group: "Produk" },
    { key: `jumlah_${i}`, label: `Jumlah ${i}`, group: "Produk" },
    { key: `harga_${i}`, label: `Harga ${i}`, group: "Produk" },
  ]),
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
