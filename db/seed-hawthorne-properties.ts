import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function simDayToDate(simDay: number): string {
  const base = Date.UTC(2026, 0, 1);
  return new Date(base + simDay * 86400000).toISOString().slice(0, 10);
}

function createPrng(seed: number, day: number) {
  let state = (seed ^ Math.imul(day + 1, 2654435761)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PropertySeedSpec {
  code: string;
  name: string;
  division: "commercial" | "development" | "residential";
  category:
    | "office_building"
    | "shopping_center"
    | "retail_space"
    | "commercial_complex"
    | "industrial_warehouse"
    | "apartment"
    | "residential_complex"
    | "townhouse"
    | "land_parcel";
  location: string;
  acquisitionDay: number;
  acquisitionCost: number;
  landValue: number;
  buildingCostBasis: number;
  estimatedMarketValue: number;
  usefulLifeYears: number;
  totalUnits: number;
  occupiedUnits: number;
  rentableSqm: number;
  baseMonthlyRentPerUnit: number;
  serviceChargePerUnit: number;
  monthlyParkingIncome: number;
  monthlyOpexBudget: number;
  notes: string;
}

const INITIAL_PROPERTIES: PropertySeedSpec[] = [
  {
    code: "HPG-COM-01",
    name: "Hawthorne Central Tower",
    division: "commercial",
    category: "office_building",
    location: "Downtown Financial Core",
    acquisitionDay: 15,
    acquisitionCost: 2800000,
    landValue: 700000,
    buildingCostBasis: 2100000,
    estimatedMarketValue: 3020000,
    usefulLifeYears: 30,
    totalUnits: 24,
    occupiedUnits: 21,
    rentableSqm: 4800,
    baseMonthlyRentPerUnit: 1650,
    serviceChargePerUnit: 220,
    monthlyParkingIncome: 2400,
    monthlyOpexBudget: 14800,
    notes: "Flagship Grade-A multi-tenant office tower (simulated initial asset).",
  },
  {
    code: "HPG-COM-02",
    name: "Sterling Business Plaza",
    division: "commercial",
    category: "commercial_complex",
    location: "Midtown Corporate Corridor",
    acquisitionDay: 30,
    acquisitionCost: 2100000,
    landValue: 525000,
    buildingCostBasis: 1575000,
    estimatedMarketValue: 2250000,
    usefulLifeYears: 30,
    totalUnits: 16,
    occupiedUnits: 15,
    rentableSqm: 3400,
    baseMonthlyRentPerUnit: 1750,
    serviceChargePerUnit: 240,
    monthlyParkingIncome: 1800,
    monthlyOpexBudget: 11200,
    notes: "Long-term corporate suite complex anchored by institutional tenants (simulated).",
  },
  {
    code: "HPG-RES-01",
    name: "Hawthorne Residences",
    division: "residential",
    category: "apartment",
    location: "Riverfront District",
    acquisitionDay: 45,
    acquisitionCost: 1650000,
    landValue: 330000,
    buildingCostBasis: 1320000,
    estimatedMarketValue: 1780000,
    usefulLifeYears: 30,
    totalUnits: 32,
    occupiedUnits: 28,
    rentableSqm: 2850,
    baseMonthlyRentPerUnit: 780,
    serviceChargePerUnit: 75,
    monthlyParkingIncome: 950,
    monthlyOpexBudget: 8400,
    notes: "Urban residential apartment tower targeting professionals & commuters (simulated).",
  },
  {
    code: "HPG-IND-01",
    name: "Hawthorne Industrial Park",
    division: "commercial",
    category: "industrial_warehouse",
    location: "Eastside Logistics Belt",
    acquisitionDay: 60,
    acquisitionCost: 1150000,
    landValue: 345000,
    buildingCostBasis: 805000,
    estimatedMarketValue: 1240000,
    usefulLifeYears: 25,
    totalUnits: 8,
    occupiedUnits: 7,
    rentableSqm: 5200,
    baseMonthlyRentPerUnit: 2250,
    serviceChargePerUnit: 180,
    monthlyParkingIncome: 600,
    monthlyOpexBudget: 5600,
    notes: "Cross-dock warehouse park serving third-party distributors & Cairn Courier expansion.",
  },
  {
    code: "HPG-RET-01",
    name: "Hawthorne Retail Square",
    division: "commercial",
    category: "shopping_center",
    location: "Hawthorne Promenade",
    acquisitionDay: 75,
    acquisitionCost: 1100000,
    landValue: 275000,
    buildingCostBasis: 825000,
    estimatedMarketValue: 1160000,
    usefulLifeYears: 30,
    totalUnits: 14,
    occupiedUnits: 11,
    rentableSqm: 2400,
    baseMonthlyRentPerUnit: 1280,
    serviceChargePerUnit: 190,
    monthlyParkingIncome: 1100,
    monthlyOpexBudget: 6900,
    notes: "Neighborhood retail & dining promenade with footfall parking revenue (simulated).",
  },
];

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query("BEGIN");

    const clockRes = await client.query<{
      current_sim_day: number;
      sim_date: string;
    }>(`SELECT current_sim_day, sim_date::text AS sim_date FROM sim_global_clock WHERE id = 1`);
    const clock = clockRes.rows[0];
    if (!clock) {
      throw new Error("sim_global_clock row id=1 missing.");
    }
    const currentDay = clock.current_sim_day; // 366

    const bankRes = await client.query<{ id: number }>(
      `SELECT id FROM businesses WHERE slug = 'sterling-vale' LIMIT 1`
    );
    const cairnRes = await client.query<{ id: number }>(
      `SELECT id FROM businesses WHERE slug = 'cairn-courier' LIMIT 1`
    );
    const branchRes = await client.query<{ id: number }>(
      `SELECT id FROM bank_branches WHERE branch_code = 'BR-MAIN' LIMIT 1`
    );

    const bankId = bankRes.rows[0]?.id;
    const cairnId = cairnRes.rows[0]?.id;
    const mainBranchId = branchRes.rows[0]?.id ?? null;
    if (!bankId || !cairnId) {
      throw new Error("sterling-vale or cairn-courier missing.");
    }

    // 1. Idempotently check if hawthorne-properties is already seeded with properties + 60d P&L
    const existingBiz = await client.query<{ id: number }>(
      `SELECT id FROM businesses WHERE slug = 'hawthorne-properties' LIMIT 1`
    );

    let propBizId: number;
    if (existingBiz.rows.length > 0) {
      propBizId = existingBiz.rows[0].id;
      const existingPnl = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM daily_business_pnl WHERE business_id = $1`,
        [propBizId]
      );
      if ((existingPnl.rows[0]?.cnt ?? 0) >= 60) {
        console.log(
          `[skip] hawthorne-properties (id=${propBizId}) already seeded with ${existingPnl.rows[0].cnt} P&L days.`
        );
        await client.query("COMMIT");
        return;
      }
    } else {
      const insBiz = await client.query<{ id: number }>(
        `
        INSERT INTO businesses (
          slug, brand_name, sector, sub_sector, tagline,
          theme_config, hourly_profile, status, current_sim_day,
          opening_cash, cash_balance, credit_limit, seed, is_auto_running
        )
        VALUES (
          'hawthorne-properties',
          'Hawthorne Properties Group',
          'real_estate',
          'Commercial, Development & Residential Real Estate',
          'Institutional real estate ownership, urban development, and active commercial leasing.',
          '{"accent":"#263B35","secondary":"#B08D57","palette":"forest_stone"}'::jsonb,
          '{"open":8,"close":18}'::jsonb,
          'active',
          $1,
          820000.0000,
          820000.0000,
          2500000.0000,
          20261010,
          false
        )
        RETURNING id
        `,
        [currentDay]
      );
      propBizId = insBiz.rows[0].id;
    }

    // Ensure operating params
    await client.query(
      `
      INSERT INTO business_operating_params (
        business_id, price_multiplier, promo_discount_pct, staff_per_shift,
        hourly_wage, daily_marketing_budget, daily_rent_overhead,
        delivery_fee_charged, mdr_rate, open_hour, close_hour,
        rent_rate_multiplier, sale_price_multiplier, lease_incentive_pct,
        daily_maintenance_budget, daily_facility_budget, daily_security_budget,
        occupancy_strategy
      )
      VALUES (
        $1, 1.0000, 0.00, 8,
        34.00, 140.00, 380.00,
        0.00, 0.0120, 8, 18,
        1.0000, 1.0000, 0.00,
        450.00, 320.00, 220.00,
        'balanced'
      )
      ON CONFLICT (business_id) DO NOTHING
      `,
      [propBizId]
    );

    // Seed property service/unit SKUs in shared catalog
    const productSkus = [
      ["PRP-COM-01", "Commercial Office Suite Lease", "Commercial Leasing", 1680.0, 420.0],
      ["PRP-RET-02", "Retail Promenade Inline Lease", "Retail Leasing", 1280.0, 310.0],
      ["PRP-IND-03", "Logistics Warehouse Bay Lease", "Industrial Leasing", 2250.0, 520.0],
      ["PRP-RES-04", "Riverfront Apartment Residence", "Residential Leasing", 780.0, 210.0],
      ["PRP-MGT-05", "Integrated Property & Facility Advisory", "Property Management", 950.0, 260.0],
    ] as const;

    for (const [sku, name, cat, price, cost] of productSkus) {
      await client.query(
        `
        INSERT INTO products (business_id, sku, name, category, base_price, unit_cost, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, true)
        ON CONFLICT (sku) DO NOTHING
        `,
        [propBizId, sku, name, cat, price, cost]
      );
    }

    // 2. Insert 5 Starting Properties
    const propIdByCode = new Map<string, number>();
    const dailyDeprByCode = new Map<string, number>();
    let openingAccumDepr = 0;

    for (const spec of INITIAL_PROPERTIES) {
      const dailyDepr = round2(spec.buildingCostBasis / (spec.usefulLifeYears * 365));
      dailyDeprByCode.set(spec.code, dailyDepr);
      const accumAt306 = round2((306 - spec.acquisitionDay) * dailyDepr);
      openingAccumDepr = round2(openingAccumDepr + accumAt306);
      const bookAt306 = round2(spec.acquisitionCost - accumAt306);

      const res = await client.query<{ id: number }>(
        `
        INSERT INTO properties (
          business_id, property_code, property_name, division, property_category,
          location, acquisition_day, acquisition_date, acquisition_cost,
          land_value, building_cost_basis, accumulated_depreciation, current_book_value,
          estimated_market_value, useful_life_years, total_units, occupied_units,
          for_sale_units, sold_units, rentable_sqm, base_monthly_rent_per_unit,
          service_charge_per_unit, monthly_parking_income, monthly_opex_budget,
          asking_sale_price_per_unit, listing_status, status, is_simulated_assumption, notes
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8::date, $9,
          $10, $11, $12, $13,
          $14, $15, $16, $17,
          0, 0, $18, $19,
          $20, $21, $22,
          0, 'leased', 'active', true, $23
        )
        ON CONFLICT (property_code) DO UPDATE SET property_name = EXCLUDED.property_name
        RETURNING id
        `,
        [
          propBizId,
          spec.code,
          spec.name,
          spec.division,
          spec.category,
          spec.location,
          spec.acquisitionDay,
          simDayToDate(spec.acquisitionDay),
          spec.acquisitionCost,
          spec.landValue,
          spec.buildingCostBasis,
          accumAt306,
          bookAt306,
          spec.estimatedMarketValue,
          spec.usefulLifeYears,
          spec.totalUnits,
          spec.occupiedUnits,
          spec.rentableSqm,
          spec.baseMonthlyRentPerUnit,
          spec.serviceChargePerUnit,
          spec.monthlyParkingIncome,
          spec.monthlyOpexBudget,
          spec.notes,
        ]
      );
      propIdByCode.set(spec.code, res.rows[0].id);
    }

    // 3. Seed 4 Available Market Acquisition Listings
    const marketListings = [
      ["MKT-OFF-01", "Willamette Commerce Center", "commercial", "office_building", "Pearl Tech District", 1950000, 28, 18, 3600, 1580, 9800, 7.3],
      ["MKT-LND-02", "Northport Development Parcel", "development", "land_parcel", "North Harbor Waterfront", 640000, 100, 1, 6200, 0, 1100, 0.0],
      ["MKT-RES-03", "Cedarview Terrace Apartments", "residential", "residential_complex", "Cedar Hills", 1420000, 22, 24, 2350, 820, 6900, 7.6],
      ["MKT-IND-04", "Columbia Cross-Dock Depot", "commercial", "industrial_warehouse", "Airport Freight Zone", 1280000, 32, 10, 5800, 2150, 5400, 8.1],
    ] as const;

    for (const [code, name, div, cat, loc, price, landPct, units, sqm, rentU, opex, cap] of marketListings) {
      await client.query(
        `
        INSERT INTO property_acquisition_market (
          listing_code, property_name, division, property_category, location,
          asking_price, land_share_pct, total_units, rentable_sqm,
          est_monthly_rent_per_unit, est_monthly_opex, est_cap_rate_pct, is_available
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true)
        ON CONFLICT (listing_code) DO NOTHING
        `,
        [code, name, div, cat, loc, price, landPct, units, sqm, rentU, opex, cap]
      );
    }

    // 4. Seed 10 Tenants & Active Leases (including pending Cairn Courier optional lease starting Day 367)
    const tenantSpecs = [
      ["TEN-CORP-01", "Cascadia Financial Partners", "corporate", "Wealth Advisory", null, "AAA", 0.995, "leasing@cascadiafp.example"],
      ["TEN-CORP-02", "Northstar Cloud Systems", "corporate", "Enterprise Software", null, "AA", 0.985, "facilities@northstar.example"],
      ["TEN-CORP-03", "Willamette Legal Group", "corporate", "Corporate Law", null, "AA", 0.990, "ops@willamettelegal.example"],
      ["TEN-CORP-04", "Pacific Rim Diagnostics", "corporate", "Biotech", null, "A", 0.975, "admin@pacificdx.example"],
      ["TEN-IND-01", "Columbia Cold Distribution", "industrial", "Cold-Chain Freight", null, "A", 0.960, "hub@columbiacold.example"],
      ["TEN-IND-02", "Cascade Packaging Supply", "industrial", "Fulfillment & Packaging", null, "BBB", 0.920, "ap@cascadepack.example"],
      ["TEN-RET-01", "Alderwood Artisanal Market", "retail", "Specialty Grocer", null, "A", 0.965, "store@alderwood.example"],
      ["TEN-RET-02", "Solstice Optical & Design", "retail", "Specialty Retail", null, "BBB", 0.890, "billing@solstice.example"],
      ["TEN-RES-01", "Riverfront Corporate Housing Pool", "residential", "Residential Multi-Unit", null, "AA", 0.972, "housing@riverfront.example"],
      ["TEN-IC-01", "Cairn Courier Co.", "intercompany", "Holding Group Logistics", cairnId, "AAA", 1.000, "ops@cairn-courier.hawthorne.internal"],
    ] as const;

    const tenantIdByCode = new Map<string, number>();
    for (const [code, name, type, ind, linkedBizId, rating, rel, email] of tenantSpecs) {
      const res = await client.query<{ id: number }>(
        `
        INSERT INTO property_tenants (
          business_id, tenant_code, tenant_name, tenant_type, industry,
          linked_business_id, credit_rating, payment_reliability, contact_email
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
        ON CONFLICT (tenant_code) DO UPDATE SET tenant_name = EXCLUDED.tenant_name
        RETURNING id
        `,
        [propBizId, code, name, type, ind, linkedBizId, rating, rel, email]
      );
      tenantIdByCode.set(code, res.rows[0].id);
    }

    // Leases summing strictly to occupied_units for each property
    const leaseSpecs = [
      // HPG-COM-01: 21 occupied units (12 + 9 = 21)
      { code: "LSE-COM-101", propCode: "HPG-COM-01", tenantCode: "TEN-CORP-01", units: 12, mRent: 19800, mSvc: 2640, dep: 9000, start: 60, end: 790, dur: 24, ic: false, cp: null, arrears: 0, overdueDays: 0, status: "active" },
      { code: "LSE-COM-102", propCode: "HPG-COM-01", tenantCode: "TEN-CORP-02", units: 9, mRent: 14850, mSvc: 1980, dep: 7500, start: 120, end: 485, dur: 12, ic: false, cp: null, arrears: 420, overdueDays: 0, status: "active" },
      // HPG-COM-02: 15 occupied units (8 + 7 = 15)
      { code: "LSE-COM-201", propCode: "HPG-COM-02", tenantCode: "TEN-CORP-03", units: 8, mRent: 14000, mSvc: 1920, dep: 6500, start: 45, end: 775, dur: 24, ic: false, cp: null, arrears: 0, overdueDays: 0, status: "active" },
      { code: "LSE-COM-202", propCode: "HPG-COM-02", tenantCode: "TEN-CORP-04", units: 7, mRent: 12250, mSvc: 1680, dep: 5000, start: 150, end: 395, dur: 8, ic: false, cp: null, arrears: 0, overdueDays: 0, status: "expiring_soon" },
      // HPG-RES-01: 28 occupied units
      { code: "LSE-RES-301", propCode: "HPG-RES-01", tenantCode: "TEN-RES-01", units: 28, mRent: 21840, mSvc: 2100, dep: 4500, start: 90, end: 455, dur: 12, ic: false, cp: null, arrears: 310, overdueDays: 0, status: "active" },
      // HPG-IND-01: 7 occupied units (4 + 3 = 7) + 1 pending intercompany Cairn Courier lease Day 367+
      { code: "LSE-IND-401", propCode: "HPG-IND-01", tenantCode: "TEN-IND-01", units: 4, mRent: 9000, mSvc: 720, dep: 2500, start: 80, end: 810, dur: 24, ic: false, cp: null, arrears: 0, overdueDays: 0, status: "active" },
      { code: "LSE-IND-402", propCode: "HPG-IND-01", tenantCode: "TEN-IND-02", units: 3, mRent: 6750, mSvc: 540, dep: 2000, start: 180, end: 545, dur: 12, ic: false, cp: null, arrears: 1850, overdueDays: 14, status: "active" },
      { code: "LSE-IND-IC-403", propCode: "HPG-IND-01", tenantCode: "TEN-IC-01", units: 1, mRent: 3300, mSvc: 180, dep: 0, start: 367, end: 732, dur: 12, ic: true, cp: cairnId, arrears: 0, overdueDays: 0, status: "pending" },
      // HPG-RET-01: 11 occupied units (6 + 5 = 11)
      { code: "LSE-RET-501", propCode: "HPG-RET-01", tenantCode: "TEN-RET-01", units: 6, mRent: 7680, mSvc: 1140, dep: 3000, start: 100, end: 465, dur: 12, ic: false, cp: null, arrears: 0, overdueDays: 0, status: "active" },
      { code: "LSE-RET-502", propCode: "HPG-RET-01", tenantCode: "TEN-RET-02", units: 5, mRent: 6400, mSvc: 950, dep: 2500, start: 210, end: 390, dur: 6, ic: false, cp: null, arrears: 2180, overdueDays: 18, status: "expiring_soon" },
    ];

    const leaseIdByCode = new Map<string, number>();
    for (const l of leaseSpecs) {
      const propId = propIdByCode.get(l.propCode)!;
      const tenId = tenantIdByCode.get(l.tenantCode)!;
      const res = await client.query<{ id: number }>(
        `
        INSERT INTO property_leases (
          business_id, property_id, tenant_id, lease_code, units_leased,
          monthly_rent, monthly_service_charge, security_deposit,
          start_day, end_day, duration_months, is_intercompany,
          counterparty_business_id, arrears_balance, days_overdue, renewal_count, status
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,0,$16)
        ON CONFLICT (lease_code) DO UPDATE SET monthly_rent = EXCLUDED.monthly_rent
        RETURNING id
        `,
        [
          propBizId,
          propId,
          tenId,
          l.code,
          l.units,
          l.mRent,
          l.mSvc,
          l.dep,
          l.start,
          l.end,
          l.dur,
          l.ic,
          l.cp,
          l.arrears,
          l.overdueDays,
          l.status,
        ]
      );
      leaseIdByCode.set(l.code, Number(res.rows[0].id));
    }

    // 5. Real Sterling & Vale Bank Integration (Account + 2 CRE Loans originated Day 366 so historical SV Days 1-366 untouched)
    await client.query(
      `
      INSERT INTO bank_accounts (
        bank_business_id, account_code, account_scope, owner_business_id,
        owner_name, balance, interest_rate_apy, status, branch_id
      )
      VALUES (
        $1, 'SV-INT-PROP', 'internal_subsidiary', $2,
        'Hawthorne Properties Group Treasury', 820000.0000, 0.0000, 'active', $3
      )
      ON CONFLICT (account_code) DO NOTHING
      `,
      [bankId, propBizId, mainBranchId]
    );

    const creLoanSpecs = [
      {
        appCode: "SV-APP-PROP-01",
        loanCode: "SV-CRE-01",
        facilityCode: "HPG-FAC-01",
        facilityType: "commercial_mortgage" as const,
        propCode: "HPG-COM-01",
        borrowerName: "Hawthorne Properties Group — Central Tower CRE",
        principal: 1400000,
        apy: 0.064,
        collateralVal: 3020000,
        ltv: 46.36,
        dscr: 1.85,
      },
      {
        appCode: "SV-APP-PROP-02",
        loanCode: "SV-CRE-02",
        facilityCode: "HPG-FAC-02",
        facilityType: "construction_loan" as const,
        propCode: "HPG-COM-02",
        borrowerName: "Hawthorne Properties Group — Development & Plaza Facility",
        principal: 550000,
        apy: 0.071,
        collateralVal: 2250000,
        ltv: 24.44,
        dscr: 1.62,
      },
    ];

    const loanIdByCode = new Map<string, number>();
    for (const cl of creLoanSpecs) {
      const propId = propIdByCode.get(cl.propCode)!;
      const loanRes = await client.query<{ id: string }>(
        `
        INSERT INTO bank_loans (
          bank_business_id, loan_code, loan_scope, borrower_business_id,
          borrower_name, risk_tier, principal, outstanding_balance,
          interest_rate_apy, originated_day, days_past_due, status,
          collateral_ltv_pct, branch_id
        )
        VALUES (
          $1, $2, 'internal_credit_line', $3,
          $4, 'Prime', $5, $5,
          $6, $7, 0, 'active',
          $8, $9
        )
        ON CONFLICT (loan_code) DO UPDATE SET outstanding_balance = EXCLUDED.outstanding_balance
        RETURNING id::text
        `,
        [
          bankId,
          cl.loanCode,
          propBizId,
          cl.borrowerName,
          cl.principal,
          cl.apy,
          currentDay,
          cl.ltv,
          mainBranchId,
        ]
      );
      const loanId = Number(loanRes.rows[0].id);
      loanIdByCode.set(cl.loanCode, loanId);

      await client.query(
        `
        INSERT INTO bank_loan_applications (
          bank_business_id, application_code, sim_day, applicant_scope,
          borrower_business_id, applicant_name, sector_industry, risk_tier,
          credit_score, requested_amount, annual_ebitda, dscr, collateral_ltv_pct,
          proposed_apy, decision, disbursed_loan_id, origination_fee
        )
        VALUES (
          $1, $2, $3, 'internal_credit_line',
          $4, $5, 'Commercial Real Estate', 'Prime',
          742, $6, 420000.00, $7, $8,
          $9, 'approved', $10, 0.0000
        )
        ON CONFLICT (application_code) DO NOTHING
        `,
        [
          bankId,
          cl.appCode,
          currentDay,
          propBizId,
          cl.borrowerName,
          cl.principal,
          cl.dscr,
          cl.ltv,
          cl.apy,
          loanId,
        ]
      );

      await client.query(
        `
        INSERT INTO property_financing (
          business_id, property_id, project_id, bank_loan_id, facility_code,
          facility_type, lender_name, is_intercompany_bank, principal_amount,
          outstanding_balance, interest_rate_apy, collateral_value, ltv_pct,
          dscr_at_origination, originated_day, maturity_day, status
        )
        VALUES (
          $1, $2, NULL, $3, $4,
          $5, 'Sterling & Vale Bank', true, $6,
          $6, $7, $8, $9,
          $10, $11, $12, 'active'
        )
        ON CONFLICT (facility_code) DO NOTHING
        `,
        [
          propBizId,
          propId,
          loanId,
          cl.facilityCode,
          cl.facilityType,
          cl.principal,
          cl.apy,
          cl.collateralVal,
          cl.ltv,
          cl.dscr,
          currentDay,
          currentDay + 1825,
        ]
      );
    }

    // 6. Seed 2 Development Projects
    // Opening CIP at Day 306 = $950,000 ($550k on DEV-RES-01 + $400k on DEV-COM-02)
    const devRes1 = await client.query<{ id: number }>(
      `
      INSERT INTO development_projects (
        business_id, property_id, project_code, project_name, division,
        property_type, location, contractor_name, land_acquisition_cost,
        construction_budget, actual_construction_cost, cip_inventory_balance,
        start_day, expected_completion_day, delay_days, construction_progress_pct,
        total_units, units_sold, expected_selling_price, realized_sales_revenue,
        realized_cogs, expected_roi_pct, priority_level, status, financing_loan_id
      )
      VALUES (
        $1, NULL, 'DEV-RES-01', 'Alderbrook Townhomes', 'residential',
        'Townhouse Complex', 'Riverfront North', 'Pacific Horizon Builders', 240000.00,
        942000.00, 310000.00, 550000.00,
        195, 420, 0, 52.00,
        12, 0, 1740000.00, 0.00,
        0.00, 47.20, 'high', 'under_construction', $2
      )
      ON CONFLICT (project_code) DO UPDATE SET project_name = EXCLUDED.project_name
      RETURNING id
      `,
      [propBizId, loanIdByCode.get("SV-CRE-02") ?? null]
    );
    const devResId = devRes1.rows[0].id;

    const devCom2 = await client.query<{ id: number }>(
      `
      INSERT INTO development_projects (
        business_id, property_id, project_code, project_name, division,
        property_type, location, contractor_name, land_acquisition_cost,
        construction_budget, actual_construction_cost, cip_inventory_balance,
        start_day, expected_completion_day, delay_days, construction_progress_pct,
        total_units, units_sold, expected_selling_price, realized_sales_revenue,
        realized_cogs, expected_roi_pct, priority_level, status, financing_loan_id
      )
      VALUES (
        $1, $2, 'DEV-COM-02', 'Hawthorne Tech Hub Annex', 'development',
        'Commercial Office Annex', 'Midtown Corporate Corridor', 'Summit Structural Corp', 320000.00,
        780000.00, 80000.00, 400000.00,
        245, 510, 12, 22.00,
        10, 0, 1520000.00, 0.00,
        0.00, 38.18, 'normal', 'under_construction', NULL
      )
      ON CONFLICT (project_code) DO UPDATE SET project_name = EXCLUDED.project_name
      RETURNING id
      `,
      [propBizId, propIdByCode.get("HPG-COM-02") ?? null]
    );
    const devComId = devCom2.rows[0].id;

    // 7. Reconciled 60-day history (Days 307..366)
    let cashBalance = 820000.0;
    let accountsReceivable = 4760.0; // matches sum of lease arrears at opening!
    // wait: keep lease arrears at 4760.0 as Day 366 ending AR? Let's roll AR cleanly from 1800 to 4760 or adjust final leases to exact ending AR!
    accountsReceivable = 1800.0;
    let devResCip = 550000.0;
    let devComCip = 400000.0;
    let cipInventory = devResCip + devComCip; // 950,000.00
    let devResActualConst = 310000.0;
    let devComActualConst = 80000.0;
    let devResSold = 0;
    let devResSalesRev = 0;
    let devResCogs = 0;

    const grossPropAssets = round2(
      INITIAL_PROPERTIES.reduce((s, p) => s + p.acquisitionCost, 0)
    ); // 8,800,000.00
    let accumDepr = openingAccumDepr;
    const netPropAt306 = round2(grossPropAssets - accumDepr);
    const secDepositLiability = 42500.0;
    const totalDebt = 1950000.0;
    const totalLiab = secDepositLiability + totalDebt; // 1,992,500.00
    const totalAssets306 = round4(
      cashBalance + accountsReceivable + cipInventory + netPropAt306
    );
    const paidInEquity = round4(totalAssets306 - totalLiab);
    let retainedEarnings = 0;

    // Track cumulative book value per property
    const propBookMap = new Map<string, number>();
    const propAccumMap = new Map<string, number>();
    for (const spec of INITIAL_PROPERTIES) {
      const accum = round2((306 - spec.acquisitionDay) * dailyDeprByCode.get(spec.code)!);
      propAccumMap.set(spec.code, accum);
      propBookMap.set(spec.code, round2(spec.acquisitionCost - accum));
    }

    const salesDays = new Map<number, { unit: string; buyer: string; price: number; cos: number }>([
      [320, { unit: "TH-01", buyer: "H. & M. Lindqvist Family Trust", price: 145000, cos: 98500 }],
      [334, { unit: "TH-02", buyer: "K. Takahashi", price: 145000, cos: 98500 }],
      [348, { unit: "TH-03", buyer: "Pacific Northwest Living LLC", price: 148000, cos: 98500 }],
      [360, { unit: "TH-04", buyer: "R. & E. Alvarez", price: 148000, cos: 98500 }],
    ]);

    const activeHistoricalLeases = leaseSpecs.filter((l) => !l.ic); // external leases active in Days 307..366
    const leaseArrearsMap = new Map<string, number>();
    for (const l of activeHistoricalLeases) {
      leaseArrearsMap.set(l.code, l.code === "LSE-RET-502" ? 1000 : l.code === "LSE-IND-402" ? 800 : 0);
    }

    for (let day = 307; day <= 366; day++) {
      const dateStr = simDayToDate(day);
      const rand = createPrng(20261010, day);
      const prevCash = cashBalance;
      const prevAr = accountsReceivable;
      const prevCip = cipInventory;
      const prevNetProp = round4(grossPropAssets - accumDepr);

      let dayRentAndSvcRev = 0;
      let dayCashCollectedRent = 0;
      let dayArrearsAdded = 0;
      let dayArrearsSettled = 0;

      const propRentalRev = new Map<string, number>();
      const propSvcParkRev = new Map<string, number>();
      const propOpexMap = new Map<string, number>();
      const propMaintMap = new Map<string, number>();
      const propArrearsMap = new Map<string, number>();

      for (const spec of INITIAL_PROPERTIES) {
        propRentalRev.set(spec.code, 0);
        propSvcParkRev.set(spec.code, 0);
        propOpexMap.set(spec.code, 0);
        propMaintMap.set(spec.code, 0);
        propArrearsMap.set(spec.code, 0);
      }

      // 7a. Rental Billing & Collections (per active non-IC lease)
      let leaseEventsCount = 0;
      for (const l of activeHistoricalLeases) {
        const propId = propIdByCode.get(l.propCode)!;
        const tenId = tenantIdByCode.get(l.tenantCode)!;
        const leaseId = leaseIdByCode.get(l.code)!;

        const dailyRent = round2(l.mRent / 30);
        const dailySvc = round2(l.mSvc / 30);
        const dailyPark = l.code === "LSE-COM-101" || l.code === "LSE-COM-201" || l.code === "LSE-RET-501"
          ? round2((INITIAL_PROPERTIES.find((p) => p.code === l.propCode)!.monthlyParkingIncome) / 30)
          : 0;
        const dailyMgmtFee = round2(dailyRent * 0.025);
        const totalBilled = round2(dailyRent + dailySvc + dailyPark + dailyMgmtFee);

        let payStatus: "paid" | "partial" | "overdue" = "paid";
        let collected = totalBilled;
        let arrearsDelta = 0;
        if (l.code === "LSE-RET-502" && day % 5 === 0) {
          payStatus = "partial";
          collected = round2(totalBilled * 0.55);
          arrearsDelta = round2(totalBilled - collected);
        } else if (l.code === "LSE-IND-402" && day % 7 === 0) {
          payStatus = "overdue";
          collected = round2(totalBilled * 0.65);
          arrearsDelta = round2(totalBilled - collected);
        }

        // Occasional settlement of prior arrears
        let settledPrior = 0;
        const curArr = leaseArrearsMap.get(l.code) ?? 0;
        if (curArr > 300 && day % 11 === 0) {
          settledPrior = round2(Math.min(curArr, 240));
        }

        const nextArr = round2(curArr + arrearsDelta - settledPrior);
        leaseArrearsMap.set(l.code, nextArr);
        propArrearsMap.set(l.propCode, round2((propArrearsMap.get(l.propCode) ?? 0) + nextArr));

        dayRentAndSvcRev = round4(dayRentAndSvcRev + totalBilled);
        dayCashCollectedRent = round4(dayCashCollectedRent + collected + settledPrior);
        dayArrearsAdded = round4(dayArrearsAdded + arrearsDelta);
        dayArrearsSettled = round4(dayArrearsSettled + settledPrior);

        propRentalRev.set(l.propCode, round4((propRentalRev.get(l.propCode) ?? 0) + dailyRent + dailyMgmtFee));
        propSvcParkRev.set(l.propCode, round4((propSvcParkRev.get(l.propCode) ?? 0) + dailySvc + dailyPark));

        await client.query(
          `
          INSERT INTO property_rental_transactions (
            business_id, property_id, lease_id, tenant_id, sim_day, sim_date,
            rent_billed, service_charge_billed, parking_income, management_fee,
            amount_collected, arrears_delta, is_intercompany, payment_status
          )
          VALUES ($1,$2,$3,$4,$5,$6::date,$7,$8,$9,$10,$11,$12,false,$13)
          `,
          [
            propBizId,
            propId,
            leaseId,
            tenId,
            day,
            dateStr,
            dailyRent,
            dailySvc,
            dailyPark,
            dailyMgmtFee,
            round2(collected + settledPrior),
            round2(arrearsDelta - settledPrior),
            payStatus,
          ]
        );
        leaseEventsCount += 1;
      }

      // 7b. Property Operating Expenses & Maintenance Logs
      let totalPropOpex = 0;
      let totalMaintCost = 0;
      const maintCatalog = [
        ["HVAC Preventive Coil & Chiller Service", "preventive", "Cascade Mechanical Services", 380],
        ["Facade Window & Sealant Inspection", "facility", "Summit Building Care", 290],
        ["24/7 Access Control & Patrol Systems", "security", "Vanguard Commercial Security", 240],
        ["Common Area Electrical & Elevator Tune", "corrective", "Emerald Elevator Corp", 460],
        ["Stormwater & Parking Deck Utilities", "utilities", "Metro Civic Utilities", 315],
      ] as const;

      for (let pi = 0; pi < INITIAL_PROPERTIES.length; pi++) {
        const spec = INITIAL_PROPERTIES[pi];
        const propId = propIdByCode.get(spec.code)!;
        const dailyOpex = round2((spec.monthlyOpexBudget / 30) * (0.94 + rand() * 0.12));
        propOpexMap.set(spec.code, dailyOpex);
        totalPropOpex = round4(totalPropOpex + dailyOpex);

        if ((day + pi) % 3 === 0) {
          const mt = maintCatalog[(day + pi) % maintCatalog.length];
          const mCost = round2(mt[3] * (0.85 + rand() * 0.35));
          propMaintMap.set(spec.code, round2((propMaintMap.get(spec.code) ?? 0) + mCost));
          totalMaintCost = round4(totalMaintCost + mCost);

          await client.query(
            `
            INSERT INTO property_maintenance_logs (
              business_id, property_id, sim_day, sim_date,
              maintenance_type, category, vendor_name, cost, status, notes
            )
            VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,'completed',$9)
            `,
            [
              propBizId,
              propId,
              day,
              dateStr,
              mt[0],
              mt[1],
              mt[2],
              mCost,
              `Scheduled asset maintenance — ${spec.code}`,
            ]
          );
        }
      }

      // 7c. Ongoing Development CIP Capitalization (Cash -> CIP Inventory)
      const spendResToday = round2(1850 + rand() * 300);
      const spendComToday = round2(1450 + rand() * 250);
      const cipSpendToday = round2(spendResToday + spendComToday);
      devResCip = round2(devResCip + spendResToday);
      devComCip = round2(devComCip + spendComToday);
      devResActualConst = round2(devResActualConst + spendResToday);
      devComActualConst = round2(devComActualConst + spendComToday);

      // 7d. Completed Development Unit Sales on milestone days
      let daySalesRev = 0;
      let dayCostOfSales = 0;
      const saleEvent = salesDays.get(day);
      if (saleEvent) {
        daySalesRev = saleEvent.price;
        dayCostOfSales = saleEvent.cos;
        const devProfit = round2(saleEvent.price - saleEvent.cos);
        devResCip = round2(devResCip - dayCostOfSales);
        devResSold += 1;
        devResSalesRev = round2(devResSalesRev + daySalesRev);
        devResCogs = round2(devResCogs + dayCostOfSales);

        await client.query(
          `
          INSERT INTO property_sales (
            business_id, property_id, project_id, sale_code,
            sim_day, sim_date, buyer_name, unit_label, units_count,
            sale_price, cost_of_sales, development_profit, division
          )
          VALUES ($1, NULL, $2, $3, $4, $5::date, $6, $7, 1, $8, $9, $10, 'residential')
          ON CONFLICT (sale_code) DO NOTHING
          `,
          [
            propBizId,
            devResId,
            `SALE-DEV01-D${day}`,
            day,
            dateStr,
            saleEvent.buyer,
            saleEvent.unit,
            daySalesRev,
            dayCostOfSales,
            devProfit,
          ]
        );
      }
      cipInventory = round2(devResCip + devComCip);

      // 7e. Daily Depreciation (Non-cash)
      let dayDepr = 0;
      for (const spec of INITIAL_PROPERTIES) {
        const dDepr = dailyDeprByCode.get(spec.code)!;
        dayDepr = round2(dayDepr + dDepr);
        const newAccum = round2((propAccumMap.get(spec.code) ?? 0) + dDepr);
        propAccumMap.set(spec.code, newAccum);
        propBookMap.set(spec.code, round2(spec.acquisitionCost - newAccum));
      }
      accumDepr = round2(accumDepr + dayDepr);

      // 7f. Corporate Labor, Overhead, Marketing, CRE Debt Interest
      const laborCost = round2(8 * 8 * 34 * 0.42); // 913.92
      const hqOverhead = 380.0;
      const mktCost = 140.0;
      const debtInterest = round2((1400000 * 0.064 + 550000 * 0.071) / 365); // 352.47

      const netRevenue = round4(dayRentAndSvcRev + daySalesRev);
      const cogs = round4(totalPropOpex + totalMaintCost + dayCostOfSales);
      const wasteAndDepr = round4(dayDepr);
      const netProfit = round4(
        netRevenue - cogs - wasteAndDepr - laborCost - hqOverhead - mktCost - debtInterest
      );

      // Exact Cash & Balance Sheet updates
      const operatingCashInflow = round4(dayCashCollectedRent + daySalesRev);
      const operatingCashOutflow = round4(
        totalPropOpex + totalMaintCost + laborCost + hqOverhead + mktCost + debtInterest
      );
      const operatingCashFlow = round4(operatingCashInflow - operatingCashOutflow);
      const investingCashFlow = round4(-cipSpendToday);
      const financingCashFlow = 0;

      cashBalance = round4(prevCash + operatingCashFlow + investingCashFlow + financingCashFlow);
      accountsReceivable = round4(prevAr + dayArrearsAdded - dayArrearsSettled);
      retainedEarnings = round4(retainedEarnings + netProfit);

      const netPropNow = round4(grossPropAssets - accumDepr);
      const totalAssets = round4(cashBalance + accountsReceivable + cipInventory + netPropNow);
      const totalEquity = round4(paidInEquity + retainedEarnings);
      const bsImbalance = round4(totalAssets - (totalLiab + totalEquity));

      const accountingDrift = round4(
        (cashBalance - prevCash) +
          (accountsReceivable - prevAr) +
          (cipInventory - prevCip) +
          (netPropNow - prevNetProp) -
          netProfit
      );

      if (Math.abs(bsImbalance) > 0.001 || Math.abs(accountingDrift) > 0.001) {
        throw new Error(
          `Reconciliation failure day ${day}: bsImbalance=${bsImbalance}, drift=${accountingDrift}`
        );
      }

      // 7g. Insert Per-Property Daily Metrics
      for (const spec of INITIAL_PROPERTIES) {
        const propId = propIdByCode.get(spec.code)!;
        const rRev = propRentalRev.get(spec.code) ?? 0;
        const spRev = propSvcParkRev.get(spec.code) ?? 0;
        const pOpex = propOpexMap.get(spec.code) ?? 0;
        const pMaint = propMaintMap.get(spec.code) ?? 0;
        const pNoi = round4(rRev + spRev - pOpex - pMaint);
        const pDepr = dailyDeprByCode.get(spec.code)!;
        const occPct = round2((100 * spec.occupiedUnits) / spec.totalUnits);
        const marketValDay = round2(
          spec.estimatedMarketValue * (0.97 + 0.03 * ((day - 307) / 59))
        );

        await client.query(
          `
          INSERT INTO property_daily_metrics (
            business_id, property_id, sim_day, sim_date, total_units,
            occupied_units, vacant_units, occupancy_rate_pct,
            rental_revenue, service_and_parking_revenue, sales_revenue,
            operating_expenses, maintenance_cost, noi, depreciation_expense,
            book_value, estimated_market_value, arrears_outstanding
          )
          VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,$9,$10,0,$11,$12,$13,$14,$15,$16,$17)
          ON CONFLICT (property_id, sim_day) DO NOTHING
          `,
          [
            propBizId,
            propId,
            day,
            dateStr,
            spec.totalUnits,
            spec.occupiedUnits,
            spec.totalUnits - spec.occupiedUnits,
            occPct,
            rRev,
            spRev,
            pOpex,
            pMaint,
            pNoi,
            pDepr,
            propBookMap.get(spec.code)!,
            marketValDay,
            propArrearsMap.get(spec.code) ?? 0,
          ]
        );
      }

      // 7h. Insert daily_business_pnl (0.0000 drift, 0 IC on historical Days 307..366)
      await client.query(
        `
        INSERT INTO daily_business_pnl (
          business_id, sim_day, sim_date, orders_count, gross_revenue, discounts,
          net_revenue, intercompany_revenue, cogs, waste_and_returns_cost,
          labor_cost, rent_and_overhead, marketing_cost, shipping_expense,
          bank_fees_and_interest, intercompany_expense, net_profit, ending_cash,
          accounting_drift
        )
        VALUES ($1,$2,$3::date,$4,$5,0,$5,0,$6,$7,$8,$9,$10,0,$11,0,$12,$13,0)
        ON CONFLICT (business_id, sim_day) DO UPDATE SET
          orders_count = EXCLUDED.orders_count,
          gross_revenue = EXCLUDED.gross_revenue,
          net_revenue = EXCLUDED.net_revenue,
          cogs = EXCLUDED.cogs,
          waste_and_returns_cost = EXCLUDED.waste_and_returns_cost,
          labor_cost = EXCLUDED.labor_cost,
          rent_and_overhead = EXCLUDED.rent_and_overhead,
          marketing_cost = EXCLUDED.marketing_cost,
          bank_fees_and_interest = EXCLUDED.bank_fees_and_interest,
          net_profit = EXCLUDED.net_profit,
          ending_cash = EXCLUDED.ending_cash,
          accounting_drift = 0
        `,
        [
          propBizId,
          day,
          dateStr,
          leaseEventsCount + (saleEvent ? 1 : 0),
          netRevenue,
          cogs,
          wasteAndDepr,
          laborCost,
          hqOverhead,
          mktCost,
          debtInterest,
          netProfit,
          cashBalance,
        ]
      );

      // 7i. Double-Entry General Ledger (SUM(debit) === SUM(credit))
      const cashDelta = round4(cashBalance - prevCash);
      const arDelta = round4(accountsReceivable - prevAr);
      const ledgerLines: Array<[string, string, number, number]> = [];

      if (cashDelta >= 0) {
        ledgerLines.push(["1000", "Cash", cashDelta, 0]);
      } else {
        ledgerLines.push(["1000", "Cash", 0, Math.abs(cashDelta)]);
      }
      if (arDelta > 0) {
        ledgerLines.push(["1100", "Tenant Accounts Receivable", arDelta, 0]);
      } else if (arDelta < 0) {
        ledgerLines.push(["1100", "Tenant Accounts Receivable", 0, Math.abs(arDelta)]);
      }
      if (cipSpendToday > 0) {
        ledgerLines.push(["1400", "Construction in Progress Inventory", cipSpendToday, 0]);
      }
      if (dayCostOfSales > 0) {
        ledgerLines.push(["1400", "Construction in Progress Inventory", 0, dayCostOfSales]);
      }
      if (dayDepr > 0) {
        ledgerLines.push(["1590", "Accumulated Depreciation — Properties", 0, dayDepr]);
      }
      if (dayRentAndSvcRev > 0) {
        ledgerLines.push(["4100", "Rental, Service Charge & Parking Revenue", 0, dayRentAndSvcRev]);
      }
      if (daySalesRev > 0) {
        ledgerLines.push(["4200", "Property Development Sales Revenue", 0, daySalesRev]);
      }
      if (totalPropOpex > 0) {
        ledgerLines.push(["5000", "Property Operating Expenses", totalPropOpex, 0]);
      }
      if (dayCostOfSales > 0) {
        ledgerLines.push(["5100", "Cost of Property Units Sold", dayCostOfSales, 0]);
      }
      if (totalMaintCost > 0) {
        ledgerLines.push(["5200", "Repairs & Asset Maintenance Expense", totalMaintCost, 0]);
      }
      if (dayDepr > 0) {
        ledgerLines.push(["6600", "Property Depreciation Expense", dayDepr, 0]);
      }
      ledgerLines.push(["6100", "Property & Leasing Staff Labor", laborCost, 0]);
      ledgerLines.push(["6200", "Asset Management & HQ Overhead", hqOverhead, 0]);
      ledgerLines.push(["6300", "Leasing & Brokerage Marketing", mktCost, 0]);
      ledgerLines.push(["6400", "CRE Debt Interest Expense", debtInterest, 0]);

      const dSum = round4(ledgerLines.reduce((s, l) => s + l[2], 0));
      const cSum = round4(ledgerLines.reduce((s, l) => s + l[3], 0));
      if (Math.abs(dSum - cSum) > 0.0001) {
        throw new Error(`Ledger imbalance day ${day}: debit=${dSum} credit=${cSum}`);
      }

      await client.query(
        `
        INSERT INTO ledger_entries (
          business_id, sim_day, account_code, account_name, debit, credit,
          is_intercompany, counterparty_business_id, elimination_category, memo
        )
        SELECT * FROM UNNEST(
          $1::int[], $2::int[], $3::text[], $4::text[], $5::numeric[], $6::numeric[],
          $7::boolean[], $8::int[], $9::text[], $10::text[]
        )
        `,
        [
          ledgerLines.map(() => propBizId),
          ledgerLines.map(() => day),
          ledgerLines.map((l) => l[0]),
          ledgerLines.map((l) => l[1]),
          ledgerLines.map((l) => l[2]),
          ledgerLines.map((l) => l[3]),
          ledgerLines.map(() => false),
          ledgerLines.map(() => null),
          ledgerLines.map(() => null),
          ledgerLines.map(() => `Day ${day} hawthorne-properties`),
        ]
      );

      // 7j. Balance Sheet Snapshot
      const estMarketTotal = round2(
        INITIAL_PROPERTIES.reduce(
          (s, spec) => s + spec.estimatedMarketValue * (0.97 + 0.03 * ((day - 307) / 59)),
          0
        )
      );

      await client.query(
        `
        INSERT INTO property_balance_sheet_daily (
          business_id, sim_day, sim_date, cash_balance, accounts_receivable,
          cip_development_inventory, gross_property_assets, accumulated_depreciation,
          net_property_assets, total_assets, accounts_payable,
          security_deposits_liability, total_debt, intercompany_bank_debt,
          total_liabilities, paid_in_equity, retained_earnings, total_equity,
          balance_sheet_imbalance, operating_cash_flow, investing_cash_flow,
          financing_cash_flow, estimated_portfolio_market_value
        )
        VALUES (
          $1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,0,$11,$12,$13,$14,$15,$16,$17,0,$18,$19,$20,$21
        )
        ON CONFLICT (business_id, sim_day) DO NOTHING
        `,
        [
          propBizId,
          day,
          dateStr,
          cashBalance,
          accountsReceivable,
          cipInventory,
          grossPropAssets,
          accumDepr,
          netPropNow,
          totalAssets,
          secDepositLiability,
          totalDebt,
          day === currentDay ? totalDebt : 0,
          totalLiab,
          paidInEquity,
          retainedEarnings,
          totalEquity,
          operatingCashFlow,
          investingCashFlow,
          financingCashFlow,
          estMarketTotal,
        ]
      );
    }

    // 8. Sync final property book values & accumulated depreciation, dev project metrics, lease arrears, business cash & bank treasury account
    for (const spec of INITIAL_PROPERTIES) {
      await client.query(
        `
        UPDATE properties
        SET
          accumulated_depreciation = $1,
          current_book_value = $2,
          estimated_market_value = $3
        WHERE property_code = $4
        `,
        [
          propAccumMap.get(spec.code)!,
          propBookMap.get(spec.code)!,
          spec.estimatedMarketValue,
          spec.code,
        ]
      );
    }

    // Sync final lease arrears to exact ending accountsReceivable
    for (const l of activeHistoricalLeases) {
      await client.query(
        `UPDATE property_leases SET arrears_balance = $1 WHERE lease_code = $2`,
        [round2(leaseArrearsMap.get(l.code) ?? 0), l.code]
      );
    }

    await client.query(
      `
      UPDATE development_projects
      SET
        actual_construction_cost = $1,
        cip_inventory_balance = $2,
        construction_progress_pct = 74.50,
        units_sold = $3,
        realized_sales_revenue = $4,
        realized_cogs = $5,
        status = 'under_construction'
      WHERE id = $6
      `,
      [devResActualConst, devResCip, devResSold, devResSalesRev, devResCogs, devResId]
    );

    await client.query(
      `
      UPDATE development_projects
      SET
        actual_construction_cost = $1,
        cip_inventory_balance = $2,
        construction_progress_pct = 38.00
      WHERE id = $3
      `,
      [devComActualConst, devComCip, devComId]
    );

    await client.query(
      `UPDATE businesses SET cash_balance = $1, current_sim_day = $2 WHERE id = $3`,
      [cashBalance, currentDay, propBizId]
    );

    await client.query(
      `UPDATE bank_accounts SET balance = $1 WHERE account_code = 'SV-INT-PROP'`,
      [cashBalance]
    );

    await client.query("COMMIT");
    console.log(
      `[seeded] hawthorne-properties (id=${propBizId}): 5 properties, 10 tenants/leases, 2 dev projects, 2 Sterling & Vale CRE loans, 60 days (307..366). Ending Cash=${cashBalance.toFixed(2)}, Ending AR=${accountsReceivable.toFixed(2)}, CIP=${cipInventory.toFixed(2)}.`
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
