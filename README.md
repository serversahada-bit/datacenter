# PT Sahada Laku Utama — aplikasi data (Next.js)

Versi Next.js dari aplikasi PHP `data.ptslu.id`. Memakai database MariaDB yang sama
(`u313218767_data2`) tanpa mengubah struktur tabelnya, jadi aplikasi PHP lama tetap bisa jalan
berdampingan.

## Menjalankan di komputer lokal

Syarat: XAMPP (MySQL/MariaDB) menyala dan database `u313218767_data2` sudah diimpor.

```bash
npm install          # sekali saja
npm run dev          # mode pengembangan → http://localhost:3000
```

Mode produksi (lebih cepat, seperti di server):

```bash
npm run build
npm start            # → http://localhost:3000
```

Login memakai akun yang sama dengan aplikasi PHP (tabel `admins`).

## Konfigurasi

Salin `.env.example` menjadi `.env.local`, lalu isi:

| Variabel | Isi |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, `DB_NAME` | Koneksi database |
| `SESSION_SECRET` | Kunci acak untuk enkripsi session. Buat dengan `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Lokasi `credentials.json` service account Google (file yang sama dengan aplikasi PHP), untuk impor Google Sheets. Di hosting bisa diganti `GOOGLE_SERVICE_ACCOUNT_JSON` berisi isi file-nya |

Spreadsheet yang mau diimpor harus dibagikan (Viewer) ke email service account tersebut —
email-nya tampil di halaman Update Data.

Opsional:

| Variabel | Isi |
|---|---|
| `DB_SERVER_PUBLIC_KEY` | Isi `/var/lib/mysql/public_key.pem` dari container MySQL 8+/9 (boleh satu baris). Wajib di server Coolify: tanpa ini, setelah database restart login gagal dengan `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED`. Kosongkan untuk MariaDB lokal |
| `DB_SQL_MODE` | sql_mode tiap koneksi. Bawaan `NO_ZERO_IN_DATE,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION` (tidak strict, sama dengan MariaDB XAMPP), karena MySQL 8+/9 yang strict menolak seluruh impor bila ada satu nilai tak muat di kolom lama (mis. huruf bergaya/emoji di kolom latin1 — jadi `?` seperti dulu). Isi `server` untuk memakai bawaan server |
| `SHEET_SYNC_SCHEDULER` | `on` / `off` — pemicu Tarik otomatis. Bawaan: nyala di mode produksi (`npm start`), mati di `npm run dev` |
| `SHEET_SYNC_URL` | Alamat server ini untuk dipanggil pemicu (bawaan `http://127.0.0.1:$PORT`). Isi hanya bila pemicu mencatat "server tidak bisa dihubungi" |

## Tarik otomatis Google Sheets

Menu **Google Sheets** dan **Sheets Tracking** punya kartu *Tarik otomatis*: satu spreadsheet + tab
yang dikunci, ditarik sendiri oleh server pada jam-jam (WIB) yang dipilih. Prosesnya sama persis
dengan tombol Simpan manual (upsert lewat Unique Code / Tracking ID, jadi data tidak dobel).

- **Hak**: hanya Super Admin (level 111, atau Operator berjabatan "Super Admin") yang bisa mengubah
  pengaturan dan menekan *Tarik sekarang*. User lain yang punya menu itu hanya melihat statusnya.
- **Cara kerja**: `src/instrumentation.ts` menyalakan pemeriksa tiap 5 menit yang memanggil
  `POST /api/sheet-sync` (dilindungi kunci turunan `SESSION_SECRET`). Setiap jam terjadwal hanya
  dijalankan sekali; bila server mati tepat di jam itu, tarikan dikejar selama masih di jam yang sama.
- **Tidak dobel**: penanda `sedang_jalan` di tabel mencegah dua tarikan bersamaan (mis. saat redeploy
  dua container sempat hidup). Penanda yang lebih dari 30 menit dianggap macet.
- **Riwayat upload** hanya bertambah bila isi sheet berubah sejak tarikan terakhir (operator
  "Otomatis"). *Tarik sekarang* selalu memproses penuh.
- **Gagal** (mis. sheet tidak dibagikan, tab tidak ada): pesan tampil di kartu, dan menu di sidebar
  diberi titik merah sampai tarikan berikutnya berhasil.
- Pengaturan & status disimpan di tabel baru `sheet_auto_sync` — **jalankan `sql/sheet_auto_sync.sql`
  sekali** di database sebelum dipakai. Tabel lama tidak diubah.
- Butuh server Node yang terus menyala (`next start`, seperti di Coolify); tidak cocok untuk serverless.

## Struktur

```
src/
  proxy.ts                 cek cepat: belum login → /login
  lib/
    db.ts                  koneksi MariaDB (query selalu memakai parameter `?`)
    sql.ts                 potongan SQL bersama: parser angka, omset bersih, transaksi aktif
    excel.ts               pembuat file .xlsx (exceljs)
    google-sheets.ts       baca Google Sheets lewat REST API (service account, hanya baca)
    import/                impor data: sheet transaksi, sheet tracking, Excel ekspedisi
    sheet-sync/            Tarik otomatis Google Sheets: jadwal, pemicu, kunci & status
    export-columns.ts      pilihan kolom download Excel (sama dengan aplikasi PHP)
    session.ts             session terenkripsi di cookie (jose)
    dal.ts                 cek login, menu per peran, izin halaman
    menu.ts                daftar menu & level akun
    queries/               query per modul (dashboard, transaksi, …)
  app/
    login/                 halaman & aksi login/logout
    (app)/                 halaman setelah login (sidebar + header)
      page.tsx             Dashboard
      transaksi/           List Transaksi, detail /transaksi/[kode], /transaksi/export (Excel)
      customer/            Data Customer, detail /customer/[hp], export Excel
      performa/            Report Performa (grafik harian per bulan)
      tracking/            Tracking Transaksi (per tanggal resi)
      file-upload/         List File Upload
      update-data/         impor Google Sheets (transaksi & tracking) dan upload Excel ekspedisi
      users/               Data User: akun, jabatan & menunya, kelompok CS/ADV, channel
      akun/                Akun Saya: ganti username & password sendiri (semua akun)
      cs/                  menu khusus CS (level 117): transaksi per bulan, follow up customer,
                           rekap aktivitas follow up, performa harian — masing-masing dengan Excel
      [...slug]/           menu yang belum dipindahkan → "Sedang dipindahkan"
  components/app/          komponen aplikasi (sidebar, grafik, kartu angka, …)
  components/ui/           komponen dasar shadcn/ui
```

## Hak akses

| Level | Peran | Menu |
|---|---|---|
| 11 | Super User | Semua menu yang aktif |
| 14, 111 | Operator | Sesuai jabatan (`fitur_akun` + `table_menu`), sama seperti aplikasi PHP |
| 117 | CS | Dashboard, Transaksi (per bulan), List Customer (follow up), Rekap Aktivitas, Performa Harian |

Level lain tidak bisa masuk. Setiap halaman memeriksa login dan izin menu di server.
Semua akun bisa mengganti username & password sendiri lewat menu akun (kiri bawah) → *Akun saya*.

## Status migrasi

| Tahap | Isi | Status |
|---|---|---|
| 0 | Proyek, login, kerangka, Dashboard, List Transaksi (contoh desain) | ✅ |
| 1 | Login penuh (password terenkripsi), pengaturan akses | ditunda sampai aplikasi PHP dimatikan — PHP masih membaca password apa adanya |
| 2 | Dashboard lengkap, Performa, Customer (cari, RO, klasifikasi, riwayat order, Excel) | ✅ |
| 3 | Transaksi lengkap (filter tim/channel/produk/pembayaran, perbandingan periode, detail, hapus, Excel), Tracking | ✅ |
| 4 | Impor Google Sheets (transaksi + customer), Sheets Tracking, upload Excel ekspedisi (Ninja, JNE, J&T, POS), File Upload | ✅ |
| 5 | Data User, jabatan & menu, kelompok CS/ADV, channel, Akun Saya, menu khusus CS (level 117) | ✅ |
| 6 | Uji kecocokan dengan aplikasi PHP (hasil di bawah) | ✅ |

## Perbedaan yang disengaja dengan aplikasi PHP

- **Transaksi yang dihapus** (`st_transaksi = 1`) tidak dihitung di semua halaman, termasuk Dashboard
  dan Performa. Di PHP hanya List Transaksi yang menyembunyikannya.
- **Angka berformat Indonesia** seperti ongkir `19.000,00` dibaca sebagai 19.000. PHP membacanya 19,
  sehingga omset di PHP sedikit lebih kecil untuk baris-baris tersebut.
- **Omset** = total harga + ongkir + fee − diskon (sama dengan Performa/Dashboard PHP), juga di Dashboard.
- **Customer**: daftar memuat semua customer (diurutkan dari order terakhir), bukan hanya yang order
  hari ini. "Order terakhir" & "Total belanja" dihitung dari data transaksi; jumlah order = transaksi
  dengan nomor HP yang sama.
- **Filter List Transaksi** — Kelompok CS, CS, Kelompok ADV, ADV, Channel, Produk, dan Status paket
  bisa dipilih lebih dari satu seperti di PHP (`?cs=A&cs=B`). Dalam satu filter digabung dengan *atau*,
  antar filter dengan *dan*. Bedanya: PHP mengunci filter lain begitu satu jenis dipilih (mis. memilih
  ADV/CS menonaktifkan produk, channel & status); di sini semua filter bisa dikombinasikan. Status
  paket memakai 4 kelompok (Selesai, Dalam proses, Retur / batal, Belum ada tracking), bukan daftar
  status mentah per ekspedisi.
- **Excel** berupa file `.xlsx` asli (PHP mengirim tabel HTML berakhiran `.xls`).
- **Impor Google Sheets** ada langkah *Cek data* (pratinjau jumlah baru/diperbarui) sebelum disimpan,
  dan semua perubahan disimpan dalam satu transaksi database (gagal → tidak ada yang tersimpan).
  Aturan baca kolom, ro_count & klasifikasi customer sama dengan PHP, dengan perbaikan berikut:
  - Baris tanpa *Unique Code* dilewati. Di PHP baris seperti ini meng-update semua transaksi yang
    kode booking-nya kosong.
  - Kolom yang tidak ada di judul sheet tidak menimpa data lama (PHP mengosongkannya).
  - `contack` transaksi disimpan dalam format `62…` walau di sheet ditulis `0812…`/`812…`, supaya
    cocok dengan data customer.
  - Tanggal dibaca lebih teliti (dd/mm/yyyy, yyyy-mm-dd, "14 September 2025", nomor seri) dan
    tanggal yang tidak terbaca disimpan kosong, bukan `1970-01-01`/`0000-00-00`.
    Pada Sheets Tracking, *Order Creation Date* yang tidak terbaca tidak menimpa tanggal lama.
- **Data User**
  - Password tidak pernah dikirim ke browser (PHP menampilkan panjangnya dan mengirim password semua
    akun ke halaman edit). Password baru/diganti minimal 6 karakter.
  - Mengubah akun tidak lagi mengubah level-nya ke 14 (di PHP akun developer 111 turun level bila diedit).
    Akun level 111 hanya bisa diubah/dinonaktifkan oleh level 111; akun sendiri tidak bisa dinonaktifkan.
  - Akun yang bukan Super Admin hanya bisa mengganti username/password-nya sendiri, dengan
    memasukkan password saat ini.
  - Mengganti nama jabatan ikut memindahkan akun yang memakainya (di PHP akun-akun itu kehilangan menu).
  - Kelompok CS/ADV bisa diatur untuk nama yang sudah ada — termasuk nama baru hasil impor sheet yang
    belum punya kelompok. Channel bisa dihapus.
- **Session** membaca ulang status & jabatan akun dari database di setiap halaman: akun yang
  dinonaktifkan langsung keluar, perubahan jabatan langsung berlaku.
- **Tracking**: *omset* = omset bersih (harga + ongkir + fee − diskon), sama dengan halaman lain; PHP
  memakai total harga saja. Status yang dihitung *selesai* juga mencakup "Selesai" dan "Finish" —
  PHP hanya menghitung "Completed", "Sampai Tujuan" dan "DELIVERED", sehingga omset completed di PHP
  jauh lebih kecil (mis. September 2026: PHP Rp 81 jt, seharusnya Rp 461 jt).
- **Klasifikasi otomatis** customer memakai repeat order (`ro_count`) seperti PHP: 1–4 Silver,
  5–10 Gold, >10 Platinum. Customer dengan RO kosong tidak diklasifikasi (atur manual). PHP memproses
  100 customer per klik; di sini semuanya sekaligus.
- **Upload Excel ekspedisi** hanya menerima `.xlsx` (sama dengan PHP). File yang salah ekspedisi
  ditolak dengan pesan jelas dan tidak dicatat di File Upload.
- **Menu CS (level 117)**
  - *List Customer*: jadwal follow up tetap 100 customer per hari dengan aturan PHP (follow up terakhir
    ≥ 14 hari lalu, transaksi terakhir paling lama dulu). Perbedaannya: customer yang belum pernah
    di-follow up memakai tanggal registrasinya (di PHP mereka tidak pernah masuk jadwal), dan customer
    dengan no. HP yang tidak bisa dihubungi (tersamar `******24`, `#N/A`, terlalu pendek) tidak dimasukkan.
  - Hasil follow up dicatat satu kali per customer per hari; menyimpan lagi di hari yang sama mengganti
    hasilnya (PHP berniat mencegah dobel tapi pengecekannya tidak pernah berhasil). Bisa diberi catatan,
    dan riwayat follow up customer tampil di form. Nama CS yang dicatat tetap CRM customer, sama dengan PHP.
  - *Rekap Aktivitas* menampilkan setiap follow up yang benar-benar dicatat (tabel `rekap_fu`) pada
    rentang tanggal. PHP menampilkan customer menurut `tgl_foll_terakhir`, yang juga terisi oleh perbaikan
    data, sehingga banyak baris berstatus "Belum di FU".
  - *Performa Harian* menampilkan jadwal hari ini (positif/negatif/belum), follow up per CS, dan grafik
    14 hari. Dashboard akun CS menampilkan ringkasan follow up hari ini (grafik penjualan dashboard CS
    di PHP selalu kosong karena memakai bulan yang tidak dikirim).
  - *Transaksi*: transaksi per bulan menurut timestamp seperti PHP, tanpa transaksi yang dihapus,
    dengan pencarian dan halaman. Kolom Fee terisi (di PHP selalu kosong).
- **Akun Saya** bisa dibuka semua akun dari menu akun (PHP: "Reset Password"), termasuk CS.

## Hasil uji kecocokan dengan PHP (Tahap 6, 5 Desember 2026)

Fungsi model PHP asli dijalankan lewat command line terhadap database yang sama
(`u313218767_data2`, koneksi *read-only*), lalu hasilnya dibandingkan dengan query Next.js.

| Bagian | Yang dibandingkan | Hasil |
|---|---|---|
| Dashboard & Performa | Transaksi, barang 1/2/3, customer baru, omset — total & per hari; Nov 2026, Mei 2026, Apr 2026, Sep 2025 | Sama persis. Selisih di Mei/Apr 2026 = transaksi yang dihapus (6 dan 24 transaksi) dan angka berkoma; setelah disesuaikan sama (sisa Rp 1 dari pembulatan per hari di PHP) |
| List Transaksi | Daftar kode booking per rentang tanggal, juga dengan filter CS | Sama persis baris per baris (4.118, 7.836, 4.146 baris) |
| Customer | Riwayat order 300 no. HP acak | Sama semua |
| Tracking | Jumlah resi per tanggal; omset; omset completed | Jumlah resi sama. Omset sama bila dihitung dengan cara PHP. Omset completed berbeda karena status "Selesai"/"Finish" (lihat di atas) |
| File Upload | Jumlah & urutan file | Sama (2.280 file) |
| Menu CS — Transaksi | Transaksi per bulan | Sama (Sep 2025: 13.245). Apr 2026: selisih 23 = transaksi yang dihapus |

Tidak dibandingkan karena memang dibuat berbeda (lihat daftar di atas): urutan/isi daftar Customer,
jadwal follow up CS, rekap aktivitas CS, dan proses impor (sudah diuji terpisah di Tahap 4).
