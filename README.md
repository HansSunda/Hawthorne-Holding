# Hawthorne & Co. Holdings — Multi-Sector Digital Twin & Analytics Warehouse

**Hawthorne & Co. Holdings** adalah platform **Simulator Bisnis Multi-Sektor & Data Warehouse Analitik (BI)** berbasis **Next.js 16 + Neon PostgreSQL 18 + Vercel** yang menyatukan **1 Holding Company + 9 Anak Perusahaan di 5 Sektor Industri** (*Specialty Coffee, Restaurant/Dining, Apparel/Clothing, Last-Mile Logistics, dan Commercial Banking*) dalam satu ekosistem data kausal yang saling terhubung.

> **Aplikasi Pendamping (Standalone):** Mencari etalase & simulasi bisnis tunggal khusus kedai kopi? Lihat [**Alder & Roast Coffee Co.**](https://alder-roast-coffee-sim.vercel.app) yang tetap dipelihara terpisah sebagai showcase single-entity.

---

## 1. Tujuan Pembuatan

Proyek ini dibuat sebagai **portofolio Data Analyst, Analytics Engineer, dan Business Intelligence (BI)** *end-to-end* yang menghasilkan **data operasional dan keuangan nyata dari mesin simulasi kausal**, bukan dataset mock statis dari file CSV biasa.

Secara spesifik, Hawthorne & Co. Holdings dirancang untuk mendemonstrasikan dan menguji skenario analitik perusahaan konglomerasi di dunia nyata:

1. **Konsolidasi Holding & Eliminasi Inter-Company (`1:1`)** — Memisahkan *Standalone Revenue* dari *Consolidated Revenue* dengan eliminasi otomatis biaya pengiriman internal (*Cairn Courier Co.*) dan biaya MDR transaksi kartu (*Sterling & Vale Bank*) dengan **varians eliminasi `0.0000`**.
2. **Audit Akuntansi Double-Entry Zero-Drift** — Setiap hari simulasi per entitas (`business_id, sim_day`) mencatat jurnal *debit/credit* seimbang yang direkonsiliasi terhadap mutasi kas dan persediaan (**`0.0000` drift**).
3. **Kanibalisasi & Perebutan Pangsa Pasar Intra-Sektor** — Ketiga brand kopi, dua brand restoran, dan dua brand pakaian bersaing memperebutkan **300 pelanggan** di *Shared Customer Pool*; perubahan harga atau promo satu brand dapat menggerus penjualan brand saudaranya (*sister-brand spillover*).
4. **Kausalitas Lintas Sektor (Cross-Sector Spillover)** — Keterlambatan pengiriman kurir (*Cairn Courier SLA*) menurunkan rating kepuasan (*CSAT*) dan afinitas pelanggan terhadap toko F&B maupun pakaian pengirimnya.
5. **Dinamika Sektor Khusus (Unit Economics & Risk)** — Mencakup manajemen bahan mudah busuk **FIFO** (*spoilage waste*) di F&B, matriks ukuran **`S / M / L / XL`** & retur pakaian, kapasitas armada kurir harian, hingga siklus kredit komersial 6 tahap (**IFRS-9**: *underwriting → disbursement → repayment → delinquency → default → recovery*) di *Sterling & Vale Bank*.

---

## 2. Link Portal Live

| Portal / Endpoint | URL | Kegunaan |
| :--- | :--- | :--- |
| **Holding Command Center** | https://hawthorne-holding-sim.vercel.app | Ringkasan P&L konsolidasi, *Elimination Bridge*, SLA kurir, rasio bank, & 9 kartu anak perusahaan |
| **Holding Operations Control** | https://hawthorne-holding-sim.vercel.app/ops | Kontrol simulasi global (Auto-Run 9 entitas, speed, Advance Days `1–365`, Reset Seed, & tuas operasional) |
| **Management Decisions** | https://hawthorne-holding-sim.vercel.app/decisions | Log keputusan strategis & evaluasi dampak kausal *Before vs. After* (5 hari) |
| **BI Analytics & CSV Export** | https://hawthorne-holding-sim.vercel.app/analytics | Workbench analitik multi-dimensi, matriks kanibalisasi, & unduh 20 CSV Star Schema |
| **Public Read-Only SQL Lab** | https://hawthorne-holding-sim.vercel.app/sql-lab | Editor PostgreSQL publik (`SELECT`/`WITH`) dengan explorer skema & ekspor CSV |
| **Account & Role Login** | https://hawthorne-holding-sim.vercel.app/login | Registrasi / login akun berbasis sesi (`admin`, `manager`, `analyst`, `customer`) |

---

## 3. Struktur Grup (1 Holding + 9 Anak Perusahaan di 5 Sektor)

Seluruh entitas beroperasi di dalam satu skema PostgreSQL terintegrasi dan dapat diakses langsung melalui sidebar sektor di sisi kiri portal:

| Sektor | Anak Perusahaan | Slug | Model Bisnis & Fokus Analitik |
| :--- | :--- | :--- | :--- |
| **Coffee** | **Alder & Roast Coffee Co.** | `alder-roast` | Flagship specialty coffee & bakery; sensitif terhadap bahan baku susu/biji kopi FIFO |
| **Coffee** | **Birch & Steam Coffee** | `birch-steam` | High-throughput commuter bar; fokus elastisitas harga, promo, & efisiensi staf |
| **Coffee** | **Rowan Espresso House** | `rowan-house` | Premium third-place espresso lounge; fokus margin artisan & retensi sore hari |
| **Restaurant** | **Hearth & Sage Bistro** | `hearth-sage` | Wood-fired seasonal bistro; tiket rata-rata tinggi, protein FIFO, & *table service* |
| **Restaurant** | **Bramble & Bowl Kitchen** | `bramble-bowl` | Fast-casual grain kitchen; volume pesan antar tinggi ke *Cairn Courier* |
| **Clothing** | **Linen & Loom Goods** | `linen-loom` | Everyday apparel dasar; pelacakan stok ukuran `S/M/L/XL`, markdown, & retur |
| **Clothing** | **Wren & Stitch Atelier** | `wren-stitch` | Capsule drop akhir pekan; margin awal tinggi dengan dinamika retur & kanibalisasi |
| **Logistics** | **Cairn Courier Co.** | `cairn-courier` | Kurir *last-mile* grup + 3PL eksternal; kapasitas driver harian & audit **On-Time SLA** |
| **Banking** | **Sterling & Vale Bank** | `sterling-vale` | Merchant acquiring (MDR grup) + pinjaman UKM (*Prime / Standard / Subprime*) & **NPL** |

---

## 4. Arsitektur & Kausalitas Ekonomi Antar-Perusahaan

```mermaid
flowchart TD
  POOL["Shared Customer Pool (300 Pelanggan)"] --> COFFEE["Sektor Coffee (Alder, Birch, Rowan)"]
  POOL --> DINING["Sektor Restaurant (Hearth & Sage, Bramble & Bowl)"]
  POOL --> APPAREL["Sektor Clothing (Linen & Loom, Wren & Stitch)"]

  COFFEE -->|"Order Delivery"| CAIRN["Cairn Courier Co. (Internal + Eksternal 3PL)"]
  DINING -->|"Order Delivery"| CAIRN
  APPAREL -->|"Order Delivery"| CAIRN
  CAIRN -->|"Keterlambatan SLA -> Penurunan CSAT & Afinitas"| COFFEE
  CAIRN -->|"Keterlambatan SLA -> Penurunan CSAT & Afinitas"| DINING
  CAIRN -->|"Keterlambatan SLA -> Penurunan CSAT & Afinitas"| APPAREL

  COFFEE -->|"Card MDR + Treasury"| BANK["Sterling & Vale Bank"]
  DINING -->|"Card MDR + Treasury"| BANK
  APPAREL -->|"Card MDR + Treasury"| BANK
  CAIRN -->|"Card MDR + Treasury"| BANK
  SME["Nasabah Eksternal (Deposito & Kredit UKM)"] <-->|"Bunga, Kolektibilitas, & NPL"| BANK

  BANK --> HOLDING["Hawthorne & Co. Holdings (P&L Konsolidasi)"]
  CAIRN -->|"Eliminasi 1:1 Biaya Kurir"| HOLDING
  BANK -->|"Eliminasi 1:1 Biaya MDR"| HOLDING
```

### Invarian Integritas Data & Keuangan
- **Zero Accounting Drift (`0.0000`):** Setiap perubahan kas dan persediaan harian cocok persis dengan Laba Bersih (`net_profit`) serta jurnal berimbang di `ledger_entries`.
- **Exact `1:1` Elimination (`0.0000` variance):** Pendapatan inter-company pada *Cairn Courier* dan *Sterling & Vale* sama persis dengan beban inter-company di seluruh toko pengirim.

---

## 5. Panduan Penggunaan Aplikasi

### A. Navigasi, Logo & Animasi Sidebar
- **Sidebar Direktori Sektor (Kiri):** Menampilkan lambang crest **Hawthorne & Co.** dan **logo khusus masing-masing dari 9 anak perusahaan** yang dikelompokkan berdasarkan 5 sektor.
- **Animasi Collapse / Expand:** Klik ikon panel (`Collapse sidebar` / `Open subsidiary directory`) di kiri atas untuk menutup atau membuka sidebar dengan animasi geser-lebar (`300ms` *cubic-bezier*) yang halus. Di perangkat seluler, menu laci (*mobile drawer*) juga menggunakan animasi buka/tutup serupa.
- **Tema Adaptif:** Memilih salah satu anak perusahaan otomatis mengganti palet warna UI, identitas header, label tab etalase (*Coffeehouse, Espresso Bar, Bistro, Boutique, Dispatch Hub, Banking Hall*), dan konteks analitik ke brand tersebut.

### B. Sistem Peran & Hak Akses (RBAC)
Portal dapat dijelajahi oleh publik secara *read-only*, sedangkan eksekusi simulasi dan perubahan parameter memerlukan login di `/login`:

| Peran (`Role`) | Hak Akses |
| :--- | :--- |
| **Public (Tanpa Login)** | Melihat Holding & seluruh Storefront, membaca Analytics & mengunduh 20 CSV, serta menjalankan query `SELECT`/`WITH` di **SQL Lab** |
| **`customer`** | Sama dengan publik + membuat simulasi transaksi langsung di etalase anak perusahaan |
| **`analyst`** | Sama dengan `customer` (fokus eksplorasi data, analitik, & SQL) |
| **`manager`** | Menyalakan/mematikan **Auto-Run**, mengatur kecepatan, menjalankan **Advance Days**, dan mengubah tuas harga/promo/staf/marketing |
| **`admin`** | Seluruh hak `manager` + **Reset Dataset** ke Day 0 dan mengelola peran user di tab **`TEAM & ROLES`** |

> **Catatan:** Pada instance baru/kosong, akun pertama yang mendaftar di `/login` otomatis mendapat peran `admin`.

### C. Panduan 5 Tab Halaman Utama
Baik di level Holding (`/`) maupun masing-masing anak perusahaan (`/brands/[slug]`), navigasi atas terdiri dari 5 halaman inti:

1. **Holding / Storefront (`/` & `/brands/[slug]`):**
   - Di level Holding: memantau metrik konsolidasi grup, jembatan eliminasi (*Elimination Bridge*), kesehatan kurir & bank, serta performa ringkas 9 anak perusahaan.
   - Di level Anak Perusahaan: melihat **Digital Twin** operasional (meja kafe/bistro, stok ukuran baju, antrean dispatch kurir, atau portofolio kredit bank) + fitur input transaksi uji coba (*Counter Ticket / POS*).
2. **Operations (`/ops` & `/brands/[slug]/ops`):**
   - Kontrol mesin simulasi (Auto-Run, Speed, Advance Days, Reset).
   - Di level Holding `/ops`: dilengkapi **matriks 9 toggle Auto-Run per perusahaan** (`ENABLE ALL 9` / `PAUSE ALL` atau per entitas), editor tuas 9 perusahaan, tabel *Market Share Battle*, serta audit rekonsiliasi.
   - Di level Anak Perusahaan `/brands/[slug]/ops`: dilengkapi **8 tab horizontal carousel** yang disesuaikan per sektor (`Transactions / Shipments / Bank Ledger`, `Inventory & BOM / Size Matrix / Fleet & SLA / Loan Book`, `Supply & Waste / Restock & Returns / Routes & Late / Underwriting & Loss`, `Marketing / 3PL Growth / Acquiring & Fees`, `Events & OpEx`, `Customers / Senders / Borrowers`, `Daily P&L`, dan `Team & Roles` tepat di sebelah kanan `Daily P&L`).
3. **Decisions (`/decisions` & `/brands/[slug]/decisions`):**
   - Mencatat perubahan kebijakan bisnis (*Price Multiplier*, *Promo Discount %*, *Staff / Drivers*, *Daily Marketing Budget* + catatan rasional) dan langsung membandingkan metrik **5 hari sebelum vs. 5 hari sesudah** beserta dampaknya terhadap brand saudara.
4. **Analytics (`/analytics` & `/brands/[slug]/analytics`):**
   - Dasbor BI interaktif dengan filter lingkup (Consolidated / per Sektor / per Brand), tren P&L harian, analisis kanibalisasi, dan tombol unduh **20 CSV Star Schema**.
5. **SQL Lab (`/sql-lab` & `/brands/[slug]/sql-lab`):**
   - Konsol query PostgreSQL *read-only* langsung ke database Neon (maksimal 200 baris per kueri, batas waktu 4 detik, dilengkapi *Schema Explorer* 1-klik preview & tombol unduh hasil ke CSV).

### D. Cara Mengoperasikan Mesin Simulasi (`/ops` & `/brands/[slug]/ops`)

1. **Mode Auto-Run (Tick-on-Visit ala Alder & Roast):**
   - Aktifkan **`START AUTO ALL`** di Holding `/ops` atau sakelar masing-masing anak perusahaan di matriks 9-toggle (atau tombol **`START AUTO`** di halaman `/brands/[slug]/ops`).
   - Pilih kecepatan: **`1× (5m/day)`**, **`4× (75s/day)`**, atau **`12× (25s/day)`**. Selama ada halaman portal yang terbuka, mesin akan otomatis memajukan 1 hari simulasi sesuai interval kecepatan.
   - **Keamanan Lintas Sektor:** Jika *Cairn Courier* di-pause sementara toko aktif, pesanan otomatis dialihkan ke *walk-in* tanpa memutus akuntansi; jika *Sterling & Vale* di-pause, pembayaran diselesaikan langsung (*direct settlement*) dengan **`0.0000` drift**.
2. **Advance Days Manual & Custom (`+1 Day` dan `1–365` Hari):**
   - Klik **`+1 DAY`** untuk maju 1 hari dengan cepat.
   - Gunakan kotak **Custom Days Stepper (`-` `[ 7 ]` `+ DAYS | Advance`)**: ketik jumlah hari berapa pun antara **`1` hingga `365`** (atau tekan tombol `-`/`+`, tombol panah `↑`/`↓`, dan `Shift + ↑/↓` untuk loncatan `±5`), lalu tekan `Enter` atau klik **`Advance`**.
   - Untuk loncatan lebih dari 7 hari (misalnya `30` atau `60` hari sekaligus), antarmuka otomatis membagi eksekusi menjadi batch **7 hari secara berurutan** sambil menampilkan progres (`Simulating 14/30D`) agar aman dari timeout serverless.
3. **Reset Dataset (Khusus `admin`):**
   - Masukkan angka *seed* deterministik (default `20260101`) di sebelah tombol **`RESET`**, lalu klik **`RESET`** dan konfirmasi dialog. Seluruh transaksi, jurnal, inventaris, pinjaman, dan P&L dari 9 perusahaan akan dikembalikan bersih ke **Day 0 (`2026-01-01`)** untuk memulai eksperimen baru.

---

## 6. Jangan Lakukan Ini (Agar Backend Tidak Bermasalah)

> [!CAUTION]
> Backend berjalan di atas **Vercel Serverless (`maxDuration = 60` detik)** dan **Neon PostgreSQL** dengan transaksi terkunci (`SELECT ... FOR UPDATE` pada `sim_global_clock`). Hindari hal-hal berikut agar tidak memicu *lock contention*, timeout, atau kerusakan integritas data:

### A. Simulasi & Concurrency
1. **Jangan menjalankan `Reset Dataset` saat `Auto-Run` aktif atau ada proses `Advance Days` berjalan.**
   `resetHoldingDataset` melakukan `TRUNCATE TABLE ... RESTART IDENTITY CASCADE` pada 18 tabel operasional sekaligus. Selalu klik **`PAUSE ALL`** terlebih dahulu dan tunggu proses simulasi selesai agar tidak bentrok dengan lock `sim_global_clock`.
2. **Jangan menjalankan `Advance Days` bersamaan dari banyak tab/browser atau men-spam `/api/ops/sim` dengan request paralel.**
   Setiap simulasi mengunci `sim_global_clock (id = 1) FOR UPDATE` dengan connection pool terbatas (`max: 3` per instance serverless). Request paralel berisiko menyebabkan antrean lock, timeout 60 detik, atau kehabisan slot koneksi Neon.
3. **Jangan menutup tab atau melakukan refresh paksa saat Custom `Advance Days` jangka panjang (`> 7` hari, misalnya `30` atau `60` hari) sedang berjalan.**
   Frontend membagi eksekusi menjadi batch berurutan per 7 hari agar aman dari timeout. Menutup tab di tengah jalan menghentikan sisa batch (meski batch yang sudah selesai tetap tersimpan aman secara atomik).
4. **Jangan membiarkan `Auto-Run` (terutama kecepatan `12×` / 25 detik per hari) menyala terus-menerus tanpa pengawasan.**
   Selama halaman portal terbuka, `/api/ops/tick` terus menulis ratusan baris transaksi & jurnal setiap 25 detik sehingga cepat menghabiskan kuota compute/storage Neon. Selalu klik **`PAUSE ALL`** saat tidak sedang memantau.

### B. Integritas Database & Akuntansi
5. **Jangan mengedit angka tabel operasional (`daily_business_pnl`, `ledger_entries`, `businesses.cash_balance`, `bank_accounts`) atau mengubah definisi SQL view secara manual di Neon Console.**
   Perubahan manual merusak invarian **`0.0000` accounting drift**, mengacaukan eliminasi inter-company `1:1`, dan berpotensi memicu error di halaman `/analytics` maupun `/ops`.
6. **Jangan menekan tombol `RESET` sebelum mengunduh dataset CSV yang dibutuhkan.**
   Aksi reset menghapus seluruh histori transaksi, P&L, pinjaman, dan log keputusan dari ke-9 perusahaan kembali ke **Day 0** secara permanen (hanya data akun `users` dan katalog statis yang dipertahankan).
7. **Jangan menjalankan kueri *Cartesian join* atau full-table scan berat tanpa `LIMIT` di `/sql-lab`.**
   Fungsi `exec_readonly_sql` membatasi eksekusi maksimal **4 detik** dan **200 baris**; kueri yang terlalu berat akan dihentikan karena timeout dan membebani CPU Neon.

### C. Akses, Role & Environment
8. **Jangan menurunkan `role` akun `admin` terakhir menjadi `manager` / `analyst` / `customer`.**
   Tab `TEAM & ROLES` dan tombol `Reset Dataset` hanya terbuka untuk `admin`. Menurunkan satu-satunya akun `admin` akan mengunci akses pengelolaan peran dari UI.
9. **Jangan pernah meng-commit atau membagikan `.env.local`, `.neon`, `.vercel`, atau menukar `DATABASE_URL` dengan proyek *Alder & Roast* (`coffee-shop-sim` di Supabase).**
   Proyek ini wajib terhubung ke database **Neon PostgreSQL** miliknya sendiri agar migrasi `001..009` dan seluruh view konsolidasi tetap selaras.
10. **Jangan mengirim parameter ekstrem di luar batas wajar langsung lewat API mentah.**
    Gunakan batas yang sudah dikalibrasi oleh engine & UI (`price_multiplier` `0.5–2.0`, `promo` `0–50%`, `staff` `1–25`, `marketing` `0–500`, serta `days` maksimal `14` per HTTP call—atau gunakan UI stepper hingga `365` hari yang otomatis dipecah per 7 hari).

---

## 7. Panduan Data Warehouse & 20 Star Schema CSV Exports

Seluruh dataset siap pakai untuk **Power BI, Tableau, Looker Studio, Python (pandas), atau Google Sheets** dapat diunduh langsung dari halaman `/analytics` atau melalui endpoint `/api/analytics/export?table=<nama_tabel>` (opsional tambah `&slug=<slug_brand>`):

- **5 Tabel Dimensi (`Dimensions`):**
  `dim_business`, `dim_sector`, `dim_date`, `dim_customer`, `dim_product`
- **6 Tabel Fakta (`Facts`):**
  `fact_holding_daily_pnl`, `fact_intercompany_eliminations`, `fact_orders_header`, `fact_shipments_sla`, `fact_bank_underwriting`, `fact_bank_transactions`
- **9 View Diagnostik (`Diagnostic Views`):**
  `v_holding_consolidated_daily`, `v_holding_accounting_reconciliation`, `v_market_share_daily`, `v_cannibalization_matrix`, `v_courier_sla_customer_impact`, `v_fnb_inventory_waste`, `v_clothing_size_performance`, `v_bank_credit_risk_cohorts`, `v_bank_credit_lifecycle`

---

## 8. Contoh Query SQL untuk Dicoba di `/sql-lab`

Salin salah satu query PostgreSQL berikut ke https://hawthorne-holding-sim.vercel.app/sql-lab:

### 1. Audit Konsolidasi Harian, Eliminasi Inter-Company & Drift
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

### 2. Perbandingan Pangsa Pasar Harian (Coffee, Restaurant & Clothing)
```sql
SELECT
  sim_day,
  sector,
  brand_name,
  orders_count,
  net_revenue,
  sector_revenue_share_pct
FROM v_market_share_daily
WHERE sim_day = (SELECT MAX(sim_day) FROM v_market_share_daily)
ORDER BY sector, net_revenue DESC;
```

### 3. Dampak Keterlambatan Cairn Courier terhadap Kepuasan Pelanggan (CSAT)
```sql
SELECT
  sender_slug,
  COUNT(*) AS total_shipments,
  SUM(CASE WHEN is_late THEN 1 ELSE 0 END) AS late_shipments,
  ROUND(100.0 * AVG(CASE WHEN is_late THEN 0 ELSE 1 END), 2) AS on_time_pct,
  ROUND(AVG(actual_min), 2) AS avg_delivery_min,
  ROUND(AVG(order_csat), 2) AS avg_csat
FROM fact_shipments_sla
GROUP BY sender_slug
ORDER BY total_shipments DESC;
```

### 4. Analisis Risiko Kredit & NPL Cohort — Sterling & Vale Bank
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

---

## 9. Tech Stack & Pengembangan Lokal

- **Frontend & Serverless API:** Next.js 16 (App Router, Turbopack), React 19, TypeScript 5, Tailwind CSS v4, Lucide Icons, di-host di **Vercel**.
- **Database & Simulation Engine:** **Neon PostgreSQL 18** (`@neondatabase/serverless` + `pg`) dengan skema migrasi `001` sampai `009`.

```bash
npm install
neon deploy               # Membuat database Neon & menarik DATABASE_URL ke .env.local
npm run db:migrate        # Menjalankan migrasi 001..009
npm run db:seed           # Mengisi 9 anak perusahaan, katalog, buku bank, & 300 pelanggan
npm run sim:portfolio60   # (Opsional) Simulasi cepat portofolio 60 hari + 3 eksperimen
npm run analytics:export  # (Opsional) Ekspor 20 CSV Star Schema ke analytics/exports/
npm run dev               # Menjalankan server lokal di http://localhost:3000
```
