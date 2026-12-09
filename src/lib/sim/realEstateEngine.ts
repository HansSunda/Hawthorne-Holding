import type { PoolClient } from "pg";
import {
  createPrng,
  round2,
  round4,
  type SubsidiaryMdrLink,
} from "@/lib/sim/fnbEngine";

export interface RealEstateDaySummary {
  ordersCount: number;
  rentalRevenue: number;
  salesRevenue: number;
  icRentRevenue: number;
  icLoanInterestExpense: number;
  netRevenue: number;
  netProfit: number;
  endingCash: number;
  occupancyRatePct: number;
  maxAbsDrift: number;
  propMdrLink: SubsidiaryMdrLink;
}

export async function simulateRealEstateDay(
  client: PoolClient,
  simDay: number,
  simDate: string,
  options?: {
    cairnActive?: boolean;
    bankActive?: boolean;
    activeSlugs?: Set<string>;
    icWarehouseRentFromCairn?: number;
  }
): Promise<RealEstateDaySummary> {
  const rand = createPrng(20261010, simDay);
  const cairnActive = options?.cairnActive ?? true;
  const bankActive = options?.bankActive ?? true;
  const activeSlugs = options?.activeSlugs;

  // 1. Load Hawthorne Properties business + operating params + peer IDs
  const bizRes = await client.query<{
    id: number;
    slug: string;
    cash_balance: string;
    credit_limit: string;
    staff_per_shift: number | null;
    hourly_wage: string | null;
    daily_marketing_budget: string | null;
    daily_rent_overhead: string | null;
    rent_rate_multiplier: string | null;
    sale_price_multiplier: string | null;
    lease_incentive_pct: string | null;
    daily_maintenance_budget: string | null;
    daily_facility_budget: string | null;
    daily_security_budget: string | null;
    occupancy_strategy: string | null;
  }>(`
    SELECT
      b.id, b.slug, b.cash_balance::text, b.credit_limit::text,
      p.staff_per_shift, p.hourly_wage::text,
      p.daily_marketing_budget::text, p.daily_rent_overhead::text,
      p.rent_rate_multiplier::text, p.sale_price_multiplier::text,
      p.lease_incentive_pct::text, p.daily_maintenance_budget::text,
      p.daily_facility_budget::text, p.daily_security_budget::text,
      p.occupancy_strategy
    FROM businesses b
    LEFT JOIN business_operating_params p ON p.business_id = b.id
    WHERE b.slug IN ('hawthorne-properties', 'sterling-vale', 'cairn-courier')
  `);

  const propBiz = bizRes.rows.find((b) => b.slug === "hawthorne-properties");
  const bankBiz = bizRes.rows.find((b) => b.slug === "sterling-vale");
  if (!propBiz) {
    throw new Error("hawthorne-properties business record not found.");
  }

  const propBizId = propBiz.id;
  const bankId = bankBiz?.id ?? null;

  const staffCount = propBiz.staff_per_shift ?? 8;
  const hourlyWage = Number(propBiz.hourly_wage ?? 34);
  const hqOverhead = round2(Number(propBiz.daily_rent_overhead ?? 380));
  const mktCost = round2(Number(propBiz.daily_marketing_budget ?? 140));
  const rentMult = Math.max(0.5, Math.min(2.0, Number(propBiz.rent_rate_multiplier ?? 1)));
  const saleMult = Math.max(0.5, Math.min(2.0, Number(propBiz.sale_price_multiplier ?? 1)));
  const incentivePct = Math.max(0, Math.min(35, Number(propBiz.lease_incentive_pct ?? 0)));
  const maintBudget = Math.max(0, Number(propBiz.daily_maintenance_budget ?? 450));
  const facilityBudget = Math.max(0, Number(propBiz.daily_facility_budget ?? 320));
  const securityBudget = Math.max(0, Number(propBiz.daily_security_budget ?? 220));
  const occupancyStrategy = propBiz.occupancy_strategy ?? "balanced";

  // 2. Load previous Balance Sheet snapshot
  const prevBsRes = await client.query<{
    cash_balance: string;
    accounts_receivable: string;
    cip_development_inventory: string;
    gross_property_assets: string;
    accumulated_depreciation: string;
    accounts_payable: string;
    security_deposits_liability: string;
    total_debt: string;
    intercompany_bank_debt: string;
    paid_in_equity: string;
    retained_earnings: string;
  }>(
    `
    SELECT
      cash_balance::text, accounts_receivable::text, cip_development_inventory::text,
      gross_property_assets::text, accumulated_depreciation::text,
      accounts_payable::text, security_deposits_liability::text,
      total_debt::text, intercompany_bank_debt::text,
      paid_in_equity::text, retained_earnings::text
    FROM property_balance_sheet_daily
    WHERE business_id = $1
    ORDER BY sim_day DESC
    LIMIT 1
    `,
    [propBizId]
  );

  const prevBs = prevBsRes.rows[0];
  if (!prevBs) {
    throw new Error("Missing opening property_balance_sheet_daily row.");
  }

  const prevCash = Number(propBiz.cash_balance);
  const prevAr = Number(prevBs.accounts_receivable);
  const prevCip = Number(prevBs.cip_development_inventory);
  const grossPropAssets = Number(prevBs.gross_property_assets);
  const prevAccumDepr = Number(prevBs.accumulated_depreciation);
  const prevNetProp = round4(grossPropAssets - prevAccumDepr);
  const accountsPayable = Number(prevBs.accounts_payable);
  const secDepLiability = Number(prevBs.security_deposits_liability);
  const prevTotalDebt = Number(prevBs.total_debt);
  const prevIcDebt = Number(prevBs.intercompany_bank_debt);
  const paidInEquity = Number(prevBs.paid_in_equity);
  const prevRetained = Number(prevBs.retained_earnings);

  // 3. Activate pending leases (respecting selective activeSlugs for intercompany counterparties), flag expiring_soon, auto-renew/expire ending leases
  const pendingIcRes = await client.query<{
    id: string;
    counterparty_slug: string | null;
  }>(
    `
    SELECT l.id::text, b.slug AS counterparty_slug
    FROM property_leases l
    LEFT JOIN businesses b ON b.id = l.counterparty_business_id
    WHERE l.business_id = $1 AND l.status = 'pending' AND l.start_day <= $2
    `,
    [propBizId, simDay]
  );
  const activateLeaseIds = pendingIcRes.rows
    .filter((r) => {
      if (!r.counterparty_slug) return true;
      if (r.counterparty_slug === "cairn-courier" && !cairnActive) return false;
      if (activeSlugs && !activeSlugs.has(r.counterparty_slug)) return false;
      return true;
    })
    .map((r) => Number(r.id));
  if (activateLeaseIds.length > 0) {
    await client.query(
      `UPDATE property_leases SET status = 'active' WHERE id = ANY($1::bigint[])`,
      [activateLeaseIds]
    );
  }

  // Evaluate leases reaching end_day
  const endingLeases = await client.query<{
    id: string;
    duration_months: number;
    monthly_rent: string;
    is_intercompany: boolean;
    payment_reliability: string;
  }>(
    `
    SELECT l.id::text, l.duration_months, l.monthly_rent::text, l.is_intercompany,
           COALESCE(t.payment_reliability, 0.95)::text AS payment_reliability
    FROM property_leases l
    JOIN property_tenants t ON t.id = l.tenant_id
    WHERE l.business_id = $1
      AND l.status IN ('active', 'expiring_soon')
      AND l.end_day <= $2
    `,
    [propBizId, simDay]
  );

  const renewIds: number[] = [];
  const expireIds: number[] = [];
  for (const el of endingLeases.rows) {
    const renewBias =
      Number(el.payment_reliability) -
      Math.max(0, (rentMult - 1) * 0.25) +
      (incentivePct / 100) * 0.35 +
      (occupancyStrategy === "maximize_occupancy" ? 0.12 : 0);
    if (el.is_intercompany || rand() < Math.min(0.95, Math.max(0.35, renewBias))) {
      renewIds.push(Number(el.id));
    } else {
      expireIds.push(Number(el.id));
    }
  }
  if (renewIds.length > 0) {
    await client.query(
      `
      UPDATE property_leases
      SET
        end_day = end_day + GREATEST(180, duration_months * 30),
        renewal_count = renewal_count + 1,
        status = 'active'
      WHERE id = ANY($1::bigint[])
      `,
      [renewIds]
    );
  }
  if (expireIds.length > 0) {
    await client.query(
      `UPDATE property_leases SET status = 'expired' WHERE id = ANY($1::bigint[])`,
      [expireIds]
    );
  }

  await client.query(
    `
    UPDATE property_leases
    SET status = 'expiring_soon'
    WHERE business_id = $1
      AND status = 'active'
      AND end_day <= $2 + 30
    `,
    [propBizId, simDay]
  );

  // Synchronize properties.occupied_units strictly with active/expiring_soon leases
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

  // 4. Load properties & active leases for billing
  const propRowsRes = await client.query<{
    id: number;
    property_code: string;
    division: string;
    acquisition_cost: string;
    building_cost_basis: string;
    accumulated_depreciation: string;
    current_book_value: string;
    estimated_market_value: string;
    useful_life_years: number;
    total_units: number;
    occupied_units: number;
    monthly_parking_income: string;
    monthly_opex_budget: string;
    status: string;
  }>(
    `
    SELECT
      id, property_code, division, acquisition_cost::text,
      building_cost_basis::text, accumulated_depreciation::text,
      current_book_value::text, estimated_market_value::text,
      useful_life_years, total_units, occupied_units,
      monthly_parking_income::text, monthly_opex_budget::text, status
    FROM properties
    WHERE business_id = $1 AND status != 'inactive'
    ORDER BY id ASC
    `,
    [propBizId]
  );

  const leasesRes = await client.query<{
    id: string;
    property_id: number;
    tenant_id: number;
    units_leased: number;
    monthly_rent: string;
    monthly_service_charge: string;
    is_intercompany: boolean;
    counterparty_business_id: number | null;
    counterparty_slug: string | null;
    arrears_balance: string;
    days_overdue: number;
    payment_reliability: string;
  }>(
    `
    SELECT
      l.id::text, l.property_id, l.tenant_id, l.units_leased,
      l.monthly_rent::text, l.monthly_service_charge::text,
      l.is_intercompany, l.counterparty_business_id,
      cp.slug AS counterparty_slug,
      l.arrears_balance::text, l.days_overdue,
      COALESCE(t.payment_reliability, 0.95)::text AS payment_reliability
    FROM property_leases l
    JOIN property_tenants t ON t.id = l.tenant_id
    LEFT JOIN businesses cp ON cp.id = l.counterparty_business_id
    WHERE l.business_id = $1 AND l.status IN ('active', 'expiring_soon')
    ORDER BY l.id ASC
    `,
    [propBizId]
  );

  const propRentRev = new Map<number, number>();
  const propSvcParkRev = new Map<number, number>();
  const propOpexMap = new Map<number, number>();
  const propMaintMap = new Map<number, number>();
  const propArrearsMap = new Map<number, number>();
  for (const p of propRowsRes.rows) {
    propRentRev.set(p.id, 0);
    propSvcParkRev.set(p.id, 0);
    propOpexMap.set(p.id, 0);
    propMaintMap.set(p.id, 0);
    propArrearsMap.set(p.id, 0);
  }

  // Track which property already gets parking allocation today (first lease on property)
  const parkingAllocated = new Set<number>();
  const propById = new Map(propRowsRes.rows.map((p) => [p.id, p]));

  const leaseArrearsUpdates: Array<{
    id: number;
    arrears: number;
    daysOverdue: number;
  }> = [];
  const pendingRentalTxs: Array<{
    property_id: number;
    lease_id: number;
    tenant_id: number;
    rent_billed: number;
    service_charge_billed: number;
    parking_income: number;
    management_fee: number;
    amount_collected: number;
    arrears_delta: number;
    is_intercompany: boolean;
    payment_status: "paid" | "partial" | "overdue";
  }> = [];

  let externalRentalRev = 0;
  let icRentRevenue = 0;
  let dayCashCollectedRent = 0;
  let dayArrearsAdded = 0;
  let dayArrearsSettled = 0;
  let billingEventsCount = 0;

  for (const l of leasesRes.rows) {
    const lid = Number(l.id);
    const prop = propById.get(l.property_id);
    if (!prop) continue;

    if (l.is_intercompany) {
      if (l.counterparty_slug === "cairn-courier" && !cairnActive) {
        continue;
      }
      if (l.counterparty_slug && activeSlugs && !activeSlugs.has(l.counterparty_slug)) {
        continue;
      }
    }

    const baseDailyRent = round2(Number(l.monthly_rent) / 30);
    const dailySvc = round2(Number(l.monthly_service_charge) / 30);

    if (l.is_intercompany) {
      // Exact match to Cairn Courier warehouse lease expense
      const totalIc = round4(baseDailyRent + dailySvc);
      icRentRevenue = round4(icRentRevenue + totalIc);
      dayCashCollectedRent = round4(dayCashCollectedRent + totalIc);

      propRentRev.set(l.property_id, round4((propRentRev.get(l.property_id) ?? 0) + baseDailyRent));
      propSvcParkRev.set(l.property_id, round4((propSvcParkRev.get(l.property_id) ?? 0) + dailySvc));

      pendingRentalTxs.push({
        property_id: l.property_id,
        lease_id: lid,
        tenant_id: l.tenant_id,
        rent_billed: baseDailyRent,
        service_charge_billed: dailySvc,
        parking_income: 0,
        management_fee: 0,
        amount_collected: totalIc,
        arrears_delta: 0,
        is_intercompany: true,
        payment_status: "paid",
      });
      billingEventsCount++;
      continue;
    }

    // External commercial / residential / industrial tenant lease
    const dailyRent = round2(baseDailyRent * rentMult * (1 - incentivePct / 100));
    let dailyPark = 0;
    if (!parkingAllocated.has(l.property_id)) {
      parkingAllocated.add(l.property_id);
      dailyPark = round2(Number(prop.monthly_parking_income) / 30);
    }
    const dailyMgmtFee = round2(dailyRent * 0.025);
    const totalBilled = round2(dailyRent + dailySvc + dailyPark + dailyMgmtFee);

    const rel = Number(l.payment_reliability);
    let payStatus: "paid" | "partial" | "overdue" = "paid";
    let collected = totalBilled;
    let arrearsDelta = 0;

    if (rand() > rel) {
      const ratio = 0.55 + rand() * 0.25;
      payStatus = rand() < 0.4 ? "overdue" : "partial";
      collected = round2(totalBilled * ratio);
      arrearsDelta = round2(totalBilled - collected);
    }

    const curArrears = Number(l.arrears_balance);
    let settledPrior = 0;
    if (curArrears > 50 && rand() < 0.14) {
      settledPrior = round2(Math.min(curArrears, 320));
    }

    const nextArrears = round2(curArrears + arrearsDelta - settledPrior);
    const nextOverdue = nextArrears > 0 ? l.days_overdue + (arrearsDelta > 0 ? 1 : 0) : 0;

    leaseArrearsUpdates.push({
      id: lid,
      arrears: nextArrears,
      daysOverdue: nextOverdue,
    });
    propArrearsMap.set(
      l.property_id,
      round2((propArrearsMap.get(l.property_id) ?? 0) + nextArrears)
    );

    externalRentalRev = round4(externalRentalRev + totalBilled);
    dayCashCollectedRent = round4(dayCashCollectedRent + collected + settledPrior);
    dayArrearsAdded = round4(dayArrearsAdded + arrearsDelta);
    dayArrearsSettled = round4(dayArrearsSettled + settledPrior);

    propRentRev.set(
      l.property_id,
      round4((propRentRev.get(l.property_id) ?? 0) + dailyRent + dailyMgmtFee)
    );
    propSvcParkRev.set(
      l.property_id,
      round4((propSvcParkRev.get(l.property_id) ?? 0) + dailySvc + dailyPark)
    );

    pendingRentalTxs.push({
      property_id: l.property_id,
      lease_id: lid,
      tenant_id: l.tenant_id,
      rent_billed: dailyRent,
      service_charge_billed: dailySvc,
      parking_income: dailyPark,
      management_fee: dailyMgmtFee,
      amount_collected: round2(collected + settledPrior),
      arrears_delta: round2(arrearsDelta - settledPrior),
      is_intercompany: false,
      payment_status: payStatus,
    });
    billingEventsCount++;
  }

  if (leaseArrearsUpdates.length > 0) {
    await client.query(
      `
      UPDATE property_leases AS l
      SET arrears_balance = v.arrears, days_overdue = v.days_overdue
      FROM UNNEST($1::bigint[], $2::numeric[], $3::int[]) AS v(id, arrears, days_overdue)
      WHERE l.id = v.id
      `,
      [
        leaseArrearsUpdates.map((u) => u.id),
        leaseArrearsUpdates.map((u) => u.arrears),
        leaseArrearsUpdates.map((u) => u.daysOverdue),
      ]
    );
  }

  if (pendingRentalTxs.length > 0) {
    await client.query(
      `
      INSERT INTO property_rental_transactions (
        business_id, property_id, lease_id, tenant_id, sim_day, sim_date,
        rent_billed, service_charge_billed, parking_income, management_fee,
        amount_collected, arrears_delta, is_intercompany, payment_status
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::bigint[], $4::int[], $5::int[], $6::date[],
        $7::numeric[], $8::numeric[], $9::numeric[], $10::numeric[],
        $11::numeric[], $12::numeric[], $13::boolean[], $14::text[]
      )
      `,
      [
        pendingRentalTxs.map(() => propBizId),
        pendingRentalTxs.map((t) => t.property_id),
        pendingRentalTxs.map((t) => t.lease_id),
        pendingRentalTxs.map((t) => t.tenant_id),
        pendingRentalTxs.map(() => simDay),
        pendingRentalTxs.map(() => simDate),
        pendingRentalTxs.map((t) => t.rent_billed),
        pendingRentalTxs.map((t) => t.service_charge_billed),
        pendingRentalTxs.map((t) => t.parking_income),
        pendingRentalTxs.map((t) => t.management_fee),
        pendingRentalTxs.map((t) => t.amount_collected),
        pendingRentalTxs.map((t) => t.arrears_delta),
        pendingRentalTxs.map((t) => t.is_intercompany),
        pendingRentalTxs.map((t) => t.payment_status),
      ]
    );
  }

  if (
    typeof options?.icWarehouseRentFromCairn === "number" &&
    Math.abs(icRentRevenue - options.icWarehouseRentFromCairn) > 0.0001
  ) {
    throw new Error(
      `Intercompany rent mismatch day ${simDay}: prop=${icRentRevenue} vs cairn=${options.icWarehouseRentFromCairn}`
    );
  }

  // 5. Development Projects Progress (CIP capitalization) & Unit Sales
  const projectsRes = await client.query<{
    id: number;
    property_id: number | null;
    project_code: string;
    division: string;
    land_acquisition_cost: string;
    construction_budget: string;
    actual_construction_cost: string;
    cip_inventory_balance: string;
    construction_progress_pct: string;
    total_units: number;
    units_sold: number;
    expected_selling_price: string;
    realized_sales_revenue: string;
    realized_cogs: string;
    priority_level: string;
    status: string;
    expected_completion_day: number;
    delay_days: number;
  }>(
    `
    SELECT
      id, property_id, project_code, division,
      land_acquisition_cost::text, construction_budget::text,
      actual_construction_cost::text, cip_inventory_balance::text,
      construction_progress_pct::text, total_units, units_sold,
      expected_selling_price::text, realized_sales_revenue::text,
      realized_cogs::text, priority_level, status,
      expected_completion_day, delay_days
    FROM development_projects
    WHERE business_id = $1 AND status IN ('under_construction', 'completed', 'launched')
    ORDER BY id ASC
    `,
    [propBizId]
  );

  let cipSpendToday = 0;
  let daySalesRev = 0;
  let dayCostOfSales = 0;
  let salesEventsCount = 0;

  const pendingSales: Array<{
    property_id: number | null;
    project_id: number;
    sale_code: string;
    buyer_name: string;
    unit_label: string;
    sale_price: number;
    cost_of_sales: number;
    development_profit: number;
    division: "commercial" | "residential" | "development";
  }> = [];
  const projectUpdates: Array<{
    id: number;
    actualConst: number;
    cipBal: number;
    progress: number;
    unitsSold: number;
    realizedRev: number;
    realizedCogs: number;
    status: string;
    delayDays: number;
  }> = [];

  for (const dp of projectsRes.rows) {
    const budget = Number(dp.construction_budget);
    let actualConst = Number(dp.actual_construction_cost);
    let cipBal = Number(dp.cip_inventory_balance);
    let progress = Number(dp.construction_progress_pct);
    let unitsSold = dp.units_sold;
    let realizedRev = Number(dp.realized_sales_revenue);
    let realizedCogs = Number(dp.realized_cogs);
    let status = dp.status;
    let delayDays = dp.delay_days;

    if (status === "under_construction" && progress < 100) {
      const priMult =
        dp.priority_level === "high" ? 1.25 : dp.priority_level === "low" ? 0.7 : 1.0;
      const baseSpend = Math.min(
        Math.max(400, budget * 0.0022 * priMult),
        Math.max(0, budget * 1.05 - actualConst)
      );
      const spend = round2(Math.min(prevCash * 0.15, baseSpend * (0.9 + rand() * 0.2)));
      if (spend > 0) {
        cipSpendToday = round4(cipSpendToday + spend);
        actualConst = round2(actualConst + spend);
        cipBal = round2(cipBal + spend);
      }
      const progDelta = Math.max(0.2, (spend / Math.max(1, budget)) * 100);
      progress = round2(Math.min(100, progress + progDelta));
      if (simDay > dp.expected_completion_day && progress < 100) {
        delayDays += 1;
      }
      if (progress >= 100) {
        status = "launched";
      }
    }

    // Completed / launched or near-completion handover sales
    const unsold = Math.max(0, dp.total_units - unitsSold);
    if (
      unsold > 0 &&
      (status === "launched" || status === "completed" || progress >= 75) &&
      simDay % 14 === dp.id % 14
    ) {
      const perUnitSale = round2((Number(dp.expected_selling_price) / Math.max(1, dp.total_units)) * saleMult);
      const perUnitCost = round2(cipBal / Math.max(1, unsold));
      const devProfit = round2(perUnitSale - perUnitCost);
      cipBal = round2(Math.max(0, cipBal - perUnitCost));
      unitsSold += 1;
      realizedRev = round2(realizedRev + perUnitSale);
      realizedCogs = round2(realizedCogs + perUnitCost);
      daySalesRev = round4(daySalesRev + perUnitSale);
      dayCostOfSales = round4(dayCostOfSales + perUnitCost);
      salesEventsCount++;

      pendingSales.push({
        property_id: dp.property_id,
        project_id: dp.id,
        sale_code: `SALE-${dp.project_code}-D${simDay}`,
        buyer_name: `Market Buyer D${simDay}`,
        unit_label: `UNIT-${String(unitsSold).padStart(2, "0")}`,
        sale_price: perUnitSale,
        cost_of_sales: perUnitCost,
        development_profit: devProfit,
        division:
          dp.division === "commercial"
            ? "commercial"
            : dp.division === "residential"
            ? "residential"
            : "development",
      });

      if (unitsSold >= dp.total_units) {
        status = "sold";
      }
    }

    projectUpdates.push({
      id: dp.id,
      actualConst,
      cipBal,
      progress,
      unitsSold,
      realizedRev,
      realizedCogs,
      status,
      delayDays,
    });
  }

  if (pendingSales.length > 0) {
    await client.query(
      `
      INSERT INTO property_sales (
        business_id, property_id, project_id, sale_code,
        sim_day, sim_date, buyer_name, unit_label, units_count,
        sale_price, cost_of_sales, development_profit, division
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::int[], $4::text[],
        $5::int[], $6::date[], $7::text[], $8::text[], $9::int[],
        $10::numeric[], $11::numeric[], $12::numeric[], $13::text[]
      )
      ON CONFLICT (sale_code) DO NOTHING
      `,
      [
        pendingSales.map(() => propBizId),
        pendingSales.map((s) => s.property_id),
        pendingSales.map((s) => s.project_id),
        pendingSales.map((s) => s.sale_code),
        pendingSales.map(() => simDay),
        pendingSales.map(() => simDate),
        pendingSales.map((s) => s.buyer_name),
        pendingSales.map((s) => s.unit_label),
        pendingSales.map(() => 1),
        pendingSales.map((s) => s.sale_price),
        pendingSales.map((s) => s.cost_of_sales),
        pendingSales.map((s) => s.development_profit),
        pendingSales.map((s) => s.division),
      ]
    );
  }

  if (projectUpdates.length > 0) {
    await client.query(
      `
      UPDATE development_projects AS dp
      SET
        actual_construction_cost = v.actual_const,
        cip_inventory_balance = v.cip_bal,
        construction_progress_pct = v.progress,
        units_sold = v.units_sold,
        realized_sales_revenue = v.realized_rev,
        realized_cogs = v.realized_cogs,
        status = v.status,
        delay_days = v.delay_days,
        actual_completion_day = CASE
          WHEN v.status IN ('completed','launched','sold') AND dp.actual_completion_day IS NULL
          THEN $10
          ELSE dp.actual_completion_day
        END
      FROM UNNEST(
        $1::int[], $2::numeric[], $3::numeric[], $4::numeric[],
        $5::int[], $6::numeric[], $7::numeric[], $8::text[], $9::int[]
      ) AS v(id, actual_const, cip_bal, progress, units_sold, realized_rev, realized_cogs, status, delay_days)
      WHERE dp.id = v.id
      `,
      [
        projectUpdates.map((u) => u.id),
        projectUpdates.map((u) => u.actualConst),
        projectUpdates.map((u) => u.cipBal),
        projectUpdates.map((u) => u.progress),
        projectUpdates.map((u) => u.unitsSold),
        projectUpdates.map((u) => u.realizedRev),
        projectUpdates.map((u) => u.realizedCogs),
        projectUpdates.map((u) => u.status),
        projectUpdates.map((u) => u.delayDays),
        simDay,
      ]
    );
  }

  // 6. Operating Expenses, Maintenance Logs, Depreciation & Simulated Market Appraisal
  const budgetScale = Math.max(0.5, (facilityBudget + securityBudget) / 540);
  const maintScale = Math.max(0.25, maintBudget / 450);

  let totalPropOpex = 0;
  let totalMaintCost = 0;
  let totalDepr = 0;
  let totalMarketEst = 0;

  const maintCatalog = [
    ["HVAC Preventive Coil & Chiller Service", "preventive", "Cascade Mechanical Services", 380],
    ["Facade Window & Sealant Inspection", "facility", "Summit Building Care", 290],
    ["24/7 Access Control & Patrol Systems", "security", "Vanguard Commercial Security", 240],
    ["Common Area Electrical & Elevator Tune", "corrective", "Emerald Elevator Corp", 460],
    ["Stormwater & Parking Deck Utilities", "utilities", "Metro Civic Utilities", 315],
  ] as const;

  const pendingMaintLogs: Array<{
    property_id: number;
    maintenance_type: string;
    category: string;
    vendor_name: string;
    cost: number;
    notes: string;
  }> = [];
  const propUpdates: Array<{
    id: number;
    nextAccum: number;
    nextBook: number;
    nextMarket: number;
  }> = [];
  const pendingDailyMetrics: Array<{
    property_id: number;
    total_units: number;
    occupied_units: number;
    vacant_units: number;
    occPct: number;
    rRev: number;
    spRev: number;
    dailyOpex: number;
    propMaint: number;
    noi: number;
    dailyDepr: number;
    nextBook: number;
    nextMarket: number;
    arrears: number;
  }> = [];

  for (let pi = 0; pi < propRowsRes.rows.length; pi++) {
    const p = propRowsRes.rows[pi];
    const dailyOpex = round2(
      (Number(p.monthly_opex_budget) / 30) * budgetScale * (0.94 + rand() * 0.12)
    );
    propOpexMap.set(p.id, dailyOpex);
    totalPropOpex = round4(totalPropOpex + dailyOpex);

    let propMaint = 0;
    if ((simDay + pi) % 3 === 0 && maintBudget > 0) {
      const mt = maintCatalog[(simDay + pi) % maintCatalog.length];
      propMaint = round2(mt[3] * maintScale * (0.85 + rand() * 0.35));
      propMaintMap.set(p.id, propMaint);
      totalMaintCost = round4(totalMaintCost + propMaint);

      pendingMaintLogs.push({
        property_id: p.id,
        maintenance_type: mt[0],
        category: mt[1],
        vendor_name: mt[2],
        cost: propMaint,
        notes: `Scheduled asset maintenance — ${p.property_code}`,
      });
    }

    const dailyDepr =
      Number(p.building_cost_basis) > 0
        ? round2(Number(p.building_cost_basis) / (Math.max(5, p.useful_life_years) * 365))
        : 0;
    const nextAccum = round2(Number(p.accumulated_depreciation) + dailyDepr);
    const nextBook = round2(Math.max(0, Number(p.acquisition_cost) - nextAccum));
    const nextMarket = round2(
      Number(p.estimated_market_value) * (1 + 0.00012 * (0.6 + rand() * 0.8))
    );
    totalDepr = round4(totalDepr + dailyDepr);
    totalMarketEst = round2(totalMarketEst + nextMarket);

    propUpdates.push({
      id: p.id,
      nextAccum,
      nextBook,
      nextMarket,
    });

    const rRev = propRentRev.get(p.id) ?? 0;
    const spRev = propSvcParkRev.get(p.id) ?? 0;
    const noi = round4(rRev + spRev - dailyOpex - propMaint);
    const occPct = p.total_units > 0 ? round2((100 * p.occupied_units) / p.total_units) : 0;

    pendingDailyMetrics.push({
      property_id: p.id,
      total_units: p.total_units,
      occupied_units: p.occupied_units,
      vacant_units: Math.max(0, p.total_units - p.occupied_units),
      occPct,
      rRev,
      spRev,
      dailyOpex,
      propMaint,
      noi,
      dailyDepr,
      nextBook,
      nextMarket,
      arrears: propArrearsMap.get(p.id) ?? 0,
    });
  }

  if (pendingMaintLogs.length > 0) {
    await client.query(
      `
      INSERT INTO property_maintenance_logs (
        business_id, property_id, sim_day, sim_date,
        maintenance_type, category, vendor_name, cost, status, notes
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::int[], $4::date[],
        $5::text[], $6::text[], $7::text[], $8::numeric[], $9::text[], $10::text[]
      )
      `,
      [
        pendingMaintLogs.map(() => propBizId),
        pendingMaintLogs.map((m) => m.property_id),
        pendingMaintLogs.map(() => simDay),
        pendingMaintLogs.map(() => simDate),
        pendingMaintLogs.map((m) => m.maintenance_type),
        pendingMaintLogs.map((m) => m.category),
        pendingMaintLogs.map((m) => m.vendor_name),
        pendingMaintLogs.map((m) => m.cost),
        pendingMaintLogs.map(() => "completed"),
        pendingMaintLogs.map((m) => m.notes),
      ]
    );
  }

  if (propUpdates.length > 0) {
    await client.query(
      `
      UPDATE properties AS p
      SET
        accumulated_depreciation = v.accum,
        current_book_value = v.book,
        estimated_market_value = v.mkt
      FROM UNNEST($1::int[], $2::numeric[], $3::numeric[], $4::numeric[]) AS v(id, accum, book, mkt)
      WHERE p.id = v.id
      `,
      [
        propUpdates.map((u) => u.id),
        propUpdates.map((u) => u.nextAccum),
        propUpdates.map((u) => u.nextBook),
        propUpdates.map((u) => u.nextMarket),
      ]
    );
  }

  if (pendingDailyMetrics.length > 0) {
    await client.query(
      `
      INSERT INTO property_daily_metrics (
        business_id, property_id, sim_day, sim_date, total_units,
        occupied_units, vacant_units, occupancy_rate_pct,
        rental_revenue, service_and_parking_revenue, sales_revenue,
        operating_expenses, maintenance_cost, noi, depreciation_expense,
        book_value, estimated_market_value, arrears_outstanding
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::int[], $4::date[], $5::int[],
        $6::int[], $7::int[], $8::numeric[],
        $9::numeric[], $10::numeric[], $11::numeric[],
        $12::numeric[], $13::numeric[], $14::numeric[], $15::numeric[],
        $16::numeric[], $17::numeric[], $18::numeric[]
      )
      ON CONFLICT (property_id, sim_day) DO NOTHING
      `,
      [
        pendingDailyMetrics.map(() => propBizId),
        pendingDailyMetrics.map((m) => m.property_id),
        pendingDailyMetrics.map(() => simDay),
        pendingDailyMetrics.map(() => simDate),
        pendingDailyMetrics.map((m) => m.total_units),
        pendingDailyMetrics.map((m) => m.occupied_units),
        pendingDailyMetrics.map((m) => m.vacant_units),
        pendingDailyMetrics.map((m) => m.occPct),
        pendingDailyMetrics.map((m) => m.rRev),
        pendingDailyMetrics.map((m) => m.spRev),
        pendingDailyMetrics.map(() => 0),
        pendingDailyMetrics.map((m) => m.dailyOpex),
        pendingDailyMetrics.map((m) => m.propMaint),
        pendingDailyMetrics.map((m) => m.noi),
        pendingDailyMetrics.map((m) => m.dailyDepr),
        pendingDailyMetrics.map((m) => m.nextBook),
        pendingDailyMetrics.map((m) => m.nextMarket),
        pendingDailyMetrics.map((m) => m.arrears),
      ]
    );
  }

  // 7. CRE Debt Interest & Amortization (matching bankingEngine.ts exactly BEFORE bank ticks)
  let icLoanInterest = 0;
  let extLoanInterest = 0;
  let icPrincipalRepaid = 0;
  let extPrincipalRepaid = 0;

  if (bankActive) {
    const finRes = await client.query<{
      pf_id: number;
      is_intercompany_bank: boolean;
      pf_bal: string;
      pf_apy: string;
      bl_bal: string | null;
      bl_apy: string | null;
      bl_status: string | null;
    }>(
      `
      SELECT
        pf.id AS pf_id,
        pf.is_intercompany_bank,
        pf.outstanding_balance::text AS pf_bal,
        pf.interest_rate_apy::text AS pf_apy,
        bl.outstanding_balance::text AS bl_bal,
        bl.interest_rate_apy::text AS bl_apy,
        bl.status AS bl_status
      FROM property_financing pf
      LEFT JOIN bank_loans bl ON bl.id = pf.bank_loan_id
      WHERE pf.business_id = $1 AND pf.status = 'active'
      ORDER BY pf.id ASC
      `,
      [propBizId]
    );

    const finUpdates: Array<{ id: number; bal: number }> = [];
    for (const f of finRes.rows) {
      if (f.is_intercompany_bank && f.bl_status && f.bl_status !== "active") {
        continue;
      }
      const bal = Number(f.bl_bal ?? f.pf_bal);
      const apy = Number(f.bl_apy ?? f.pf_apy);
      if (bal <= 0) continue;

      // Exact same formula as bankingEngine.ts
      const interest = round4((bal * apy) / 365);
      const repay = round4(Math.min(bal, bal * 0.00085));
      const nextBal = round4(Math.max(0, bal - repay));

      if (f.is_intercompany_bank) {
        icLoanInterest = round4(icLoanInterest + interest);
        icPrincipalRepaid = round4(icPrincipalRepaid + repay);
      } else {
        extLoanInterest = round4(extLoanInterest + interest);
        extPrincipalRepaid = round4(extPrincipalRepaid + repay);
      }

      finUpdates.push({ id: f.pf_id, bal: nextBal });
    }

    if (finUpdates.length > 0) {
      await client.query(
        `
        UPDATE property_financing AS pf
        SET
          outstanding_balance = v.bal,
          status = CASE WHEN v.bal <= 0 THEN 'repaid' ELSE pf.status END
        FROM UNNEST($1::int[], $2::numeric[]) AS v(id, bal)
        WHERE pf.id = v.id
        `,
        [finUpdates.map((u) => u.id), finUpdates.map((u) => u.bal)]
      );
    }
  }

  // 8. P&L, Double-Entry Ledger & Reconciled Balance Sheet
  const laborCost = round2(staffCount * 8 * hourlyWage * 0.42);
  const totalInterestExpense = round4(icLoanInterest + extLoanInterest);
  const totalPrincipalRepaid = round4(icPrincipalRepaid + extPrincipalRepaid);

  const rentalRevenueTotal = round4(externalRentalRev + icRentRevenue);
  const netRevenue = round4(rentalRevenueTotal + daySalesRev);
  const cogs = round4(totalPropOpex + totalMaintCost + dayCostOfSales);
  const wasteAndDepr = round4(totalDepr);

  const netProfit = round4(
    netRevenue - cogs - wasteAndDepr - laborCost - hqOverhead - mktCost - totalInterestExpense
  );

  const operatingCashInflow = round4(dayCashCollectedRent + daySalesRev);
  const operatingCashOutflow = round4(
    totalPropOpex + totalMaintCost + laborCost + hqOverhead + mktCost + totalInterestExpense
  );
  const operatingCashFlow = round4(operatingCashInflow - operatingCashOutflow);
  const investingCashFlow = round4(-cipSpendToday);
  const financingCashFlow = round4(-totalPrincipalRepaid);

  const endingCash = round4(prevCash + operatingCashFlow + investingCashFlow + financingCashFlow);
  const endingAr = round4(prevAr + dayArrearsAdded - dayArrearsSettled);
  const endingCip = round4(prevCip + cipSpendToday - dayCostOfSales);
  const endingAccumDepr = round4(prevAccumDepr + totalDepr);
  const endingNetProp = round4(grossPropAssets - endingAccumDepr);
  const totalAssets = round4(endingCash + endingAr + endingCip + endingNetProp);

  const endingTotalDebt = round4(Math.max(0, prevTotalDebt - totalPrincipalRepaid));
  const endingIcDebt = round4(Math.max(0, prevIcDebt - icPrincipalRepaid));
  const totalLiabilities = round4(accountsPayable + secDepLiability + endingTotalDebt);
  const retainedEarnings = round4(prevRetained + netProfit);
  const totalEquity = round4(paidInEquity + retainedEarnings);
  const bsImbalance = round4(totalAssets - (totalLiabilities + totalEquity));

  const cashDelta = round4(endingCash - prevCash);
  const arDelta = round4(endingAr - prevAr);
  const cipDelta = round4(endingCip - prevCip);
  const netPropDelta = round4(endingNetProp - prevNetProp);
  const debtDelta = round4(endingTotalDebt - prevTotalDebt);

  const accountingDrift = round4(
    cashDelta + arDelta + cipDelta + netPropDelta - debtDelta - netProfit
  );

  if (Math.abs(accountingDrift) > 0.001 || Math.abs(bsImbalance) > 0.001) {
    throw new Error(
      `Real estate accounting invariant failed day ${simDay}: drift=${accountingDrift}, bsImbalance=${bsImbalance}`
    );
  }

  // Ledger entries
  const ledgerLines: Array<{
    code: string;
    name: string;
    debit: number;
    credit: number;
    ic: boolean;
    cp: number | null;
    cat: string | null;
  }> = [];

  if (cashDelta >= 0) {
    ledgerLines.push({ code: "1000", name: "Cash", debit: cashDelta, credit: 0, ic: false, cp: null, cat: null });
  } else {
    ledgerLines.push({ code: "1000", name: "Cash", debit: 0, credit: Math.abs(cashDelta), ic: false, cp: null, cat: null });
  }
  if (arDelta > 0) {
    ledgerLines.push({ code: "1100", name: "Tenant Accounts Receivable", debit: arDelta, credit: 0, ic: false, cp: null, cat: null });
  } else if (arDelta < 0) {
    ledgerLines.push({ code: "1100", name: "Tenant Accounts Receivable", debit: 0, credit: Math.abs(arDelta), ic: false, cp: null, cat: null });
  }
  if (cipSpendToday > 0) {
    ledgerLines.push({ code: "1400", name: "Construction in Progress Inventory", debit: cipSpendToday, credit: 0, ic: false, cp: null, cat: null });
  }
  if (dayCostOfSales > 0) {
    ledgerLines.push({ code: "1400", name: "Construction in Progress Inventory", debit: 0, credit: dayCostOfSales, ic: false, cp: null, cat: null });
  }
  if (totalDepr > 0) {
    ledgerLines.push({ code: "1590", name: "Accumulated Depreciation — Properties", debit: 0, credit: totalDepr, ic: false, cp: null, cat: null });
  }
  if (totalPrincipalRepaid > 0) {
    ledgerLines.push({ code: "2100", name: "CRE Debt Payable", debit: totalPrincipalRepaid, credit: 0, ic: false, cp: null, cat: null });
  }
  if (externalRentalRev > 0) {
    ledgerLines.push({ code: "4100", name: "Rental, Service Charge & Parking Revenue", debit: 0, credit: externalRentalRev, ic: false, cp: null, cat: null });
  }
  if (icRentRevenue > 0) {
    ledgerLines.push({ code: "4150", name: "Intercompany Warehouse Lease Revenue", debit: 0, credit: icRentRevenue, ic: true, cp: null, cat: "intercompany_rent" });
  }
  if (daySalesRev > 0) {
    ledgerLines.push({ code: "4200", name: "Property Development Sales Revenue", debit: 0, credit: daySalesRev, ic: false, cp: null, cat: null });
  }
  if (totalPropOpex > 0) {
    ledgerLines.push({ code: "5000", name: "Property Operating Expenses", debit: totalPropOpex, credit: 0, ic: false, cp: null, cat: null });
  }
  if (dayCostOfSales > 0) {
    ledgerLines.push({ code: "5100", name: "Cost of Property Units Sold", debit: dayCostOfSales, credit: 0, ic: false, cp: null, cat: null });
  }
  if (totalMaintCost > 0) {
    ledgerLines.push({ code: "5200", name: "Repairs & Asset Maintenance Expense", debit: totalMaintCost, credit: 0, ic: false, cp: null, cat: null });
  }
  if (totalDepr > 0) {
    ledgerLines.push({ code: "6600", name: "Property Depreciation Expense", debit: totalDepr, credit: 0, ic: false, cp: null, cat: null });
  }
  if (laborCost > 0) {
    ledgerLines.push({ code: "6100", name: "Property & Leasing Staff Labor", debit: laborCost, credit: 0, ic: false, cp: null, cat: null });
  }
  if (hqOverhead > 0) {
    ledgerLines.push({ code: "6200", name: "Asset Management & HQ Overhead", debit: hqOverhead, credit: 0, ic: false, cp: null, cat: null });
  }
  if (mktCost > 0) {
    ledgerLines.push({ code: "6300", name: "Leasing & Brokerage Marketing", debit: mktCost, credit: 0, ic: false, cp: null, cat: null });
  }
  if (extLoanInterest > 0) {
    ledgerLines.push({ code: "6400", name: "External CRE Debt Interest Expense", debit: extLoanInterest, credit: 0, ic: false, cp: null, cat: null });
  }
  if (icLoanInterest > 0) {
    ledgerLines.push({ code: "6510", name: "Intercompany CRE Loan Interest Expense", debit: icLoanInterest, credit: 0, ic: true, cp: bankId, cat: "intercompany_loan_interest" });
  }

  const debitsSum = round4(ledgerLines.reduce((s, l) => s + l.debit, 0));
  const creditsSum = round4(ledgerLines.reduce((s, l) => s + l.credit, 0));
  const ledgerImbalance = round4(debitsSum - creditsSum);
  if (Math.abs(ledgerImbalance) > 0.0001) {
    throw new Error(`Real estate ledger imbalance day ${simDay}: ${ledgerImbalance}`);
  }

  await client.query(
    `
    INSERT INTO daily_business_pnl (
      business_id, sim_day, sim_date, orders_count, gross_revenue, discounts,
      net_revenue, intercompany_revenue, cogs, waste_and_returns_cost,
      labor_cost, rent_and_overhead, marketing_cost, shipping_expense,
      bank_fees_and_interest, intercompany_expense, net_profit, ending_cash,
      accounting_drift
    )
    VALUES ($1,$2,$3::date,$4,$5,0,$5,$6,$7,$8,$9,$10,$11,0,$12,$13,$14,$15,$16)
    ON CONFLICT (business_id, sim_day) DO UPDATE SET
      orders_count = EXCLUDED.orders_count,
      gross_revenue = EXCLUDED.gross_revenue,
      net_revenue = EXCLUDED.net_revenue,
      intercompany_revenue = EXCLUDED.intercompany_revenue,
      cogs = EXCLUDED.cogs,
      waste_and_returns_cost = EXCLUDED.waste_and_returns_cost,
      labor_cost = EXCLUDED.labor_cost,
      rent_and_overhead = EXCLUDED.rent_and_overhead,
      marketing_cost = EXCLUDED.marketing_cost,
      bank_fees_and_interest = EXCLUDED.bank_fees_and_interest,
      intercompany_expense = EXCLUDED.intercompany_expense,
      net_profit = EXCLUDED.net_profit,
      ending_cash = EXCLUDED.ending_cash,
      accounting_drift = EXCLUDED.accounting_drift
    `,
    [
      propBizId,
      simDay,
      simDate,
      billingEventsCount + salesEventsCount,
      netRevenue,
      icRentRevenue,
      cogs,
      wasteAndDepr,
      laborCost,
      hqOverhead,
      mktCost,
      totalInterestExpense,
      icLoanInterest,
      netProfit,
      endingCash,
      accountingDrift,
    ]
  );

  if (ledgerLines.length > 0) {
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
        ledgerLines.map(() => simDay),
        ledgerLines.map((l) => l.code),
        ledgerLines.map((l) => l.name),
        ledgerLines.map((l) => l.debit),
        ledgerLines.map((l) => l.credit),
        ledgerLines.map((l) => l.ic),
        ledgerLines.map((l) => l.cp),
        ledgerLines.map((l) => l.cat),
        ledgerLines.map(() => `Day ${simDay} hawthorne-properties`),
      ]
    );
  }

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
    VALUES ($1,$2,$3::date,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
    ON CONFLICT (business_id, sim_day) DO UPDATE SET
      cash_balance = EXCLUDED.cash_balance,
      accounts_receivable = EXCLUDED.accounts_receivable,
      cip_development_inventory = EXCLUDED.cip_development_inventory,
      gross_property_assets = EXCLUDED.gross_property_assets,
      accumulated_depreciation = EXCLUDED.accumulated_depreciation,
      net_property_assets = EXCLUDED.net_property_assets,
      total_assets = EXCLUDED.total_assets,
      total_debt = EXCLUDED.total_debt,
      intercompany_bank_debt = EXCLUDED.intercompany_bank_debt,
      total_liabilities = EXCLUDED.total_liabilities,
      retained_earnings = EXCLUDED.retained_earnings,
      total_equity = EXCLUDED.total_equity,
      balance_sheet_imbalance = EXCLUDED.balance_sheet_imbalance,
      operating_cash_flow = EXCLUDED.operating_cash_flow,
      investing_cash_flow = EXCLUDED.investing_cash_flow,
      financing_cash_flow = EXCLUDED.financing_cash_flow,
      estimated_portfolio_market_value = EXCLUDED.estimated_portfolio_market_value
    `,
    [
      propBizId,
      simDay,
      simDate,
      endingCash,
      endingAr,
      endingCip,
      grossPropAssets,
      endingAccumDepr,
      endingNetProp,
      totalAssets,
      accountsPayable,
      secDepLiability,
      endingTotalDebt,
      endingIcDebt,
      totalLiabilities,
      paidInEquity,
      retainedEarnings,
      totalEquity,
      bsImbalance,
      operatingCashFlow,
      investingCashFlow,
      financingCashFlow,
      totalMarketEst,
    ]
  );

  await client.query(
    `UPDATE businesses SET cash_balance = $1, current_sim_day = $2 WHERE id = $3`,
    [endingCash, simDay, propBizId]
  );

  const totalUnitsAll = propRowsRes.rows.reduce((s, r) => s + r.total_units, 0);
  const occupiedAll = propRowsRes.rows.reduce((s, r) => s + r.occupied_units, 0);

  return {
    ordersCount: billingEventsCount + salesEventsCount,
    rentalRevenue: rentalRevenueTotal,
    salesRevenue: daySalesRev,
    icRentRevenue,
    icLoanInterestExpense: icLoanInterest,
    netRevenue,
    netProfit,
    endingCash,
    occupancyRatePct: totalUnitsAll > 0 ? round2((100 * occupiedAll) / totalUnitsAll) : 0,
    maxAbsDrift: Math.max(Math.abs(accountingDrift), Math.abs(ledgerImbalance), Math.abs(bsImbalance)),
    propMdrLink: {
      businessId: propBizId,
      slug: "hawthorne-properties",
      mdrAmount: 0,
      endingCash,
      creditLimit: Number(propBiz.credit_limit),
    },
  };
}
