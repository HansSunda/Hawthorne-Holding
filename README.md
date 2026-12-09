# Hawthorne & Co. Holdings — Multi-Sector Digital Twin & Analytics Warehouse

**Hawthorne & Co. Holdings** adalah platform **Simulator Bisnis Multi-Sektor, Digital Twin Operasional, & Data Warehouse Analitik (BI)** berbasis **Next.js 16 + Neon PostgreSQL 18 + Vercel** yang menyatukan **1 Holding Company + 10 Anak Perusahaan di 6 Sektor Industri** (*Coffee, Restaurant, Clothing, Logistics, Banking,* dan *Real Estate*) dalam satu ekosistem ekonomi kausal yang saling terhubung.

> **Aplikasi Pendamping (Standalone):** Mencari etalase & simulasi bisnis tunggal khusus kedai kopi yang dipelihara terpisah? Lihat [**Alder & Roast Coffee Co.**](https://alder-roast-coffee-sim.vercel.app) (**Analytics Reference:** [`/analytics`](https://alder-roast-coffee-sim.vercel.app/analytics)).

---

## Daftar Isi

1. [Product Overview — Apa Produknya](#1-product-overview--apa-produknya)
2. [User Manual — Cara Menggunakan Platform](#2-user-manual--cara-menggunakan-platform)
3. [Technical Documentation — Arsitektur & Pembangunan Sistem](#3-technical-documentation--arsitektur--pembangunan-sistem)
4. [Data & Business Documentation — Model Data & Mekanisme Bisnis](#4-data--business-documentation--model-data--mekanisme-bisnis)

---

## 1. Product Overview — Apa Produknya

### Misi & Nilai Utama
Hawthorne & Co. Holdings dibangun sebagai sistem **Enterprise Business Intelligence & Data Engineering** *end-to-end* yang menghasilkan data transaksi, buku besar akuntansi, dan metrik operasional **langsung dari mesin simulasi kausal**—bukan kumpulan CSV statis.

Platform ini membuktikan skenario analitik konglomerasi nyata dalam satu database relasional:

1. **Konsolidasi Holding & Eliminasi Inter-Company `1:1`:** Memisahkan *Standalone Revenue* dari *Consolidated Revenue* dengan eliminasi otomatis 4 arus transaksi internal grup (*kurir, MDR bank, sewa properti, dan bunga pinjaman CRE*) dengan varians eliminasi **`0.0000`**.
2. **Akuntansi Double-Entry Zero-Drift (`0.0000`):** Setiap hari simulasi dan setiap anak perusahaan menghasilkan entri `ledger_entries` berimbang (*debit = credit*) yang direkonsiliasi terhadap perubahan kas, persediaan/CIP, piutang, aset tetap, dan utang.
3. **Kanibalisasi & Dinamika Pangsa Pasar:** Brand ritel (*3 Coffee, 2 Restaurant, 2 Clothing*) bersaing memperebutkan pelanggan dari *Shared Customer Pool* (berawal dari 300 pelanggan awal pada Day 0 dan tumbuh +3 pelanggan baru per hari).
4. **Kausalitas Lintas Sektor (*Cross-Sector Spillover*):** Keterlambatan kurir (*Cairn Courier Co.*) menurunkan kepuasan pelanggan (*CSAT*) dan afinitas brand pengirimnya; toko F&B, pakaian, dan kurir membayar sewa internal ke *Hawthorne Properties Group*; *Sterling & Vale Bank* menjadi pemroses MDR transaksi sekaligus pemberi kredit UKM dan pinjaman komersial (*CRE*).
5. **Analytics Workbench Berstandar Industri & SQL Lab Publik:** Setiap anak perusahaan memiliki analitik khusus sektornya masing-masing (dari kohort retensi mingguan dan RFM, matriks ukuran pakaian, distribusi latensi & SLA logistik, kualitas aset kredit IFRS-9 perbankan, hingga NOI, Cap Rate, LTV, dan DSCR properti) yang seluruhnya bersumber dari **45 SQL Star Schema Views**.

### Struktur Grup (1 Holding + 10 Anak Perusahaan di 6 Sektor)

| ID | Sektor | Anak Perusahaan | Slug | Sub-Sektor & Model Bisnis | Kas Awal (`opening_cash`) | Limit Kredit |
| :---: | :--- | :--- | :--- | :--- | :---: | :---: |
| `1` | **Coffee** | **Alder & Roast Coffee Co.** | `alder-roast` | *Flagship Specialty Roastery*; sensitif bahan baku kopi/susu FIFO | `$45,000` | `$25,000` |
| `2` | **Coffee** | **Birch & Steam Coffee** | `birch-steam` | *Grab-and-Go Commuter*; fokus throughput pagi, promo, & elastisitas harga | `$32,000` | `$20,000` |
| `3` | **Coffee** | **Rowan Espresso House** | `rowan-house` | *Premium Third-Place Lounge*; fokus margin artisan & kunjungan sore | `$55,000` | `$30,000` |
| `4` | **Restaurant** | **Hearth & Sage Bistro** | `hearth-sage` | *Seasonal Casual Dining*; tiket rata-rata tinggi, bahan FIFO, *dine-in* | `$75,000` | `$45,000` |
| `5` | **Restaurant** | **Bramble & Bowl Kitchen** | `bramble-bowl` | *Fast-Casual Grain & Hearth Delivery*; volume pesan antar tinggi ke Cairn | `$42,000` | `$25,000` |
| `6` | **Clothing** | **Linen & Loom Goods** | `linen-loom` | *Minimalist Everyday Basics*; stok ukuran `S/M/L/XL`, markdown, & retur | `$65,000` | `$40,000` |
| `7` | **Clothing** | **Wren & Stitch Atelier** | `wren-stitch` | *Contemporary Capsule Drops*; margin awal tinggi dengan retur & kanibalisasi | `$60,000` | `$45,000` |
| `8` | **Logistics** | **Cairn Courier Co.** | `cairn-courier` | *Last-Mile Courier & Parcel*; pengiriman internal + 3PL, armada & SLA | `$50,000` | `$35,000` |
| `9` | **Banking** | **Sterling & Vale Bank** | `sterling-vale` | *Commercial & Merchant Bank*; akuisisi MDR, deposito, kredit UKM & CRE, NPL | `$250,000` | `$0` |
| `56` | **Real Estate** | **Hawthorne Properties Group** | `hawthorne-properties` | *Commercial, Development & Residential Real Estate*; sewa, CIP, penjualan unit, NOI | `$820,000` | `$2,500,000` |

### Portal Live & Endpoint Utama

| Halaman | URL Live | Kegunaan |
| :--- | :--- | :--- |
| **Holding Command Center** | https://hawthorne-holding-sim.vercel.app | Ringkasan P&L konsolidasi, *Elimination Bridge*, SLA kurir, rasio bank, & 10 kartu entitas |
| **Live Floor (10 Twins)** | https://hawthorne-holding-sim.vercel.app/live-floor | Pemantauan telemetri langsung lintas 10 anak perusahaan |
| **Holding Operations** | https://hawthorne-holding-sim.vercel.app/ops | Kontrol mesin simulasi global (`10/10` Auto-Run, kecepatan, Advance Days, Reset Seed, & tuas) |
| **Management Decisions** | https://hawthorne-holding-sim.vercel.app/decisions | Eksekusi kebijakan strategis & evaluasi *Before vs. After* (7 hari) + *spillover* |
| **Holding Analytics** | https://hawthorne-holding-sim.vercel.app/analytics | Workbench BI konsolidasi, matriks kanibalisasi, & unduh **45 CSV Star Schema** |
| **Public Read-Only SQL Lab** | https://hawthorne-holding-sim.vercel.app/sql-lab | Editor PostgreSQL publik (`SELECT`/`WITH`) dengan Schema Explorer & ekspor CSV |
| **System Configuration** | https://hawthorne-holding-sim.vercel.app/configuration | Diagnostik kesehatan DB, status tabel/view, audit rekonsiliasi 10 entitas, & log aktivitas |
| **Subsidiary Portal (6 Tabs)** | `.../brands/[slug]` | Halaman etalase/portofolio, `/ops`, `/decisions`, `/analytics`, `/sql-lab`, & `/configuration` |
| **Account & Role Login** | https://hawthorne-holding-sim.vercel.app/login | Registrasi / login akun berbasis sesi (`admin`, `manager`, `analyst`, `customer`) |

---

## 2. User Manual — Cara Menggunakan Platform

### A. Navigasi & Antarmuka Global
- **Sidebar Direktori Sektor (Kiri):** Menampilkan lambang grup **Hawthorne & Co.** dan tautan ke seluruh **10 anak perusahaan** yang dikelompokkan dalam **6 sektor** (*Coffee, Restaurant, Clothing, Logistics, Banking, Real Estate*) plus menu Holding (*Command Center, Live Floor (10 Twins), Configuration*). Panel ini dapat dibuka/tutup (*collapse/expand*) dengan animasi halus baik di desktop maupun *mobile drawer*.
- **Navigasi Atas Terstandarisasi:**
  - **Level Holding:** `Holding` (`/`), `Live Floor` (`/live-floor`), `Operations` (`/ops`), `Decisions` (`/decisions`), `Analytics` (`/analytics`), `SQL Lab` (`/sql-lab`), dan `Configuration` (`/configuration`).
  - **Level Anak Perusahaan (`/brands/[slug]`):** Seluruh 10 entitas mengikuti struktur **6 tab konsisten**:
    1. **Storefront / Dining Room / Boutique / Dispatch Hub / Banking Hall / Portfolio** (`/brands/[slug]`) — Tampilan operasional harian (POS/tiket etalase, portofolio properti, antrean logistik, atau neraca kredit). Khusus *Hawthorne Properties*, klik aset mana pun untuk membuka halaman detail properti (`/brands/hawthorne-properties/properties/[id]`).
    2. **Operations** (`/brands/[slug]/ops`) — Kontrol Auto-Run, Advance Days, Reset, serta tab telemetri khusus sektor (mis. *Transactions, Inventory & BOM, Size Matrix, Fleet & SLA, Loan Book, Properties & Occupancy, Tenants & Leases, Maintenance & CapEx, Development & Sales, Daily P&L,* dan `Team & Roles`).
    3. **Decisions** (`/brands/[slug]/decisions`) — Kendali eksekutif spesifik sektor dan log audit dampak **7 hari sebelum vs. 7 hari sesudah**.
    4. **Analytics** (`/brands/[slug]/analytics`) — Dasbor BI interaktif per sektor lengkap dengan filter jendela waktu (`ALL`, `60D/90D`, `30D`, `7D/14D`), granularitas (`Daily`, `Weekly`, `Monthly`), unduhan CSV Star Schema, dan diagnosa SQL otomatis (*Emergent Business Diagnostics*).
    5. **SQL Lab** (`/brands/[slug]/sql-lab`) — Konsol query PostgreSQL *read-only* terkonteks ke anak perusahaan terkait.
    6. **Configuration** (`/brands/[slug]/configuration`) — Inspeksi status database, jumlah baris tabel terkait, SQL view, dan audit rekonsiliasi.
- **Pemilih Bahasa (EN / ID):** Tombol **`EN | ID`** di header kanan atas mengganti seluruh antarmuka antara **English** dan **Bahasa Indonesia** secara instan dan menyimpannya ke `user_preferences` bila pengguna sedang login. Pengidentifikasi teknis (nama tabel/view SQL dan kode SKU) tetap dipertahankan.

### B. Sistem Peran & Hak Akses (RBAC)

| Peran (`Role`) | Hak Akses |
| :--- | :--- |
| **Public (Tanpa Login)** | Melihat Holding & seluruh etalase anak perusahaan, membuka seluruh Analytics Workbench, mengunduh 45 CSV Star Schema, dan menjalankan kueri `SELECT`/`WITH` di **SQL Lab** |
| **`customer`** | Sama dengan publik + membuat transaksi/pesanan simulasi langsung di etalase brand F&B/Clothing |
| **`analyst`** | Sama dengan `customer` (dirancang untuk eksplorasi BI, kohort, audit SQL, dan ekspor CSV) |
| **`manager`** | Menyalakan/mematikan **Auto-Run**, mengatur kecepatan, menjalankan **Advance Days**, mencatat keputusan strategis di **Decisions**, dan mengeksekusi aksi operasional properti |
| **`admin`** | Seluruh hak `manager` + **Reset Dataset** ke Day 0 dan mengelola peran pengguna (`users`) di tab **`TEAM & ROLES`** |

> **Catatan:** Pada database baru yang belum memiliki akun, pendaftar pertama di `/login` otomatis memperoleh peran `admin`.

### C. Mengoperasikan Mesin Simulasi (`/ops` & `/brands/[slug]/ops`)

1. **Mode Auto-Run (Tick-on-Visit):**
   - Di `/ops`, gunakan tombol **`ENABLE ALL` / `PAUSE ALL (10/10)`** atau sakelar pada matriks **`Subsidiary Auto-Run Toggles`** untuk menyalakan/mematikan entitas secara selektif. Di `/brands/[slug]/ops`, gunakan tombol **`Enable` / `Pause`**.
   - Pilih kecepatan: **`1× (5m/day)`**, **`4× (75s/day)`**, atau **`12× (25s/day)`**. Selama ada tab portal yang terbuka, klien memanggil `/api/ops/tick` setiap 15 detik untuk memajukan 1 hari simulasi jika interval kecepatan sudah tercapai.
   - **Isolasi Sektor Aman:** Jika *Cairn Courier* di-pause sementara toko ritel aktif, pesanan pengiriman dialihkan aman menjadi *walk-in*; jika *Sterling & Vale* di-pause, transaksi diselesaikan secara langsung (*direct settlement*) dengan **`0.0000` drift**.
2. **Advance Days Manual & Custom (`+1 DAY` dan `1–365` Hari):**
   - Klik **`+1 DAY`** untuk memajukan simulasi 1 hari secara sinkron di seluruh entitas aktif.
   - Untuk loncatan lebih panjang (`1` hingga `365` hari), isi angka pada stepper **`- [ 7 ] + DAYS | ADVANCE`** lalu klik **`ADVANCE`**.
   - Frontend otomatis memecah permintaan menjadi **batch berurutan maksimal 3 hari per HTTP request (`CHUNK_SIZE = 3`)**, menjeda polling `/api/ops/tick` selama proses berlangsung, dan melakukan *retry* otomatis jika clock sedang sibuk (HTTP `409`), sehingga proses multi-hari aman dari batas *timeout* 60 detik Vercel.
3. **Reset Dataset (Khusus `admin`):**
   - Masukkan *seed* deterministik (bawaan `20260101`) di kotak input sebelah tombol **`RESET`**, klik **`RESET`**, lalu konfirmasi. Seluruh transaksi, jurnal, inventaris, jadwal kredit, aset dinamis, dan P&L ke-10 perusahaan dikembalikan bersih ke **Day 0 (`2026-01-01`)** (akun `users` dan preferensi tetap tersimpan).

### D. Manajemen Keputusan, Analitik & SQL Lab
- **Membuat Keputusan & Mengukur Dampak (`/decisions` & `/brands/[slug]/decisions`):** Ubah parameter bisnis (mis. `price_multiplier`, `promo_discount_pct`, `staff_per_shift`, `daily_marketing_budget`, tuas kredit perbankan, tuas armada/SLA kurir, atau tuas sewa/CapEx/akuisisi/penjualan properti), sertakan rasional manajemen, lalu majukan simulasi. Bagian **Decision Audit Log** otomatis menampilkan perbandingan **7 hari sebelum vs. 7 hari sesudah** serta efek *spillover* ke kompetitor satu sektor. (*Catatan metodologi: perbandingan mencerminkan korelasi temporal sebelum-dan-sesudah, bukan isolasi kausal murni kecuali faktor lain konstan*).
- **Unduh CSV Star Schema (`/analytics` & `/brands/[slug]/analytics`):** Pilih tabel dimensi, fakta, atau view analitik dari menu dropdown lalu klik tombol **`CSV`** untuk mengunduh data aktual PostgreSQL siap olah di Power BI, Tableau, atau Python.
- **Kueri Kustom (`/sql-lab`):** Klik salah satu tabel/view di *Schema Explorer* untuk melihat struktur kolom atau menaruh template kueri, jalankan perintah `SELECT` / `WITH`, lalu unduh hasil tabel ke CSV.

### E. Larangan Operasional (*Jangan Lakukan Ini*)

> [!CAUTION]
> Backend berjalan di **Vercel Serverless (`maxDuration = 60` detik)** dan **Neon PostgreSQL** dengan penguncian clock transaksi (`SELECT ... FOR UPDATE` pada `sim_global_clock` dan `lock_timeout = '15s'`). Hindari hal-hal berikut:

1. **Jangan menjalankan `Reset Dataset` saat `Auto-Run` menyala atau `Advance Days` sedang berjalan.** Selalu klik **`PAUSE ALL`** terlebih dahulu sebelum melakukan reset agar tidak terjadi bentrok kunci (`TRUNCATE ... RESTART IDENTITY CASCADE`).
2. **Jangan men-spam `/api/ops/sim` secara paralel dari banyak tab/browser sekaligus.** Biarkan antarmuka menjalankan batch 3 hari secara berurutan.
3. **Jangan membiarkan `Auto-Run` `12×` (`25s/day`) aktif terus-menerus tanpa pengawasan** jika kuota compute/storage Neon Anda terbatas, karena ratusan baris transaksi & jurnal terus ditulis tiap 25 detik selama tab terbuka.
4. **Jangan mengedit angka operasional secara manual di Neon Console** (`daily_business_pnl`, `ledger_entries`, `businesses.cash_balance`, `property_balance_sheet_daily`) karena akan memutus invarian **`0.0000` drift & eliminasi `1:1`**.
5. **Jangan menyalahgunakan `/api/ops/sim` dengan mengirim `days > 14` dalam satu request langsung**, menurunkan role `admin` terakhir menjadi role non-admin, atau mem-commit berkas rahasia (`.env.local`, `.neon`, `.vercel`) ke repositori Git.

---

## 3. Technical Documentation — Arsitektur & Pembangunan Sistem

### A. Tech Stack & Infrastruktur

| Lapisan | Teknologi & Konfigurasi |
| :--- | :--- |
| **Framework & UI** | Next.js `16.5.0` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, Lucide React `1.87.0` |
| **Database** | Neon PostgreSQL 18 (`ap-southeast-1` / Singapura), diakses melalui `@neondatabase/serverless` (`getSql()`) untuk kueri read/UI dan `pg.Pool` (`runner.ts`, `export/route.ts`) untuk transaksi simulasi & ekspor streaming |
| **Hosting & Co-Location** | Vercel Serverless (`vercel.json`: `"regions": ["sin1"]` agar se-region dengan Neon `ap-southeast-1`; `maxDuration = 60` pada `/api/ops/sim` dan `/api/ops/tick`) |
| **Autentikasi & Sesi** | Password hashing `crypto.scryptSync` + `crypto.timingSafeEqual`; token sesi acak 32-byte di-hash SHA-256 ke tabel `user_sessions`, cookie HttpOnly `hawthorne_session` (TTL 7 hari, `sameSite: "lax"`) |
| **Bilingual (i18n)** | Kamus `src/lib/i18n/dictionaries/en.ts` & `id.ts` dengan format angka/mata uang/tanggal lokal (`formatters.ts`) dan persistensi di tabel `user_preferences` |

### B. Struktur Direktori Utama

```text
hawthorne-holding-sim/
├── vercel.json                     # Konfigurasi region serverless ("sin1")
├── package.json                    # Scripts build, db, sim, dan export
├── db/
│   ├── migrations/                 # 16 skema SQL berurutan (001 .. 016)
│   ├── migrate.ts                  # Runner migrasi idempotent (mencatat ke schema_migrations)
│   ├── seed.ts                     # Seeder inti (9 brand awal, produk, bank, 300 pelanggan)
│   ├── seed-hawthorne-properties.ts# Seeder aset, tenant, lease, proyek, & pembiayaan Properti
│   ├── sync-properties-day0.ts     # Sinkronisasi Day 0 Properti + Sterling & Vale CRE loan
│   ├── sim-advance.ts              # CLI helper untuk memajukan simulasi harian
│   ├── sim-reset.ts                # CLI helper untuk reset ke Day 0
│   ├── sim-portfolio-60d.ts        # Simulasi portofolio 60 hari cepat
│   ├── backfill-*.ts               # Skrip backfill analitik (cohorts, phase3, cairn-logistics)
│   └── export-star-schema.ts       # Ekspor batch seluruh view Star Schema ke CSV lokal
└── src/
    ├── app/
    │   ├── page.tsx, live-floor/, ops/, decisions/, analytics/, sql-lab/, configuration/, login/
    │   ├── brands/[slug]/          # Portal 6-tab terstandarisasi per entitas + properties/[id]
    │   └── api/                    # 16 Route Handlers (Next.js App Router API)
    ├── components/                 # Client views (OpsClient, BrandOpsView, Properties*, *AnalyticsView, SqlLab*)
    └── lib/
        ├── db.ts                   # Helper koneksi @neondatabase/serverless
        ├── auth.ts                 # Scrypt auth, cookie session, & requireRole() RBAC
        ├── sim/
        │   ├── runner.ts           # Orkestrator transaksi simulasi harian (lock_timeout 15s, BEGIN/COMMIT)
        │   ├── fnbEngine.ts        # Engine Coffee + Restaurant (FIFO & akuisisi pelanggan)
        │   ├── clothingEngine.ts   # Engine Apparel (varian S/M/L/XL, markdown, retur)
        │   ├── logisticsEngine.ts  # Engine Cairn Courier (armada, 3PL, latensi, SLA)
        │   ├── realEstateEngine.ts # Engine Hawthorne Properties (batched UNNEST, CIP, neraca)
        │   ├── bankingEngine.ts    # Engine Sterling & Vale (MDR, deposito, kredit IFRS-9, NPL)
        │   ├── resetHolding.ts     # Reset deterministik ke Day 0 seluruh 10 entitas
        │   └── resetRealEstate.ts  # Reset & re-seed khusus modul properti + sewa ritel inter-company
        ├── *Queries.ts             # Query service analitik (brand, cairnLogistics, properties, liveFloor)
        ├── decisionEval.ts         # Evaluator Before-vs-After (7 hari) + spillover antar-brand
        ├── adminDiagnostics.ts     # Inspeksi sistem, integritas DB, & rekonsiliasi untuk /configuration
        ├── propertyDiagnostics.ts  # 11 pemeriksaan paritas khusus Hawthorne Properties
        └── systemLog.ts            # Logger event non-blocking ke system_activity_log
```

### C. Inventori API Endpoints (16 Route Handlers)

| Endpoint | Method | Role Min. | Fungsi |
| :--- | :---: | :---: | :--- |
| `/api/auth/login` | `POST` | Public | Verifikasi email/password (`scrypt`) & set cookie sesi |
| `/api/auth/register` | `POST` | Public | Registrasi akun baru (akun pertama = `admin`, selanjutnya `customer`) |
| `/api/auth/logout` | `POST` | Public | Hapus sesi aktif dari `user_sessions` & bersihkan cookie |
| `/api/auth/me` | `GET` | Public | Mengambil profil pengguna aktif |
| `/api/ops/sim` | `GET` / `POST` | Public / `manager` (`reset`: `admin`) | Telemetry simulasi (`GET`); aksi `advance`, `set_company_auto`, `set_all_auto`, `set_speed`, `update_params`, `reset_simulation` (`POST`, region `sin1`, `maxDuration = 60`) |
| `/api/ops/tick` | `GET` | Public | Tick Auto-Run berbasis interval jika `is_running = true` & `active_tick_lock = false` (region `sin1`, `maxDuration = 60`) |
| `/api/ops/users` | `GET` / `PATCH` | `admin` | Daftar akun & ubah peran RBAC pengguna |
| `/api/decisions` | `GET` / `POST` | Public / `manager` | Riwayat keputusan + evaluasi 7 hari; eksekusi perubahan tuas/kebijakan per sektor |
| `/api/analytics/sql` | `GET` / `POST` | Public | Ambil metadata skema (`information_schema` minus tabel sensitif); eksekusi `exec_readonly_sql` |
| `/api/analytics/export` | `GET` | Public | Unduh CSV untuk **45 views Star Schema** (`?table=<nama>&slug=<opsional>`) |
| `/api/brands/[slug]/order` | `POST` | `customer` | Buat pesanan uji coba manual (*Counter Ticket / POS*) di etalase |
| `/api/brands/hawthorne-properties/actions` | `POST` | `manager` | Eksekusi aksi real estate (`acquire_property`, `sell_owned_property`, `create_lease`, `update_lease_terms`, `collect_rent`, `record_maintenance`, `launch_project`, `approve_development_project`, `draw_cre_loan`) |
| `/api/admin/config` | `GET` | `admin` / Public diag | Konfigurasi & metrik status tabel/env aman |
| `/api/admin/diagnostics` | `GET` | Public / `admin` | Pemeriksaan integritas data, konsistensi akuntansi, & paritas properti |
| `/api/preferences` | `GET` / `PATCH` | Public / Logged-in | Baca/simpan preferensi bahasa (`en` / `id`) |
| `/api/health` | `GET` | Public | Health check koneksi database Neon Postgres |

### D. Mekanisme Keamanan, Transaksi & SQL Lab Sandbox
- **Concurrency & Lock Protection (`runner.ts`):** Setiap panggilan `advanceHoldingSimulation(days)` membuka transaksi tunggal `BEGIN`, mengeksekusi `SET LOCAL lock_timeout = '15s'`, mengunci `SELECT ... FROM sim_global_clock WHERE id = 1 FOR UPDATE`, menjalankan seluruh sektor secara berurutan, lalu `COMMIT` (atau `ROLLBACK` penuh bila terjadi error). Jika lock sibuk (`55P03`), `/api/ops/sim` mengembalikan HTTP `409`.
- **Performa Serverless (`realEstateEngine.ts` & `sin1`):** Pengiriman Vercel Functions ke `sin1` memangkas latensi jaringan ke Neon `ap-southeast-1`, sementara operasi loop per baris di `realEstateEngine.ts` digabung menjadi operasi *batch* PostgreSQL **`UNNEST`** sehingga 7 hari simulasi penuh mengeksekusi rata-rata ~1,8 detik/hari secara lokal dengan `maxAbsDrift = 0`.
- **Keamanan SQL Lab (`005_readonly_sql_lab.sql` & `/api/analytics/sql`):** Fungsi PL/pgSQL `exec_readonly_sql` memvalidasi hanya statement tunggal `SELECT` atau CTE `WITH`, menetapkan `statement_timeout = '4000ms'`, dan membatasi keluaran maksimal **200 baris**. Endpoint `/api/analytics/sql` (`GET`) juga menyaring tabel sensitif (`users`, `user_sessions`, `schema_migrations`, `user_preferences`, `system_configuration`, `system_activity_log`) dari *Schema Explorer*.

### E. Setup Pengembangan Lokal & Perintah NPM

Buat salinan `.env.local` berisi connection string Neon Postgres (`DATABASE_URL=...`, sesuai contoh di [`.env.example`](file:///c:/Users/Hanif/OneDrive/Documents/Data%20Analyst%20portofolio/hawthorne-holding-sim/.env.example) — **jangan pernah meng-commit `.env.local`**):

```bash
npm install
npx neon deploy            # (Opsional) Provision database Neon & isi DATABASE_URL ke .env.local
npm run db:migrate         # Jalankan seluruh 16 migrasi SQL (001 .. 016) secara berurutan
npm run db:seed            # Seed 9 brand awal, katalog, bank, kurir, & 300 pelanggan
npx tsx --tsconfig tsconfig.json db/seed-hawthorne-properties.ts
                           # Seed Hawthorne Properties Group (aset, tenant, lease, proyek, CRE loan)
npm run sim:portfolio60    # (Opsional) Simulasi cepat portofolio 60 hari
npm run analytics:export   # (Opsional) Ekspor CSV Star Schema ke analytics/exports/
npm run dev                # Jalankan server lokal di http://localhost:3000
npm run build              # Verifikasi TypeScript & build produksi Next.js
```

Perintah simulasi CLI tambahan: `npm run sim:advance` (`db/sim-advance.ts`) dan `npm run sim:reset` (`db/sim-reset.ts`).

---

## 4. Data & Business Documentation — Model Data & Mekanisme Bisnis

### A. Diagram Kausalitas & Aliran Ekonomi Harian

Dalam [`advanceHoldingSimulation`](file:///c:/Users/Hanif/OneDrive/Documents/Data%20Analyst%20portofolio/hawthorne-holding-sim/src/lib/sim/runner.ts), satu hari simulasi (`simDay`) selalu dieksekusi dalam urutan kausal berikut agar seluruh ketergantungan lintas sektor selaras secara akuntansi:

```mermaid
flowchart TD
  POOL["Shared Customer Pool (300 Awal + 3 Baru/Hari)"] --> FNB["1. simulateFnbDay (3 Coffee + 2 Restaurant)"]
  POOL --> CLOTH["2. simulateClothingDay (2 Clothing Brands)"]

  FNB -->|"Order Delivery"| CAIRN["3. simulateLogisticsDay (Cairn Courier Co.)"]
  CLOTH -->|"Order Delivery"| CAIRN
  EXT_SHIP["Pengirim Eksternal & 3PL Partners"] <-->|"Ongkir & Biaya 3PL"| CAIRN
  CAIRN -->|"Keterlambatan SLA Menurunkan CSAT & Afinitas"| FNB
  CAIRN -->|"Keterlambatan SLA Menurunkan CSAT & Afinitas"| CLOTH

  FNB -->|"Sewa Ritel Internal (Opsional)"| PROP["4. simulateRealEstateDay (Hawthorne Properties Group)"]
  CLOTH -->|"Sewa Ritel Internal (Opsional)"| PROP
  CAIRN -->|"Sewa Gudang Internal"| PROP
  TENANTS["Tenant Eksternal & Pembeli Unit"] <-->|"Sewa, Arrears, Penjualan Unit CIP"| PROP

  FNB -->|"Card MDR + Cash Sweep"| BANK["5. simulateBankingDay (Sterling & Vale Bank)"]
  CLOTH -->|"Card MDR + Cash Sweep"| BANK
  CAIRN -->|"Card MDR + Cash Sweep"| BANK
  PROP -->|"Bunga & Pokok Pinjaman CRE + MDR"| BANK
  SME["Nasabah Eksternal (Deposito & Kredit UKM)"] <-->|"Bunga, Kolektibilitas, NPL"| BANK

  HOLDING["Konsolidasi Holding (Zero Drift & 1:1 Elimination)"]
  FNB --> HOLDING
  CLOTH --> HOLDING
  CAIRN --> HOLDING
  PROP --> HOLDING
  BANK --> HOLDING
```

### B. Mekanisme Bisnis per Sektor

1. **Coffee & Restaurant (`fnbEngine.ts`):**
   - Pelanggan datang per jam (`open_hour` s.d. `close_hour`) berdasarkan *affinity_score*, *price_sensitivity*, faktor cuaca/payday (`getDayMacroSignals`), promo, dan anggaran pemasaran. Antrean melebihi toleransi tunggu menghasilkan *abandoned walkaways* dan menurunkan afinitas.
   - Setiap unit terjual mengonsumsi bahan baku dari `inventory_lots` dengan prinsip **FIFO (*First-In, First-Out*)**; lot kedaluwarsa dicatat sebagai `spoilage waste` (mengurangi aset inventaris & laba). Jika stok di bawah *reorder point*, sistem membuat `purchase_orders` ke `suppliers`.
2. **Clothing (`clothingEngine.ts`):**
   - Mengelola inventaris per varian ukuran **`S / M / L / XL`** (`variant_inventory` dan `variant_stock_movements`), kampanye diskon (`markdown_campaigns`), dan pengembalian barang (`order_returns`) yang membebani akun retur serta stok kembali.
3. **Logistics (`logisticsEngine.ts`):**
   - Menggabungkan pesanan *delivery* internal grup dengan volume pengirim eksternal (`logistics_contracts` & `delivery_routes`), membandingkan kapasitas armada harian (`fleet_daily_capacity`), biaya BBM, perawatan armada (`fleet_maintenance_events`), dan mitra **3PL**.
   - Menghitung latensi pengiriman nyata terhadap komitmen SLA (`promised_min` vs `actual_min`) dan membayar kewajiban sewa gudang inter-company ke *Hawthorne Properties*.
4. **Real Estate (`realEstateEngine.ts`):**
   - Mengelola **3 divisi**: *Commercial* (kantor, ritel, gudang), *Development* (*Construction in Progress / CIP* proyek pembangunan hingga *handover* penjualan unit di `property_sales`), dan *Residential* (apartemen/kompleks hunian).
   - Menagih sewa harian, *service charge*, pendapatan parkir, dan *management fee* ke `property_rental_transactions`; memodelkan keandalan bayar tenant (*paid / partial / overdue* → piutang `arrears_balance`), depresiasi bangunan, dan amortisasi/bunga utang CRE (`property_financing`).
   - Mencatat neraca harian lengkap di `property_balance_sheet_daily` dengan membedakan **Historical Cost / Book Value** (diakui di akuntansi) dari **Estimated Market Value** (hanya nilai taksiran non-kas).
5. **Commercial Banking (`bankingEngine.ts`):**
   - Menghimpun dana pihak ketiga/internal (`bank_accounts`), memungut biaya *Merchant Discount Rate* (`mdr_rate`) dari transaksi non-tunai grup, menyalurkan pinjaman melalui 6 tahap **IFRS-9** (*underwriting → disbursement → repayment → delinquency → default → recovery*) pada `bank_loan_applications`, `bank_loans`, dan `bank_loan_schedules`, serta mencatat rasio **NIM, LDR, NPL**, dan porsi *Fee Income* di `bank_daily_ratios`.

### C. 4 Arus Eliminasi Inter-Company (`1:1`) & Invarian Akuntansi

Seluruh pencatatan inter-company dikodekan pada `ledger_entries` (`is_intercompany = true`) dengan pasangan sisi pendapatan dan beban yang harus bernilai sama persis (`elimination_variance = 0.0000`):

| Kategori Eliminasi (`elimination_category`) | Entitas Pembayar (Beban / Debitor) | Entitas Penerima (Pendapatan / Kreditor) |
| :--- | :--- | :--- |
| `courier_shipping` | Brand Coffee, Restaurant, & Clothing | **Cairn Courier Co.** (`cairn-courier`) |
| `bank_mdr` | Brand Coffee, Restaurant, Clothing, & Cairn Courier | **Sterling & Vale Bank** (`sterling-vale`) |
| `intercompany_rent` | Cairn Courier (sewa gudang) & Toko ritel internal | **Hawthorne Properties Group** (`hawthorne-properties`) |
| `intercompany_loan_interest` | **Hawthorne Properties Group** (bunga CRE) | **Sterling & Vale Bank** (`sterling-vale`) |

**Rumus Konsolidasi Harian (`v_holding_consolidated_daily`):**
- $\text{Consolidated Net Revenue} = \text{Standalone Net Revenue} - \text{Intercompany Eliminated Revenue}$
- **Accounting Drift Check:** Setiap baris `daily_business_pnl` memverifikasi bahwa selisih perubahan kas + aset non-kas terhadap liabilitas dan `net_profit` adalah **`0.0000`**.

### D. Inventori Skema Database & 45 Star Schema Views

Database terdiri dari **16 file migrasi** (`001_core_and_auth.sql` s.d. `016_hawthorne_properties.sql`), **53 tabel**, dan **45 view Star Schema**.

- **53 Tabel Berdasarkan Domain:**
  - *Core, Auth, Clock & Config (9):* `businesses`, `business_operating_params`, `sim_global_clock`, `users`, `user_sessions`, `user_preferences`, `system_configuration`, `system_activity_log`, `schema_migrations`.
  - *Shared Market, Decisions & Accounting (6):* `market_customers`, `customer_brand_affinity`, `daily_business_pnl`, `ledger_entries`, `management_decisions`, `decision_spillover_impacts`.
  - *F&B & Clothing Commerce (15):* `products`, `product_variants`, `ingredients`, `product_recipes`, `inventory_lots`, `suppliers`, `purchase_orders`, `orders`, `order_items`, `order_returns`, `hourly_queue_metrics`, `staff_shifts`, `markdown_campaigns`, `variant_inventory`, `variant_stock_movements`.
  - *Logistics — Cairn Courier (5):* `delivery_routes`, `logistics_contracts`, `shipments`, `fleet_daily_capacity`, `fleet_maintenance_events`.
  - *Banking — Sterling & Vale (7):* `bank_branches`, `bank_accounts`, `bank_loan_applications`, `bank_loans`, `bank_loan_schedules`, `bank_daily_transactions`, `bank_daily_ratios`.
  - *Real Estate — Hawthorne Properties (11):* `properties`, `property_acquisition_market`, `property_tenants`, `property_leases`, `property_rental_transactions`, `development_projects`, `property_sales`, `property_maintenance_logs`, `property_daily_metrics`, `property_financing`, `property_balance_sheet_daily`.

- **45 View Star Schema & CSV Export (`/api/analytics/export?table=<view>&slug=<optional>`):**

| Kelompok | Daftar View (`VIEW`) |
| :--- | :--- |
| **8 Dimension Views** | `dim_business`, `dim_sector`, `dim_date`, `dim_customer`, `dim_product`, `dim_property`, `dim_property_tenant`, `dim_development_project` |
| **8 Fact Views** | `fact_holding_daily_pnl`, `fact_intercompany_eliminations`, `fact_orders_header`, `fact_shipments_sla`, `fact_bank_underwriting`, `fact_bank_transactions`, `fact_property_daily_performance`, `fact_property_rental_ledger` |
| **5 Holding & Cross-Brand Views** | `v_holding_consolidated_daily`, `v_holding_accounting_reconciliation`, `v_market_share_daily`, `v_cannibalization_matrix`, `v_courier_sla_customer_impact` |
| **7 Commerce & Brand BI Views** | `v_fnb_inventory_waste`, `v_supplier_reliability_summary`, `v_clothing_size_performance`, `v_brand_cohort_retention`, `v_brand_customer_rfm`, `v_brand_purchase_frequency`, `v_brand_product_profitability` |
| **7 Cairn Logistics BI Views** | `v_logistics_route_contract_perf`, `v_cairn_sender_scorecard`, `v_cairn_shipper_cohort_retention`, `v_cairn_delivery_latency_stats`, `v_cairn_sla_volume_correlation`, `v_cairn_3pl_vs_internal_econ`, `v_cairn_fleet_unit_economics` |
| **4 Sterling & Vale Banking BI Views** | `v_bank_credit_risk_cohorts`, `v_bank_credit_lifecycle`, `v_bank_branch_performance`, `v_bank_repayment_schedule_health` |
| **6 Hawthorne Properties BI Views** | `v_property_portfolio_summary`, `v_property_division_pnl`, `v_property_investment_valuation`, `v_property_development_scorecard`, `v_property_tenant_scorecard`, `v_property_diagnostics` |

### E. Contoh Kueri SQL untuk `/sql-lab`

#### 1. Audit Konsolidasi Holding, Eliminasi 1:1 & Drift Harian
```sql
SELECT
  sim_day,
  sim_date,
  total_orders,
  standalone_net_revenue,
  intercompany_eliminated_revenue,
  elimination_variance,
  consolidated_net_revenue,
  consolidated_net_profit,
  total_abs_drift
FROM v_holding_consolidated_daily
ORDER BY sim_day DESC
LIMIT 20;
```

#### 2. Matriks Retensi Kohort Mingguan per Brand
```sql
SELECT
  slug,
  cohort_week,
  cohort_size,
  week_offset,
  active_customers,
  retention_rate_pct,
  cohort_revenue
FROM v_brand_cohort_retention
WHERE slug = 'alder-roast'
ORDER BY cohort_week, week_offset
LIMIT 60;
```

#### 3. Perbandingan Ekonomi Armada Internal vs. Mitra 3PL — Cairn Courier Co.
```sql
SELECT
  channel_type,
  shipment_count,
  volume_share_pct,
  on_time_pct,
  avg_delivery_min,
  total_revenue,
  direct_margin,
  direct_margin_pct
FROM v_cairn_3pl_vs_internal_econ
ORDER BY shipment_count DESC;
```

#### 4. Ringkasan Portofolio & Valuasi — Hawthorne Properties Group
```sql
SELECT
  property_code,
  property_name,
  division,
  occupancy_rate_pct,
  current_book_value,
  estimated_market_value,
  annualized_noi,
  cap_rate_pct
FROM v_property_portfolio_summary
ORDER BY current_book_value DESC;
```

#### 5. Kohort Risiko Kredit & NPL — Sterling & Vale Bank
```sql
SELECT
  loan_scope,
  risk_tier,
  loan_count,
  total_principal,
  total_outstanding,
  avg_apy_pct,
  npl_count,
  npl_ratio_pct,
  total_allowance,
  recovery_rate_pct
FROM v_bank_credit_risk_cohorts
ORDER BY loan_scope, risk_tier;
```
