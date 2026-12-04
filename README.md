# Hawthorne & Co. Holdings — Multi-Sector Digital Twin & Analytics Warehouse

An end-to-end **Consolidated Enterprise Business Simulator & BI Data Warehouse** spanning **1 Holding Company + 9 Operating Subsidiaries across 5 Sectors** (Specialty Coffee, Dining, Apparel, Last-Mile Logistics, and Commercial Banking), built on **Next.js 16 + Neon PostgreSQL 18 + Vercel**.

> **Sibling Standalone Showcase:** Looking for the single-entity flagship storefront & simulation sandbox? See [**Alder & Roast Coffee Co.**](https://alder-roast-coffee-sim.vercel.app) (kept independent as a clean standalone product).

---

## Live Production Portal

- **Web App & Holding Command Center:** https://hawthorne-holding-sim.vercel.app
- **Public Read-Only SQL Sandbox:** https://hawthorne-holding-sim.vercel.app/sql-lab
- **Star Schema CSV Export Pack:** [`analytics/exports/`](./analytics/exports) (20 Power BI & Google Sheets-ready CSV files)

---

## Architecture & Inter-Company Causality

Unlike isolated mock datasets, every entity inside **Hawthorne & Co. Holdings** shares market pools, logistics infrastructure, and banking rails inside a single multi-tenant Neon Postgres database:

```mermaid
flowchart TD
  POOL["Shared Customer Pool (300 Customers)"] --> COFFEE["Coffee Sector: Alder & Roast, Birch & Steam, Rowan Espresso House"]
  POOL --> DINING["Restaurant Sector: Hearth & Sage Bistro, Bramble & Bowl Kitchen"]
  POOL --> APPAREL["Apparel Sector: Linen & Loom Goods, Wren & Stitch Atelier"]

  COFFEE -->|"channel = delivery"| CAIRN["Cairn Courier Co. (Internal + External 3PL)"]
  DINING -->|"channel = delivery"| CAIRN
  APPAREL -->|"channel = delivery"| CAIRN
  CAIRN -->|"Late SLA Penalty -> CSAT & Affinity Decay"| COFFEE
  CAIRN -->|"Late SLA Penalty -> CSAT & Affinity Decay"| DINING
  CAIRN -->|"Late SLA Penalty -> CSAT & Affinity Decay"| APPAREL

  COFFEE -->|"Card MDR + Treasury"| BANK["Sterling & Vale Bank"]
  DINING -->|"Card MDR + Treasury"| BANK
  APPAREL -->|"Card MDR + Treasury"| BANK
  CAIRN -->|"Card MDR + Treasury"| BANK
  SME["External Retail Deposits & SME Loans (Prime / Standard / Subprime)"] <-->|"Interest, Delinquency & NPL"| BANK

  BANK --> HOLDING["Hawthorne & Co. Holdings (Consolidated P&L)"]
  CAIRN -->|"1:1 Courier Elimination"| HOLDING
  BANK -->|"1:1 MDR Elimination"| HOLDING
```

### Financial & Data Integrity Invariants
- **540 / 540 Ledger-to-Cash Reconciliation (`0.0000 drift`):** Every `(business_id, sim_day)` posts balanced double-entry journals (`ledger_entries`) reconciled to cash and inventory asset changes.
- **Exact `1:1` Double Inter-Company Elimination (`0.0000 variance`):** Internal courier fees (`Cairn Courier`) and card acquiring MDR fees (`Sterling & Vale Bank`) eliminate cleanly between Standalone and Consolidated P&L.

---

## 60-Day Simulation Results & Case Study Findings

Simulated over **60 consecutive business days (`2026-01-01` to `2026-03-02`)**: a **30-day baseline** followed by **3 controlled cross-sector management experiments at Day 30** and a **30-day post-intervention evaluation window**.

### Consolidated Holding Summary (Days 1–60)
| Metric | 60-Day Value |
| :--- | ---: |
| **Total Subsidiary Activity Rows** | **56,238** |
| **Standalone Net Revenue** | **$866,029.19** |
| **Inter-Company Eliminations** | **-$49,794.21** |
| **Consolidated Net Revenue** | **$816,235.00** |
| **Consolidated Net Profit** | **-$55,499.46** |
| **Reconciled Entity-Days (`v_holding_accounting_reconciliation`)** | **540 / 540 (`0.0000` max drift & imbalance)** |
| **Inter-Company Elimination Variance** | **$0.0000** |

### Subsidiary Performance Breakdown (60 Days)
| Entity | Sector | 60d Volume | 60d Net Revenue | 60d Net Profit | Ending Cash |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **Hearth & Sage Bistro** (`hearth-sage`) | Restaurant | 8,693 orders | $224,865.00 | **+$55,215.75** | $130,053.65 |
| **Bramble & Bowl Kitchen** (`bramble-bowl`) | Restaurant | 8,170 orders | $135,536.50 | **+$15,940.83** | $57,871.04 |
| **Wren & Stitch Atelier** (`wren-stitch`) | Clothing | 1,009 orders | $133,131.00 | **+$253.64** | $70,512.14 |
| **Rowan Espresso House** (`rowan-house`) | Coffee | 8,825 orders | $93,409.25 | **+$5,816.16** | $64,106.41 |
| **Cairn Courier Co.** (`cairn-courier`) | Logistics | 12,997 parcels | $74,871.48 | **+$6,158.90** | $56,158.90 |
| **Linen & Loom Goods** (`linen-loom`) | Clothing | 912 orders | $71,160.20 | -$17,491.18 | $54,408.32 |
| **Alder & Roast Coffee Co.** (`alder-roast`) | Coffee | 7,393 orders | $62,971.65 | -$11,047.74 | $33,984.16 |
| **Birch & Steam Coffee** (`birch-steam`) | Coffee | 7,030 orders | $40,018.71 | -$23,217.80 | $9,198.64 |
| **Sterling & Vale Bank** (`sterling-vale`) | Banking | 1,209 ledger tx | $30,065.39 | -$87,128.03 | $162,871.97 |

### Key Analytical Findings from the 3 Experiments (Days 1–30 vs. Days 31–60)

1. **Commuter Coffee Repricing & Lean Staffing (`birch-steam`):**
   - Increasing price multiplier (`1.00x -> 1.15x`), launching a targeted 10% promo, and right-sizing floor staff (`4 -> 3`) narrowed Birch & Steam's daily loss by **35.5%** (`-$470.59/day` to `-$303.33/day`) while **Alder & Roast** (`-$186.09 -> -$182.17/day`) and **Rowan Espresso House** (`+$82.46 -> +$111.41/day`) continued growing.
2. **Apparel Margin vs. Cross-Brand Cannibalization (`linen-loom` vs. `wren-stitch`):**
   - Cutting store staffing (`3 -> 2`) plus a 10% promo and higher marketing spend at **Linen & Loom** halved daily losses (`-$386.14/day -> -$196.90/day`), while cannibalizing sister apparel brand **Wren & Stitch Atelier** (`+$18.30/day -> -$9.85/day`).
3. **Fleet Capacity Investment Protected Delivery SLA (`cairn-courier`):**
   - Expanding active drivers from `12 -> 15` lifted Cairn Courier's average **On-Time SLA** from **`90.28%`** (`6,482` parcels in Days 1–30) to **`96.18%`** (`6,515` parcels in Days 31–60) and increased daily profit by **+19.1%** (`+$93.70/day -> +$111.60/day`).
4. **Commercial Banking Credit Risk Diagnostics (`sterling-vale` Day 60):**
   - Total Deposits reached **$2,217,589.07** against **$1,073,847.32** SME Loans (**48.42% LDR**, **3.40% NIM**), with **44.47% Fee Income Share** from group MDR.
   - Portfolio **NPL Ratio escalated from `5.45%` (Day 30) to `9.87%` (Day 60)** (`$105,986.11` non-performing), driven **100% by the `Subprime` cohort (`54.51%` NPL rate, 2/4 loans)** vs. **`0.00%` NPL** across both `Prime` ($548,989.49) and `Standard` ($330,430.39).

---

## Application Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Holding Command Center — Consolidated P&L, Elimination Bridge, SLA, Banking Ratios, & 9 Subsidiary Cards |
| `/brands/[slug]` | Sector-adaptive Subsidiary Portals (POS storefront, FIFO inventory, `S/M/L/XL` lookbook, Cairn dispatch log, Sterling credit cohorts) |
| `/ops` | Operations Control — Advance simulated days (`+1d`/`+7d`), adjust subsidiary levers (`manager`/`admin`), reconciliation audit |
| `/decisions` | Management Decisions — 5-day Before/After KPI evaluation & cross-brand sister-entity spillover matrix |
| `/analytics` | BI Dashboard — Consolidated/Sector/Brand slicing, daily trajectory, cannibalization matrix, & 14 CSV downloads |
| `/sql-lab` | Public Read-Only PostgreSQL Sandbox — Direct `SELECT`/`WITH` editor (200-row cap, 4s timeout) + schema explorer |
| `/login` | PostgreSQL Session Auth (`scrypt` + HTTP-only cookies); first registered user auto-assigned `admin` |

---

## Star Schema Warehouse (`analytics/exports/`)

All 14 dimensions, facts, and analytical views can be exported directly from `/analytics` or via CLI (`npm run analytics:export`):
- **Dimensions:** `dim_business`, `dim_sector`, `dim_date`, `dim_customer`, `dim_product`
- **Facts:** `fact_holding_daily_pnl` (540 rows), `fact_intercompany_eliminations` (1,020 rows)
- **Diagnostic Views:** `v_holding_consolidated_daily`, `v_market_share_daily`, `v_cannibalization_matrix`, `v_courier_sla_customer_impact`, `v_bank_credit_risk_cohorts`, `v_clothing_size_performance`, `v_holding_accounting_reconciliation`

---

## Local Development

```bash
npm install
neon deploy            # provisions Postgres & pulls DATABASE_URL into .env.local
npm run db:migrate     # applies migrations 001..007
npm run db:seed        # seeds 9 subsidiaries, catalogs, bank book, & 300 customer pool
npm run sim:portfolio60
npm run analytics:export
npm run dev
```
