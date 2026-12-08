import type { PoolClient } from "pg";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

const CANONICAL_PROPERTIES = [
  {
    code: "HPG-COM-01",
    name: "Hawthorne Central Tower",
    division: "commercial",
    category: "office_building",
    location: "Downtown Financial Core",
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
] as const;

const CANONICAL_MARKET_LISTINGS = [
  ["MKT-OFF-01", "Willamette Commerce Center", "commercial", "office_building", "Pearl Tech District", 1950000, 28, 18, 3600, 1580, 9800, 7.3],
  ["MKT-LND-02", "Northport Development Parcel", "development", "land_parcel", "North Harbor Waterfront", 640000, 100, 1, 6200, 0, 1100, 0.0],
  ["MKT-RES-03", "Cedarview Terrace Apartments", "residential", "residential_complex", "Cedar Hills", 1420000, 22, 24, 2350, 820, 6900, 7.6],
  ["MKT-IND-04", "Columbia Cross-Dock Depot", "commercial", "industrial_warehouse", "Airport Freight Zone", 1280000, 32, 10, 5800, 2150, 5400, 8.1],
] as const;

const CANONICAL_LEASES = [
  { code: "LSE-COM-101", propCode: "HPG-COM-01", tenantCode: "TEN-CORP-01", units: 12, mRent: 19800, mSvc: 2640, dep: 9000, dur: 24, ic: false, status: "active" },
  { code: "LSE-COM-102", propCode: "HPG-COM-01", tenantCode: "TEN-CORP-02", units: 9, mRent: 14850, mSvc: 1980, dep: 7500, dur: 12, ic: false, status: "active" },
  { code: "LSE-COM-201", propCode: "HPG-COM-02", tenantCode: "TEN-CORP-03", units: 8, mRent: 14000, mSvc: 1920, dep: 6500, dur: 24, ic: false, status: "active" },
  { code: "LSE-COM-202", propCode: "HPG-COM-02", tenantCode: "TEN-CORP-04", units: 7, mRent: 12250, mSvc: 1680, dep: 5000, dur: 8, ic: false, status: "active" },
  { code: "LSE-RES-301", propCode: "HPG-RES-01", tenantCode: "TEN-RES-01", units: 28, mRent: 21840, mSvc: 2100, dep: 4500, dur: 12, ic: false, status: "active" },
  { code: "LSE-IND-401", propCode: "HPG-IND-01", tenantCode: "TEN-IND-01", units: 4, mRent: 9000, mSvc: 720, dep: 2500, dur: 24, ic: false, status: "active" },
  { code: "LSE-IND-402", propCode: "HPG-IND-01", tenantCode: "TEN-IND-02", units: 3, mRent: 6750, mSvc: 540, dep: 2000, dur: 12, ic: false, status: "active" },
  { code: "LSE-IND-IC-403", propCode: "HPG-IND-01", tenantCode: "TEN-IC-01", units: 1, mRent: 3300, mSvc: 180, dep: 0, dur: 24, ic: true, status: "pending" },
  { code: "LSE-RET-501", propCode: "HPG-RET-01", tenantCode: "TEN-RET-01", units: 6, mRent: 7680, mSvc: 1140, dep: 3000, dur: 12, ic: false, status: "active" },
  { code: "LSE-RET-502", propCode: "HPG-RET-01", tenantCode: "TEN-RET-02", units: 5, mRent: 6400, mSvc: 950, dep: 2500, dur: 6, ic: false, status: "active" },
] as const;

export interface ResetRealEstateOptions {
  propBizId: number;
  bankId: number | null;
  cairnId: number | null;
  mainBranchId: number | null;
}

export async function resetRealEstateToDay0(
  client: PoolClient,
  opts: ResetRealEstateOptions
): Promise<{
  grossPropAssets: number;
  totalDebt: number;
  cipBalance: number;
  cashBalance: number;
}> {
  const { propBizId, bankId, cairnId, mainBranchId } = opts;

  // 1. Delete operational/transactional real estate records for Hawthorne Properties
  await client.query(`DELETE FROM property_daily_metrics WHERE business_id = $1`, [propBizId]);
  await client.query(`DELETE FROM property_rental_transactions WHERE business_id = $1`, [propBizId]);
  await client.query(`DELETE FROM property_maintenance_logs WHERE business_id = $1`, [propBizId]);
  await client.query(`DELETE FROM property_sales WHERE business_id = $1`, [propBizId]);
  await client.query(`DELETE FROM property_balance_sheet_daily WHERE business_id = $1`, [propBizId]);
  await client.query(`DELETE FROM property_financing WHERE business_id = $1`, [propBizId]);
  await client.query(`DELETE FROM development_projects WHERE business_id = $1`, [propBizId]);

  // Clean any existing CRE bank loans / apps tied to Hawthorne Properties (for idempotent standalone sync)
  await client.query(
    `DELETE FROM bank_loan_applications WHERE borrower_business_id = $1`,
    [propBizId]
  );
  await client.query(
    `DELETE FROM bank_loans WHERE borrower_business_id = $1 OR loan_code IN ('SV-CRE-01', 'SV-CRE-02')`,
    [propBizId]
  );

  // 2. Reset acquisition market availability
  await client.query(
    `UPDATE property_acquisition_market SET is_available = true, acquired_property_id = NULL`
  );
  for (const [code, name, div, cat, loc, price, landPct, units, sqm, rentU, opex, cap] of CANONICAL_MARKET_LISTINGS) {
    await client.query(
      `
      INSERT INTO property_acquisition_market (
        listing_code, property_name, division, property_category, location,
        asking_price, land_share_pct, total_units, rentable_sqm,
        est_monthly_rent_per_unit, est_monthly_opex, est_cap_rate_pct, is_available
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true)
      ON CONFLICT (listing_code) DO UPDATE SET
        is_available = true,
        acquired_property_id = NULL
      `,
      [code, name, div, cat, loc, price, landPct, units, sqm, rentU, opex, cap]
    );
  }

  // 3. Remove ad-hoc properties acquired during prior runs & reset 5 canonical assets to Day 0
  await client.query(
    `
    DELETE FROM property_leases
    WHERE business_id = $1
      AND (
        lease_code LIKE 'LSE-D%'
        OR property_id IN (
          SELECT id FROM properties
          WHERE business_id = $1
            AND property_code NOT IN ('HPG-COM-01','HPG-COM-02','HPG-RES-01','HPG-IND-01','HPG-RET-01')
        )
      )
    `,
    [propBizId]
  );
  await client.query(
    `
    DELETE FROM properties
    WHERE business_id = $1
      AND property_code NOT IN ('HPG-COM-01','HPG-COM-02','HPG-RES-01','HPG-IND-01','HPG-RET-01')
    `,
    [propBizId]
  );

  const propIdByCode = new Map<string, number>();
  for (const spec of CANONICAL_PROPERTIES) {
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
        $6, 0, '2026-01-01'::date, $7,
        $8, $9, 0.00, $7,
        $10, $11, $12, $13,
        0, 0, $14, $15,
        $16, $17, $18,
        0, 'leased', 'active', true, $19
      )
      ON CONFLICT (property_code) DO UPDATE SET
        property_name = EXCLUDED.property_name,
        division = EXCLUDED.division,
        property_category = EXCLUDED.property_category,
        location = EXCLUDED.location,
        acquisition_day = 0,
        acquisition_date = '2026-01-01'::date,
        acquisition_cost = EXCLUDED.acquisition_cost,
        land_value = EXCLUDED.land_value,
        building_cost_basis = EXCLUDED.building_cost_basis,
        accumulated_depreciation = 0.00,
        current_book_value = EXCLUDED.acquisition_cost,
        estimated_market_value = EXCLUDED.estimated_market_value,
        useful_life_years = EXCLUDED.useful_life_years,
        total_units = EXCLUDED.total_units,
        occupied_units = EXCLUDED.occupied_units,
        for_sale_units = 0,
        sold_units = 0,
        rentable_sqm = EXCLUDED.rentable_sqm,
        base_monthly_rent_per_unit = EXCLUDED.base_monthly_rent_per_unit,
        service_charge_per_unit = EXCLUDED.service_charge_per_unit,
        monthly_parking_income = EXCLUDED.monthly_parking_income,
        monthly_opex_budget = EXCLUDED.monthly_opex_budget,
        asking_sale_price_per_unit = 0,
        listing_status = 'leased',
        status = 'active',
        notes = EXCLUDED.notes
      RETURNING id
      `,
      [
        propBizId,
        spec.code,
        spec.name,
        spec.division,
        spec.category,
        spec.location,
        spec.acquisitionCost,
        spec.landValue,
        spec.buildingCostBasis,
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

  // 4. Ensure canonical tenants + optional intercompany retail sister-brand tenants exist
  const peerRes = await client.query<{ id: number; slug: string }>(
    `SELECT id, slug FROM businesses WHERE slug IN ('alder-roast', 'linen-loom', 'bramble-bowl')`
  );
  const peerId = (slug: string) => peerRes.rows.find((r) => r.slug === slug)?.id ?? null;

  const tenantSpecs: Array<[string, string, string, string, number | null, string, number, string]> = [
    ["TEN-CORP-01", "Cascadia Financial Partners", "corporate", "Wealth Advisory", null, "AAA", 0.995, "leasing@cascadiafp.example"],
    ["TEN-CORP-02", "Northstar Cloud Systems", "corporate", "Enterprise Software", null, "AA", 0.985, "facilities@northstar.example"],
    ["TEN-CORP-03", "Willamette Legal Group", "corporate", "Corporate Law", null, "AA", 0.990, "ops@willamettelegal.example"],
    ["TEN-CORP-04", "Pacific Rim Diagnostics", "corporate", "Biotech", null, "A", 0.975, "admin@pacificdx.example"],
    ["TEN-IND-01", "Columbia Cold Distribution", "industrial", "Cold-Chain Freight", null, "A", 0.960, "hub@columbiacold.example"],
    ["TEN-IND-02", "Cascade Packaging Supply", "industrial", "Fulfillment & Packaging", null, "BBB", 0.920, "ap@cascadepack.example"],
    ["TEN-RET-01", "Alderwood Artisanal Market", "retail", "Specialty Grocer", null, "A", 0.965, "store@alderwood.example"],
    ["TEN-RET-02", "Solstice Optical & Design", "retail", "Specialty Retail", null, "BBB", 0.890, "billing@solstice.example"],
    ["TEN-RES-01", "Riverfront Corporate Housing Pool", "residential", "Residential Multi-Unit", null, "AA", 0.972, "housing@riverfront.example"],
    ["TEN-IC-01", "Cairn Courier Co.", "intercompany", "Holding Group Logistics", cairnId, "AAA", 1.0, "ops@cairn-courier.hawthorne.internal"],
    ["TEN-IC-ALDER", "Alder & Roast Coffee Co. (Internal Retail)", "intercompany", "Holding Coffee Flagship", peerId("alder-roast"), "AAA", 1.0, "ops@alder-roast.hawthorne.internal"],
    ["TEN-IC-LINEN", "Linen & Loom Goods (Internal Flagship)", "intercompany", "Holding Apparel Boutique", peerId("linen-loom"), "AAA", 1.0, "ops@linen-loom.hawthorne.internal"],
  ];

  const tenantIdByCode = new Map<string, number>();
  for (const [code, name, type, ind, linkedBizId, rating, rel, email] of tenantSpecs) {
    const res = await client.query<{ id: number }>(
      `
      INSERT INTO property_tenants (
        business_id, tenant_code, tenant_name, tenant_type, industry,
        linked_business_id, credit_rating, payment_reliability, contact_email
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      ON CONFLICT (tenant_code) DO UPDATE SET
        tenant_name = EXCLUDED.tenant_name,
        linked_business_id = COALESCE(EXCLUDED.linked_business_id, property_tenants.linked_business_id)
      RETURNING id
      `,
      [propBizId, code, name, type, ind, linkedBizId, rating, rel, email]
    );
    tenantIdByCode.set(code, res.rows[0].id);
  }

  // 5. Reset canonical leases to Day 0 terms (external active Day 0+, Cairn Courier pending Day 1+)
  for (const l of CANONICAL_LEASES) {
    const propertyId = propIdByCode.get(l.propCode)!;
    const tenantId = tenantIdByCode.get(l.tenantCode)!;
    const startDay = l.ic ? 1 : 0;
    const endDay = startDay + Math.max(180, l.dur * 30);
    await client.query(
      `
      INSERT INTO property_leases (
        business_id, property_id, tenant_id, lease_code, units_leased,
        monthly_rent, monthly_service_charge, security_deposit,
        start_day, end_day, duration_months, is_intercompany,
        counterparty_business_id, arrears_balance, days_overdue, renewal_count, status
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,0,0,0,$14)
      ON CONFLICT (lease_code) DO UPDATE SET
        property_id = EXCLUDED.property_id,
        tenant_id = EXCLUDED.tenant_id,
        units_leased = EXCLUDED.units_leased,
        monthly_rent = EXCLUDED.monthly_rent,
        monthly_service_charge = EXCLUDED.monthly_service_charge,
        security_deposit = EXCLUDED.security_deposit,
        start_day = EXCLUDED.start_day,
        end_day = EXCLUDED.end_day,
        duration_months = EXCLUDED.duration_months,
        is_intercompany = EXCLUDED.is_intercompany,
        counterparty_business_id = EXCLUDED.counterparty_business_id,
        arrears_balance = 0,
        days_overdue = 0,
        renewal_count = 0,
        status = EXCLUDED.status
      `,
      [
        propBizId,
        propertyId,
        tenantId,
        l.code,
        l.units,
        l.mRent,
        l.mSvc,
        l.dep,
        startDay,
        endDay,
        l.dur,
        l.ic,
        l.ic ? cairnId : null,
        l.status,
      ]
    );
  }

  // Recompute properties.occupied_units strictly from active/expiring_soon leases
  await client.query(
    `
    UPDATE properties p
    SET occupied_units = LEAST(
      p.total_units,
      COALESCE((
        SELECT SUM(l.units_leased)::int
        FROM property_leases l
        WHERE l.property_id = p.id AND l.status IN ('active', 'expiring_soon')
      ), 0)
    )
    WHERE p.business_id = $1 AND p.status = 'active'
    `,
    [propBizId]
  );

  // 6. Re-create the 2 linked Sterling & Vale Bank CRE facilities at Day 0 ($1,250k + $700k = $1,950k)
  const loanIdByCode = new Map<string, number>();
  if (bankId) {
    const creLoanSpecs = [
      {
        appCode: "SV-APP-PROP-01",
        loanCode: "SV-CRE-01",
        facilityCode: "HPG-FAC-01",
        facilityType: "commercial_mortgage" as const,
        propCode: "HPG-COM-01",
        borrowerName: "Hawthorne Properties Group — Central Tower CRE",
        principal: 1250000,
        apy: 0.065,
        collateralVal: 3020000,
        ltv: 41.39,
        dscr: 1.95,
      },
      {
        appCode: "SV-APP-PROP-02",
        loanCode: "SV-CRE-02",
        facilityCode: "HPG-FAC-02",
        facilityType: "construction_loan" as const,
        propCode: "HPG-RES-01",
        borrowerName: "Hawthorne Properties Group — Residences & Dev Facility",
        principal: 700000,
        apy: 0.068,
        collateralVal: 1780000,
        ltv: 39.33,
        dscr: 1.82,
      },
    ];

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
          $6, 0, 0, 'active',
          $7, $8
        )
        RETURNING id::text
        `,
        [
          bankId,
          cl.loanCode,
          propBizId,
          cl.borrowerName,
          cl.principal,
          cl.apy,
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
          $1, $2, 0, 'internal_credit_line',
          $3, $4, 'Commercial Real Estate', 'Prime',
          742, $5, 420000.00, $6, $7,
          $8, 'approved', $9, 0.0000
        )
        ON CONFLICT (application_code) DO NOTHING
        `,
        [
          bankId,
          cl.appCode,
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
          $10, 0, 1825, 'active'
        )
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
        ]
      );
    }
  }

  // 7. Re-create the 2 active Day 0 development projects ($550k + $400k = $950k CIP)
  await client.query(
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
      0, 120, 0, 52.00,
      12, 0, 1740000.00, 0.00,
      0.00, 47.20, 'high', 'under_construction', $2
    )
    `,
    [propBizId, loanIdByCode.get("SV-CRE-02") ?? null]
  );

  await client.query(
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
      0, 210, 12, 22.00,
      10, 0, 1520000.00, 0.00,
      0.00, 38.18, 'normal', 'under_construction', NULL
    )
    `,
    [propBizId, propIdByCode.get("HPG-COM-02") ?? null]
  );

  // 8. Reset real-estate operating params & branding metadata
  await client.query(
    `
    UPDATE businesses
    SET theme_config = '{"accent":"#263B35","secondary":"#B08D57","palette":"forest_stone"}'::jsonb
    WHERE id = $1
    `,
    [propBizId]
  );

  await client.query(
    `
    UPDATE business_operating_params
    SET
      staff_per_shift = 8,
      hourly_wage = 34.00,
      daily_marketing_budget = 140.00,
      daily_rent_overhead = 380.00,
      rent_rate_multiplier = 1.0000,
      sale_price_multiplier = 1.0000,
      lease_incentive_pct = 0.00,
      daily_maintenance_budget = 450.00,
      daily_facility_budget = 320.00,
      daily_security_budget = 220.00,
      occupancy_strategy = 'balanced',
      updated_at = now()
    WHERE business_id = $1
    `,
    [propBizId]
  );

  // 9. Insert exact Day 0 Opening Balance Sheet snapshot with 0.0000 imbalance
  const aggRes = await client.query<{
    cash_bal: string;
    gross_prop: string;
    accum_depr: string;
    mkt_val: string;
    cip_bal: string;
    sec_dep: string;
    total_debt: string;
    ic_debt: string;
  }>(
    `
    SELECT
      (SELECT cash_balance::text FROM businesses WHERE id = $1) AS cash_bal,
      (SELECT COALESCE(SUM(acquisition_cost), 0)::text FROM properties WHERE business_id = $1 AND status != 'inactive') AS gross_prop,
      (SELECT COALESCE(SUM(accumulated_depreciation), 0)::text FROM properties WHERE business_id = $1 AND status != 'inactive') AS accum_depr,
      (SELECT COALESCE(SUM(estimated_market_value), 0)::text FROM properties WHERE business_id = $1 AND status != 'inactive') AS mkt_val,
      (SELECT COALESCE(SUM(cip_inventory_balance), 0)::text FROM development_projects WHERE business_id = $1) AS cip_bal,
      (SELECT COALESCE(SUM(security_deposit), 0)::text FROM property_leases WHERE business_id = $1 AND status IN ('active', 'expiring_soon')) AS sec_dep,
      (SELECT COALESCE(SUM(outstanding_balance), 0)::text FROM property_financing WHERE business_id = $1 AND status = 'active') AS total_debt,
      (SELECT COALESCE(SUM(outstanding_balance), 0)::text FROM property_financing WHERE business_id = $1 AND status = 'active' AND is_intercompany_bank = true) AS ic_debt
    `,
    [propBizId]
  );

  const a = aggRes.rows[0];
  const cashBalance = round4(Number(a.cash_bal));
  const grossPropAssets = round4(Number(a.gross_prop));
  const accumDepr = round4(Number(a.accum_depr));
  const netPropAssets = round4(grossPropAssets - accumDepr);
  const cipBalance = round4(Number(a.cip_bal));
  const totalAssets = round4(cashBalance + cipBalance + netPropAssets);
  const secDepLiability = round4(Number(a.sec_dep));
  const totalDebt = round4(Number(a.total_debt));
  const icDebt = round4(Number(a.ic_debt));
  const totalLiab = round4(secDepLiability + totalDebt);
  const paidInEquity = round4(totalAssets - totalLiab);
  const mktVal = round2(Number(a.mkt_val));

  await client.query(
    `
    INSERT INTO property_balance_sheet_daily (
      business_id, sim_day, sim_date,
      cash_balance, accounts_receivable, cip_development_inventory,
      gross_property_assets, accumulated_depreciation, net_property_assets,
      total_assets, accounts_payable, security_deposits_liability,
      total_debt, intercompany_bank_debt, total_liabilities,
      paid_in_equity, retained_earnings, total_equity, balance_sheet_imbalance,
      operating_cash_flow, investing_cash_flow, financing_cash_flow,
      estimated_portfolio_market_value
    )
    VALUES (
      $1, 0, '2026-01-01'::date,
      $2, 0.0000, $3,
      $4, $5, $6,
      $7, 0.0000, $8,
      $9, $10, $11,
      $12, 0.0000, $12, 0.0000,
      0.0000, 0.0000, 0.0000,
      $13
    )
    `,
    [
      propBizId,
      cashBalance,
      cipBalance,
      grossPropAssets,
      accumDepr,
      netPropAssets,
      totalAssets,
      secDepLiability,
      totalDebt,
      icDebt,
      totalLiab,
      paidInEquity,
      mktVal,
    ]
  );

  // Sync bank_accounts balance for Hawthorne Properties Treasury just in case
  if (bankId) {
    await client.query(
      `
      UPDATE bank_accounts
      SET balance = $1
      WHERE owner_business_id = $2 AND account_scope = 'internal_subsidiary'
      `,
      [cashBalance, propBizId]
    );
  }

  return {
    grossPropAssets,
    totalDebt,
    cipBalance,
    cashBalance,
  };
}
