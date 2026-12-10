# Florion Petcare — Sistem Informasi Klinik Hewan

Sistem informasi terintegrasi untuk pendaftaran pasien, rekam medis, rawat inap, farmasi, transaksi, dan laporan pada klinik hewan **Florion Petcare**, dibangun dengan **Expo (React Native)** di sisi mobile & web, **Laravel** sebagai Core Service, serta **3 Mikroservis Klinis (FastAPI)** yang dihubungkan melalui **Nginx API Gateway**.

---

## Deskripsi Proyek

Florion Petcare adalah klinik hewan yang berlokasi di Sawahlunto, Sumatera Barat. Proyek ini mendigitalisasi operasional klinik yang sebelumnya dilakukan secara manual menggunakan buku, Microsoft Excel, dan WhatsApp menjadi sistem informasi terintegrasi yang mampu:

- Mendaftarkan pemilik dan pasien hewan dengan validasi data terpusat.
- Mencatat riwayat medis, diagnostik (SOAP), pengobatan, dan tindakan medis.
- Mengelola kapasitas kandang, pendaftaran rawat inap, dan pemantauan harian (*daily monitoring*).
- Mengirimkan tagihan resep obat, tindakan medis, dan rawat inap secara otomatis ke antrean kasir Admin (*auto-queue billing*).
- Mencatat transaksi pembayaran serta pelunasan.
- Menyediakan laporan kunjungan, log aktivitas login, dan laporan keuangan lengkap dengan fitur ekspor **PDF** dan **Excel (`.xlsx`)**.
- Menampilkan dashboard ringkasan sesuai peran pengguna.

---

## Klien

| Item | Keterangan |
|---|---|
| Nama Klien | Florion Petcare |
| Bidang | Perawatan dan Kesehatan Hewan |
| Lokasi | Sawahlunto, Sumatera Barat |
| Penanggung Jawab | drh. Resti Aulia Putri |
| Kontak | 085363660544 / restiauliap949@gmail.com |

---

## Tim dan Peran
Anggota Kelompok 2 Luminary (Kelas MI 3A)

1. Farhan Nul Aziz (Developer)
2. Farhan Defra Jaya Kusuma (Scrum Master)
3. Nabila Muyassari Yumni (Developer)
4. Annisa Marsya (Product Owner)
5. Atiya Puti Betriyona (Developer)

---

## Alur Kerja Sistem (End-to-End Flow)

1. **Registrasi & Data Pasien:** Paramedik/Admin mendaftarkan data Pemilik Hewan dan Pasien Hewan (atau Pemilik mendaftarkan hewannya secara mandiri).
2. **Pemeriksaan Klinis (SOAP):** Dokter memeriksa pasien dan menginput catatan SOAP ke `emr-service`.
3. **Peresepan / Tindakan / Rawat Inap:**
   - **Farmasi & Tindakan:** Dokter memilih obat (stok otomatis berkurang) dan tindakan medis (dengan *informed consent*). Rincian biaya otomatis dikirim ke antrean kasir Admin.
   - **Rawat Inap:** Paramedik/Dokter mendaftarkan pasien ke kandang yang tersedia, mencatat *daily monitoring* harian, dan melakukan *discharge* saat pasien pulang. Sistem otomatis menghitung durasi hari menginap dan mengirim tagihan ke kasir Admin.
4. **Pembayaran & Kasir:** Admin memverifikasi tagihan yang masuk pada menu Transaksi dan melakukan pelunasan.
5. **Pelaporan & Audit:** Admin dan Manajer memantau laporan kunjungan medis, riwayat login pengguna, serta laporan pemasukan klinik yang dapat diekspor ke format **PDF** dan **Excel (`.xlsx`)**.

---

## Matriks Hak Akses (Role-Based Access Control)

| Fitur / Modul | Admin | Manajer | Dokter | Paramedik | Pemilik |
|---|:---:|:---:|:---:|:---:|:---:|
| Kelola Data Pemilik Hewan | ✅ | ✅ | Lihat | ✅ | ❌ |
| Kelola Data Pasien Hewan | ✅ | ✅ | ✅ | ✅ | Milik Sendiri |
| Rekam Medis (SOAP) & Timeline | Lihat | Lihat | ✅ | Lihat | ❌ |
| Input Resep & Tindakan Medis | Lihat | ❌ | ✅ | Lihat | ❌ |
| Kelola Kapasitas Kandang (`+ Kandang`) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Pendaftaran & Monitoring Rawat Inap | ✅ | ✅ | ✅ | ✅ | ❌ |
| Transaksi & Pelunasan Kasir | ✅ | ❌ | ❌ | ❌ | ❌ |
| Laporan Kunjungan, Login & Keuangan | ✅ | ✅ | ❌ | ❌ | ❌ |

---

## Fitur Utama

- **Autentikasi & Manajemen Hak Akses (RBAC):** Multi-role untuk `admin`, `manajer`, `dokter`, `paramedik`, dan `pemilik`.
- **Manajemen Pemilik & Pasien Hewan:** Pendaftaran, pencarian, pembaruan data, serta validasi input terstruktur.
- **Rekam Medis (SOAP) & Timeline Pasien:** Input pemeriksaan subjektif, objektif, asesmen, dan rencana perawatan oleh dokter, serta riwayat medis yang dapat dipantau oleh Admin/Manajer dan staf klinis.
- **Farmasi & Tindakan Medis:** Input resep obat (input jumlah manual & stepper, pengurangan/pengembalian stok otomatis), pilihan tindakan medis dengan *informed consent*, dan pengiriman tagihan otomatis ke kasir.
- **Rawat Inap & Manajemen Kandang:**
  - Tombol khusus **`+ Kandang`** bagi **Admin** & **Manajer** untuk menambah kapasitas kandang baru (`Standard`, `VIP`, `ICU`, `Isolasi`) dan tarif harian langsung ke database permanen.
  - Pendaftaran pasien ke kandang tersedia, pencatatan *daily monitoring* (nafsu makan, PIP, PUP, muntah, diare, catatan klinis), serta proses *discharge* otomatis yang menghitung lama rawat inap dan mengirim tagihan ke kasir Admin.
- **Transaksi & Kasir Admin:** Antrean tagihan otomatis dari Farmasi dan Rawat Inap, detail rincian biaya, serta pelunasan transaksi.
- **Laporan & Ekspor Dokumen:** Rekap kunjungan medis, riwayat login pengguna, dan laporan pemasukan klinik yang dapat diekspor langsung ke **PDF** maupun **Excel (`.xlsx`)** di platform Web dan Android/iOS.

---

## Arsitektur Mikroservis & API Gateway

Seluruh layanan diakses melalui satu pintu **Nginx API Gateway** (`http://<IP-LAPTOP>:8080/api/...`):

| Layanan | Tech Stack | Prefix API Gateway | Cakupan Fitur / User Story |
|---|---|---|---|
| **Core Service** | Laravel 11 (PHP 8.2+) | `/api/login`, `/api/owners`, `/api/patients`, `/api/services`, `/api/transactions`, `/api/reports`, `/api/internal/billing/auto-queue` | Autentikasi JWT, Manajemen Role, Pemilik, Pasien, Layanan, Kasir Auto-Queue, Laporan |
| **EMR Service** | FastAPI (Python 3.11) | `/api/emr/*` | **US-2001** (Timeline Medis) & **US-2002** (Diagnostik SOAP) |
| **Pharmacy & Treatment** | FastAPI (Python 3.11) | `/api/pharmacy/*` | **US-2003** (Master Obat, Tindakan Medis, Resep, Auto-Stok, Webhook Tagihan Kasir) |
| **Inpatient Service** | FastAPI (Python 3.11) | `/api/inpatient/*` | **US-2004** (Manajemen Kandang, Rawat Inap, Daily Monitoring, Auto-Discharge Billing) |

---

## Ringkasan Endpoint API Utama

| Method | Endpoint (via Gateway `:8080`) | Layanan | Keterangan |
|---|---|---|---|
| `POST` | `/api/login` | Laravel Core | Login dan mendapatkan JWT Token |
| `GET / POST` | `/api/patients` | Laravel Core | Daftar & tambah pasien hewan |
| `GET` | `/api/patients/{id}/medical-records` | Laravel → EMR | Riwayat medis pasien (SOAP) |
| `GET / POST` | `/api/emr/medical-records` | EMR Service | Input & lihat pemeriksaan SOAP |
| `GET` | `/api/pharmacy/master/medicines` | Pharmacy Service | Daftar master obat & stok |
| `POST` | `/api/pharmacy/prescriptions` | Pharmacy Service | Simpan resep, potong stok, kirim tagihan ke kasir |
| `GET / POST` | `/api/inpatient/cages` | Inpatient Service | Daftar & tambah kapasitas kandang |
| `GET / POST` | `/api/inpatient/hospitalizations` | Inpatient Service | Daftar & registrasi pasien rawat inap |
| `POST` | `/api/inpatient/hospitalizations/{id}/monitorings` | Inpatient Service | Simpan catatan daily monitoring |
| `PATCH` | `/api/inpatient/hospitalizations/{id}/discharge` | Inpatient Service | Pulangkan pasien, hitung biaya, kirim ke kasir |
| `POST` | `/api/internal/billing/auto-queue` | Laravel Core | Webhook penerima tagihan otomatis dari microservice |
| `PATCH` | `/api/transactions/{id}/pay` | Laravel Core | Pelunasan transaksi oleh Admin |
| `GET` | `/api/reports/visits` & `/api/reports/financial` | Laravel Core | Laporan kunjungan, log login, & keuangan |

---

## Tech Stack

| Bagian | Teknologi |
|---|---|
| Frontend (Mobile & Web) | Expo / React Native, Expo Router, Axios, `xlsx`, `expo-print`, `expo-file-system` |
| Backend Core | Laravel 11 (PHP 8.2+) |
| Microservices | Python 3.11, FastAPI, SQLAlchemy, HTTPX, PyJWT |
| API Gateway | Nginx (Reverse Proxy) |
| Database | MySQL 8.0 (Laragon / Docker Container) |
| ORM | Eloquent ORM (Laravel) & SQLAlchemy (FastAPI) |
| Autentikasi | JWT (`tymon/jwt-auth` shared secret lintas service) |
| Testing | PHPUnit (backend), Swagger UI / Postman (API), Jest (mobile) |
| Containerization | Docker, Docker Compose |
| Manajemen Proyek | GitHub (Issues, Projects, Pull Requests) & Trello |
| Version Control | Git + GitHub |

---

## Konfigurasi Environment (`.env`)

### 1. Backend Laravel (`backend/.env`)
Salin `.env.example` menjadi `.env` dan pastikan variabel berikut terisi:

    APP_URL=http://localhost:8000
    DB_CONNECTION=mysql
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_DATABASE=florion_petcare
    DB_USERNAME=root
    DB_PASSWORD=

    JWT_SECRET=4nZx1Zh865fa9uSRePV0OtW23jvdxbnUHDNiR68Hoy48BEOvGztYnoRZUYUzrMwG
    EMR_SERVICE_URL=http://localhost:8080/api/emr

### 2. Docker Microservices (`docker-compose.yml`)
- `JWT_SECRET` pada `emr-service`, `pharmacy-treatment-service`, dan `inpatient-service` harus **sama persis** dengan `JWT_SECRET` di `backend/.env`.
- `LARAVEL_API_URL` diarahkan ke `http://host.docker.internal:8000/api` agar microservice dapat mengirimkan tagihan otomatis ke kasir Laravel.

---

## Panduan Menjalankan Project (Local Development)

### 1. Jalankan Core Service (Laravel)
Pastikan server Laravel dijalankan pada `0.0.0.0` agar dapat menerima koneksi dari kontainer Docker Gateway (`host.docker.internal`) maupun perangkat HP Expo Go:

    cd backend
    composer install
    cp .env.example .env
    php artisan key:generate
    php artisan jwt:secret
    php artisan migrate --seed
    php artisan serve --host=0.0.0.0 --port=8000

### 2. Jalankan 3 Mikroservis + MySQL + Nginx Gateway
Pastikan **Docker Desktop** sudah berjalan, lalu jalankan dari root folder:

    docker compose up --build -d

### 3. Konfigurasi & Jalankan Mobile / Web (Expo)
1. Cek IPv4 Wi-Fi laptop (`ipconfig` di Windows atau `ifconfig` di Mac/Linux).
2. Sesuaikan `BASE_URL` di `mobile/config/api.ts` dengan IPv4 Wi-Fi aktif laptop Anda:

       const BASE_URL =
         Platform.OS === "web"
           ? "http://localhost:8080/api"
           : "http://192.168.1.12:8080/api"; // Ganti sesuai IPv4 Wi-Fi laptop

3. Jalankan Expo dengan membersihkan cache Metro:

       cd mobile
       npm install
       npx expo start -c

   - Tekan **`w`** untuk membuka versi **Web** (`http://localhost:8081`).
   - Scan **QR Code** menggunakan **Expo Go** di HP Android/iOS (pastikan HP dan laptop terhubung di jaringan Wi-Fi yang sama).

### 4. Dokumentasi API Contract (Swagger UI)
- **EMR & SOAP Service:** `http://localhost:8080/api/emr/docs`
- **Pharmacy & Treatment Service:** `http://localhost:8080/api/pharmacy/docs`
- **Inpatient & Monitoring Service:** `http://localhost:8080/api/inpatient/docs`

---

## Akun Uji Coba (Seeder Default)

| Role | Email | Password |
|---|---|---|
| **Admin** | `admin@florion.com` | `password` |
| **Manajer** | `manajer@florion.com` | `password` |
| **Dokter** | `dokter@florion.com` | `password` |
| **Paramedik** | `paramedik@florion.com` | `password` |
| **Pemilik Hewan** | `pemilik@florion.com` | `password` |

*(Sesuaikan kredensial di atas apabila `DatabaseSeeder.php` menggunakan alamat email khusus).*

---

## Troubleshooting Koneksi Expo Go (HP Fisik)

Jika muncul **Kesalahan Jaringan (Network Error)** saat mengakses aplikasi dari Expo Go di HP:

1. **Samakan IP Wi-Fi:** Pastikan alamat IP di `mobile/config/api.ts` sama dengan `IPv4 Address` pada hasil perintah `ipconfig` di laptop.
2. **Buka Port `8080` & `8000` di Windows Firewall** (jalankan **PowerShell sebagai Administrator**):

       New-NetFirewallRule -DisplayName "Florion Gateway 8080" -Direction Inbound -LocalPort 8080 -Protocol TCP -Action Allow
       New-NetFirewallRule -DisplayName "Florion Laravel 8000" -Direction Inbound -LocalPort 8000 -Protocol TCP -Action Allow

3. **Verifikasi dari Browser HP:**
   - Buka `http://<IP-LAPTOP>:8080/api/inpatient/health` → menampilkan `{"status":"ok","service":"inpatient-service"}`.
   - Buka `http://<IP-LAPTOP>:8080/api/me` → menampilkan JSON `{"message":"Unauthenticated."}`.

> **Catatan Hak Akses:** Endpoint pada `emr-service` mewajibkan header `Authorization: Bearer <JWT_TOKEN>` dengan role staf klinik (`admin`, `manajer`, `dokter`, `paramedik`, `staff`). Akun dengan role pemilik hewan akan ditolak (`403 Forbidden`).

---

## Struktur Direktori

    MI3A-K02-FlorionPetcare/
    ├── docker-compose.yml              # Orkestrasi MySQL, 3 Mikroservis, & Nginx Gateway
    ├── gateway/nginx.conf              # Reverse proxy routing (/api/*)
    ├── backend/                        # Laravel Core Service
    ├── services/
    │   ├── emr-service/                # Mikroservis Rekam Medis & SOAP
    │   ├── pharmacy-treatment-service/ # Mikroservis Obat, Tindakan, & Resep
    │   └── inpatient-service/          # Mikroservis Kandang, Rawat Inap, & Daily Monitoring
    ├── mobile/                         # Aplikasi Mobile & Web React Native (Expo)
    └── Daily Scrum/                    # Dokumentasi Scrum (Sprint Planning, Daily Log, Laporan)
