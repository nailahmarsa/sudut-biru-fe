# Sudut Biru POS — Frontend

Sudut Biru POS merupakan aplikasi Point of Sale berbasis web untuk membantu operasional kafe. Aplikasi menyediakan ruang kerja admin untuk pengelolaan usaha dan ruang kerja kasir untuk pencatatan transaksi.

Repository ini berisi frontend. Pemrosesan data, autentikasi, dan penyimpanan database dilakukan melalui backend PHP.

## Repository

- Frontend: https://github.com/nailahmarsa/sudut-biru-fe
- Backend: https://github.com/falishazahianda/pos-sudut-biru-be
- Kontrak API: https://github.com/falishazahianda/pos-sudut-biru-be/blob/main/API_CONTRACT.md

## Tujuan Aplikasi

- Mempermudah pencatatan transaksi kasir.
- Memusatkan pengelolaan menu dan akun kasir.
- Membantu admin memantau penjualan dan persediaan.
- Menyediakan laporan berdasarkan data transaksi yang tersimpan.

## Pengguna

| Peran | Hak akses utama |
| --- | --- |
| Admin | Dashboard, master menu, persediaan, laporan, dan pengelolaan akun kasir. |
| Kasir | Shift, pemilihan menu, transaksi, pembayaran, struk, dan riwayat. |

Aplikasi tidak menyediakan registrasi publik. Akun kasir dibuat admin melalui Kelola staf. Akun admin awal disiapkan melalui proses setup backend/database.

## Fitur

### Autentikasi

- Login berdasarkan username, password, dan peran.
- Pemeriksaan sesi pengguna melalui backend.
- Pengalihan halaman sesuai peran.
- Loading screen dengan animasi CSS.
- Penggantian password awal ketika diwajibkan backend.
- Lupa dan reset password melalui tautan pemulihan.
- Logout.

### Admin

- Dashboard: omzet, jumlah pesanan, menu terlaris, tren penjualan, dan ringkasan per kasir.
- Master menu: pencarian, filter kategori, tambah, edit, upload foto, dan penonaktifan menu.
- Stok & pemakaian: daftar persediaan, status stok, dan riwayat pemakaian.
- Laporan: rekap bulanan dan unduh PDF.
- Kelola staf: tambah/edit kasir, perubahan status akun, dan reset sandi sementara.
- Profil saya: menampilkan identitas akun admin yang sedang login.

Penonaktifan menu menggunakan soft delete. Menu tidak lagi ditawarkan kepada kasir, tetapi data historisnya tetap dipertahankan.

### Kasir

- Membuka dan menutup shift.
- Menampilkan katalog menu dari backend.
- Mengelola keranjang dan pilihan menu.
- Memvalidasi keranjang melalui API.
- Membuat transaksi dan mengonfirmasi pembayaran.
- Menampilkan dan mencetak struk transaksi lunas.
- Melihat riwayat shift/transaksi.
- Menampilkan profil akun yang sedang login.

## Teknologi

| Teknologi | Penggunaan |
| --- | --- |
| HTML5 | Struktur halaman dan form. |
| CSS | Tampilan, layout, dan responsivitas. |
| Bootstrap 5 | Komponen dasar antarmuka. |
| JavaScript | Interaksi DOM, validasi, dan pengambilan data. |
| Fetch API | Komunikasi dengan backend. |
| Chart.js | Grafik penjualan pada dashboard. |
| Font Awesome / Bootstrap Icons | Ikon antarmuka. |
| PHP dan MySQL/MariaDB | Pemrosesan serta penyimpanan data pada repository backend. |

Sebagian pustaka, ikon, dan font dimuat melalui CDN sehingga membutuhkan koneksi internet.

## Struktur Folder

```text
sudut-biru/
├── admin/
│   ├── dashboard-admin.html
│   ├── master-menu.html
│   ├── stok-restock.html
│   ├── laporan.html
│   ├── kelola-staf.html
│   └── profil.html
├── kasir/
│   ├── kasir.html
│   ├── riwayat-shift.html
│   └── profil.html
├── assets/
│   └── img/
├── css/
├── js/
│   ├── admin/
│   ├── kasir/
│   ├── config.js
│   ├── api.js
│   ├── auth.js
│   └── login.js
├── login.html
├── loading.html
├── lupa-sandi.html
├── reset-sandi.html
├── ganti-sandi-awal.html
└── README.md
```

## Menjalankan Aplikasi

### 1. Persiapan

Siapkan:

- Git.
- XAMPP atau server lokal yang mendukung PHP dan MySQL/MariaDB.
- Composer untuk memasang dependensi backend.
- Browser modern.

Aktifkan Apache dan MySQL pada XAMPP.

### 2. Clone Repository

Buka terminal di folder `htdocs` instalasi XAMPP. Sesuaikan lokasi dengan komputer masing-masing.

```powershell
cd "C:\xampp new\htdocs"
git clone https://github.com/nailahmarsa/sudut-biru-fe.git sudut-biru
git clone https://github.com/falishazahianda/pos-sudut-biru-be.git pos-sudut-biru-be
```

### 3. Siapkan Backend

Masuk ke folder backend:

```powershell
cd pos-sudut-biru-be
composer install
```

Untuk instalasi baru, salin `.env.example` menjadi `.env`, kemudian sesuaikan konfigurasi database dan URL.

Contoh bagian konfigurasi lokal:

```dotenv
APP_ENV=local
APP_URL=http://localhost/pos-sudut-biru-be
FRONTEND_URL=http://localhost/sudut-biru

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=sudut_biru_pos
DB_USER=root
DB_PASS=

RESET_PASSWORD_URL=http://localhost/sudut-biru/reset-sandi.html
```

Gunakan port dan kredensial MySQL sesuai instalasi lokal. Lengkapi konfigurasi lainnya berdasarkan `.env.example` backend.

Fitur email pemulihan membutuhkan konfigurasi SMTP yang valid. Jangan menyimpan `.env` atau kredensial pribadi di repository.

### 4. Siapkan Database

Untuk database baru, gunakan file `database/schema.sql` dan `database/seed.sql` dari repository backend sesuai petunjuk tim backend.

Jika database sudah berisi data, buat backup dan gunakan migrasi yang sesuai. Jangan mengimpor ulang schema/seed tanpa memeriksa dampaknya terhadap data.

`git pull` memperbarui file kode, bukan isi database.

### 5. Atur Alamat API Frontend

Periksa `js/config.js`:

```javascript
const API_BASE_URL = "http://localhost/pos-sudut-biru-be/api";
```

Sesuaikan alamat tersebut jika lokasi backend berbeda.

### 6. Buka Aplikasi

Akses melalui browser:

```text
http://localhost/sudut-biru/login.html
```

Gunakan akun yang tersedia pada database lokal.

Frontend tidak memerlukan proses build npm. Jalankan melalui server lokal, bukan dengan membuka file HTML menggunakan `file://`.

## Alur Integrasi

1. Pengguna mengirim data login melalui frontend.
2. Backend memeriksa akun dan membuat sesi.
3. Frontend membuka halaman sesuai peran pengguna.
4. Tindakan pengguna dikirim ke API.
5. Backend memvalidasi akses dan data sebelum memproses database.
6. Respons API digunakan untuk memperbarui tampilan.

Halaman admin menggunakan polling sekitar lima detik ketika halaman aktif. Waktu pembaruan bergantung pada jaringan, durasi permintaan, dan interaksi pengguna.

Agar transaksi kasir terlihat pada admin, keduanya harus menggunakan backend/database yang sama. `localhost` pada dua komputer berbeda tidak menunjuk server yang sama.

## Panduan Pengujian Manual

| Bagian | Skenario yang diperiksa |
| --- | --- |
| Login | Akun valid masuk; akun atau peran tidak sesuai ditolak. |
| Hak akses | Pengguna hanya dapat menggunakan fitur sesuai perannya. |
| Master menu | Tambah, cari, filter, edit, nonaktifkan, dan aktifkan kembali. |
| Foto menu | Foto tetap tersedia setelah halaman dimuat ulang. |
| Kasir | Buka shift, pilih menu tersedia, buat transaksi, dan selesaikan pembayaran. |
| Integrasi | Transaksi lunas tercermin pada laporan dan persediaan terkait. |
| Laporan | Pilih bulan, unduh PDF, dan periksa isinya. |
| Kelola staf | Tambah/edit akun, ubah status, dan reset sandi sementara. |
| Profil | Identitas sesuai dengan akun yang sedang login. |
| Pemulihan sandi | Email diterima dan tautan reset dapat digunakan. |
| Responsif | Halaman dapat digunakan pada desktop dan layar kecil. |

Tabel ini merupakan panduan pengujian, bukan pernyataan bahwa seluruh skenario telah lulus pada setiap lingkungan.

## Batasan Implementasi

- QRIS merupakan simulasi dan belum terhubung dengan payment gateway.
- Halaman stok berfokus pada pemantauan persediaan dan riwayat pemakaian.
- Menu aktif belum tentu tersedia untuk dijual; ketersediaannya juga bergantung pada stok dan resep backend.
- Keberhasilan pengiriman email bergantung pada konfigurasi SMTP.
- Identitas pada halaman profil ditampilkan sebagai data baca saja.

## Pemecahan Masalah

| Masalah | Hal yang diperiksa |
| --- | --- |
| API 404 | Lokasi folder backend dan `API_BASE_URL`. |
| Koneksi database ditolak | Status MySQL, host, port, dan kredensial `.env`. |
| Login gagal | Username, password, peran, serta status aktif akun pada database. |
| Menu tidak bisa dipilih | Status shift, ketersediaan stok/resep, dan pesan API. |
| Tampilan belum berubah | Simpan file, lalu lakukan hard refresh dengan `Ctrl + F5`. |
| Email belum diterima | Konfigurasi SMTP, folder spam, dan log backend. |
| Unduh PDF gagal | Dependensi Composer dan respons endpoint ekspor. |

## Pembagian Tanggung Jawab

- Frontend admin: autentikasi, tampilan admin, interaksi halaman, dan integrasi API.
- Frontend kasir: tampilan kasir, shift, transaksi, riwayat, dan integrasi API.
- Backend: endpoint API, autentikasi server, database, dan aturan bisnis.

Nama/NIM serta rincian kontribusi masing-masing anggota dicantumkan pada laporan kelompok berdasarkan pekerjaan aktual.

## Referensi dan Atribusi

- Desain: https://www.figma.com/design/XU8aTH6O6fEzbGLN5UfZYv/POS-Kasir
- Bootstrap: https://getbootstrap.com/
- Chart.js: https://www.chartjs.org/
- Font Awesome: https://fontawesome.com/
- Bootstrap Icons: https://icons.getbootstrap.com/

Pengembangan menggunakan bantuan ChatGPT untuk konsultasi, penyusunan/perbaikan sebagian kode, dan dokumentasi. Tim bertanggung jawab memahami, menyesuaikan, serta menguji implementasi sesuai ketentuan praktikum.

Lisensi pustaka pihak ketiga mengikuti ketentuan masing-masing. Pastikan penggunaan foto dan logo sesuai izin sumbernya.