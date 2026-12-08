-- Pengaturan & status "Tarik otomatis" Google Sheets (menu Google Sheets & Sheets Tracking).
-- Jalankan SEKALI di database aplikasi (database sesuai DB_NAME). Tabel lain tidak diubah.
-- Satu baris per jenis: 'transaksi' dan 'tracking' (baris dibuat otomatis saat pengaturan disimpan).

CREATE TABLE IF NOT EXISTS sheet_auto_sync (
  jenis           VARCHAR(20)  NOT NULL,
  link            VARCHAR(500) NOT NULL DEFAULT '',
  spreadsheet_id  VARCHAR(100) NOT NULL DEFAULT '',
  judul           VARCHAR(255) NOT NULL DEFAULT '' COMMENT 'Nama spreadsheet',
  tab             VARCHAR(100) NOT NULL DEFAULT '',
  jam             VARCHAR(100) NOT NULL DEFAULT '' COMMENT 'Jam tarik (WIB), mis. 8,12,16,20',
  aktif           TINYINT(1)   NOT NULL DEFAULT 0,
  terakhir_jalan  DATETIME     NULL COMMENT 'WIB',
  status_terakhir VARCHAR(10)  NULL COMMENT 'berhasil / gagal',
  pesan_terakhir  TEXT         NULL,
  pemicu_terakhir VARCHAR(100) NULL COMMENT 'Otomatis, atau nama user (Tarik sekarang)',
  slot_terakhir   VARCHAR(13)  NULL COMMENT 'Jadwal terakhir yang sudah dijalankan, YYYY-MM-DD HH',
  hash_terakhir   CHAR(64)     NULL COMMENT 'Sidik isi sheet terakhir; sama = tidak ada perubahan',
  sedang_jalan    DATETIME     NULL COMMENT 'Penanda sedang menarik (WIB); mencegah tarikan dobel',
  diubah_oleh     VARCHAR(100) NULL,
  diubah_pada     DATETIME     NULL,
  PRIMARY KEY (jenis)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
