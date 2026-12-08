import { NextRequest, NextResponse } from "next/server";
import { Pool, type PoolClient } from "pg";
import { requireRole } from "@/lib/auth";
import { logSystemEvent } from "@/lib/systemLog";

export const dynamic = "force-dynamic";

let actionPool: Pool | null = null;
function getPool(): Pool {
  if (!actionPool) {
    const conn = process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
    if (!conn) throw new Error("Missing DATABASE_URL.");
    actionPool = new Pool({ connectionString: conn, max: 3 });
  }
  return actionPool;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

async function postBalancedLedger(
  client: PoolClient,
  businessId: number,
  simDay: number,
  memoPrefix: string,
  lines: Array<{
    code: string;
    name: string;
    debit: number;
    credit: number;
    ic?: boolean;
    cp?: number | null;
    cat?: string | null;
  }>
) {
  const clean = lines.filter((l) => l.debit > 0 || l.credit > 0);
  if (clean.length === 0) return;

  const dSum = round4(clean.reduce((s, l) => s + l.debit, 0));
  const cSum = round4(clean.reduce((s, l) => s + l.credit, 0));
  if (Math.abs(dSum - cSum) > 0.0001) {
    throw new Error(`Ledger imbalance in action (${memoPrefix}): D=${dSum}, C=${cSum}`);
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
      clean.map(() => businessId),
      clean.map(() => simDay),
      clean.map((l) => l.code),
      clean.map((l) => l.name),
      clean.map((l) => round4(l.debit)),
      clean.map((l) => round4(l.credit)),
      clean.map((l) => Boolean(l.ic)),
      clean.map((l) => l.cp ?? null),
      clean.map((l) => l.cat ?? null),
      clean.map(() => `D${simDay} ${memoPrefix}`),
    ]
  );
}

async function applyBalanceSheetDelta(
  client: PoolClient,
  businessId: number,
  simDay: number,
  delta: {
    cash?: number;
    ar?: number;
    cip?: number;
    grossProp?: number;
    accumDepr?: number;
    secDep?: number;
    totalDebt?: number;
    icDebt?: number;
    retained?: number;
    ocf?: number;
    icf?: number;
    fcf?: number;
    marketValDelta?: number;
  }
) {
  const res = await client.query<{
    sim_day: number;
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
    operating_cash_flow: string;
    investing_cash_flow: string;
    financing_cash_flow: string;
    estimated_portfolio_market_value: string;
  }>(
    `
    SELECT *
    FROM property_balance_sheet_daily
    WHERE business_id = $1
    ORDER BY sim_day DESC
    LIMIT 1
    FOR UPDATE
    `,
    [businessId]
  );

  const cur = res.rows[0];
  if (!cur) throw new Error("Missing property_balance_sheet_daily snapshot.");

  const nextCash = round4(Number(cur.cash_balance) + (delta.cash ?? 0));
  const nextAr = round4(Math.max(0, Number(cur.accounts_receivable) + (delta.ar ?? 0)));
  const nextCip = round4(Math.max(0, Number(cur.cip_development_inventory) + (delta.cip ?? 0)));
  const nextGrossProp = round4(Number(cur.gross_property_assets) + (delta.grossProp ?? 0));
  const nextAccumDepr = round4(Number(cur.accumulated_depreciation) + (delta.accumDepr ?? 0));
  const nextNetProp = round4(nextGrossProp - nextAccumDepr);
  const nextAssets = round4(nextCash + nextAr + nextCip + nextNetProp);

  const nextAp = Number(cur.accounts_payable);
  const nextSecDep = round4(Math.max(0, Number(cur.security_deposits_liability) + (delta.secDep ?? 0)));
  const nextDebt = round4(Math.max(0, Number(cur.total_debt) + (delta.totalDebt ?? 0)));
  const nextIcDebt = round4(Math.max(0, Number(cur.intercompany_bank_debt) + (delta.icDebt ?? 0)));
  const nextLiab = round4(nextAp + nextSecDep + nextDebt);

  const paidIn = Number(cur.paid_in_equity);
  const nextRetained = round4(Number(cur.retained_earnings) + (delta.retained ?? 0));
  const nextEquity = round4(paidIn + nextRetained);
  const imbalance = round4(nextAssets - (nextLiab + nextEquity));

  if (Math.abs(imbalance) > 0.001) {
    throw new Error(`Balance sheet invariant check failed: imbalance=${imbalance}`);
  }

  const nextOcf = round4(Number(cur.operating_cash_flow) + (delta.ocf ?? 0));
  const nextIcf = round4(Number(cur.investing_cash_flow) + (delta.icf ?? 0));
  const nextFcf = round4(Number(cur.financing_cash_flow) + (delta.fcf ?? 0));
  const nextMktVal = round2(Number(cur.estimated_portfolio_market_value) + (delta.marketValDelta ?? 0));

  await client.query(
    `
    UPDATE property_balance_sheet_daily
    SET
      cash_balance = $1,
      accounts_receivable = $2,
      cip_development_inventory = $3,
      gross_property_assets = $4,
      accumulated_depreciation = $5,
      net_property_assets = $6,
      total_assets = $7,
      security_deposits_liability = $8,
      total_debt = $9,
      intercompany_bank_debt = $10,
      total_liabilities = $11,
      retained_earnings = $12,
      total_equity = $13,
      balance_sheet_imbalance = $14,
      operating_cash_flow = $15,
      investing_cash_flow = $16,
      financing_cash_flow = $17,
      estimated_portfolio_market_value = $18
    WHERE business_id = $19 AND sim_day = $20
    `,
    [
      nextCash,
      nextAr,
      nextCip,
      nextGrossProp,
      nextAccumDepr,
      nextNetProp,
      nextAssets,
      nextSecDep,
      nextDebt,
      nextIcDebt,
      nextLiab,
      nextRetained,
      nextEquity,
      imbalance,
      nextOcf,
      nextIcf,
      nextFcf,
      nextMktVal,
      businessId,
      cur.sim_day,
    ]
  );

  await client.query(
    `UPDATE businesses SET cash_balance = $1 WHERE id = $2`,
    [nextCash, businessId]
  );
  await client.query(
    `UPDATE bank_accounts SET balance = $1 WHERE owner_business_id = $2 AND account_scope = 'internal_subsidiary'`,
    [nextCash, businessId]
  );
  await client.query(
    `UPDATE daily_business_pnl SET ending_cash = $1 WHERE business_id = $2 AND sim_day = $3`,
    [nextCash, businessId, cur.sim_day]
  );

  return nextCash;
}

export async function POST(req: NextRequest) {
  const auth = await requireRole("manager");
  if (auth.errorResponse || !auth.user) {
    return (
      auth.errorResponse ??
      NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    );
  }
  const actor = auth.user;

  const pool = getPool();
  const client = await pool.connect();

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action ?? "").trim();
    if (!action) {
      return NextResponse.json({ error: "Missing action." }, { status: 400 });
    }

    await client.query("BEGIN");

    const ctxRes = await client.query<{
      prop_id: number;
      cash_balance: string;
      sim_day: number;
      sim_date: string;
      bank_id: number;
      cairn_id: number;
      branch_id: number | null;
    }>(`
      SELECT
        (SELECT id FROM businesses WHERE slug = 'hawthorne-properties' LIMIT 1) AS prop_id,
        (SELECT cash_balance::text FROM businesses WHERE slug = 'hawthorne-properties' LIMIT 1) AS cash_balance,
        (SELECT current_sim_day FROM sim_global_clock WHERE id = 1) AS sim_day,
        (SELECT sim_date::text FROM sim_global_clock WHERE id = 1) AS sim_date,
        (SELECT id FROM businesses WHERE slug = 'sterling-vale' LIMIT 1) AS bank_id,
        (SELECT id FROM businesses WHERE slug = 'cairn-courier' LIMIT 1) AS cairn_id,
        (SELECT id FROM bank_branches WHERE branch_code = 'BR-MAIN' LIMIT 1) AS branch_id
    `);

    const ctx = ctxRes.rows[0];
    if (!ctx?.prop_id || !ctx.bank_id) {
      await client.query("ROLLBACK");
      return NextResponse.json(
        { error: "Real estate or banking subsidiary missing." },
        { status: 404 }
      );
    }

    const propId = ctx.prop_id;
    const bankId = ctx.bank_id;
    const cairnId = ctx.cairn_id;
    const simDay = ctx.sim_day;
    const simDate = ctx.sim_date;
    const currentCash = Number(ctx.cash_balance);

    // 1. Acquire Property from Market Listing
    if (action === "acquire_property") {
      const listingId = Number(body.listingId);
      const loanAmount = Math.max(0, round2(Number(body.loanAmount ?? 0)));
      const listRes = await client.query<{
        id: number;
        listing_code: string;
        property_name: string;
        division: "commercial" | "development" | "residential";
        property_category: string;
        location: string;
        asking_price: string;
        land_share_pct: string;
        total_units: number;
        rentable_sqm: string;
        est_monthly_rent_per_unit: string;
        est_monthly_opex: string;
        est_cap_rate_pct: string;
        is_available: boolean;
      }>(
        `SELECT * FROM property_acquisition_market WHERE id = $1 FOR UPDATE`,
        [listingId]
      );
      const listing = listRes.rows[0];
      if (!listing || !listing.is_available) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Listing is unavailable or does not exist." },
          { status: 404 }
        );
      }

      const askingPrice = Number(listing.asking_price);
      if (loanAmount > askingPrice) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Loan amount cannot exceed acquisition price." },
          { status: 400 }
        );
      }
      const downPayment = round2(askingPrice - loanAmount);
      if (downPayment > currentCash) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `Insufficient cash ($${currentCash.toLocaleString()}) for down payment ($${downPayment.toLocaleString()}).`,
          },
          { status: 400 }
        );
      }

      let disbursedLoanId: number | null = null;
      const apy = 0.066;
      const ltvPct = askingPrice > 0 ? round2((loanAmount / askingPrice) * 100) : 0;
      const estAnnualIncome =
        listing.total_units * Number(listing.est_monthly_rent_per_unit) * 0.85 * 12;
      const estAnnualNoi = Math.max(
        35000,
        estAnnualIncome - Number(listing.est_monthly_opex) * 12
      );
      const estDebtService = loanAmount > 0 ? loanAmount * (apy + 0.025) : 1;
      const dscr = loanAmount > 0 ? round2(estAnnualNoi / estDebtService) : 9.99;

      if (loanAmount > 0) {
        const rejectedReason =
          ltvPct > 75
            ? `LTV ${ltvPct.toFixed(1)}% exceeds Sterling & Vale 75% CRE ceiling`
            : dscr < 1.2
            ? `Projected DSCR ${dscr.toFixed(2)}x below 1.20x minimum`
            : null;

        const appCode = `SV-APP-ACQ-D${simDay}-${listing.id}`;
        if (rejectedReason) {
          await client.query(
            `
            INSERT INTO bank_loan_applications (
              bank_business_id, application_code, sim_day, applicant_scope,
              borrower_business_id, applicant_name, sector_industry, risk_tier,
              credit_score, requested_amount, annual_ebitda, dscr, collateral_ltv_pct,
              proposed_apy, decision, rejection_reason, origination_fee
            )
            VALUES (
              $1, $2, $3, 'internal_credit_line',
              $4, $5, 'Commercial Real Estate', 'Prime',
              740, $6, $7, $8, $9,
              $10, 'rejected', $11, 0
            )
            ON CONFLICT (application_code) DO NOTHING
            `,
            [
              bankId,
              appCode,
              simDay,
              propId,
              `Hawthorne Properties — ${listing.property_name}`,
              loanAmount,
              estAnnualNoi,
              dscr,
              ltvPct,
              apy,
              rejectedReason,
            ]
          );
          await client.query("COMMIT");
          return NextResponse.json(
            { error: `Sterling & Vale Underwriting Rejected: ${rejectedReason}` },
            { status: 400 }
          );
        }

        const loanCode = `SV-CRE-ACQ-D${simDay}-${listing.id}`;
        const loanIns = await client.query<{ id: string }>(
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
          RETURNING id::text
          `,
          [
            bankId,
            loanCode,
            propId,
            `Hawthorne Properties — ${listing.property_name}`,
            loanAmount,
            apy,
            simDay,
            ltvPct,
            ctx.branch_id,
          ]
        );
        disbursedLoanId = Number(loanIns.rows[0].id);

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
            740, $6, $7, $8, $9,
            $10, 'approved', $11, 0
          )
          ON CONFLICT (application_code) DO NOTHING
          `,
          [
            bankId,
            appCode,
            simDay,
            propId,
            `Hawthorne Properties — ${listing.property_name}`,
            loanAmount,
            estAnnualNoi,
            dscr,
            ltvPct,
            apy,
            disbursedLoanId,
          ]
        );

        await client.query(
          `
          INSERT INTO bank_daily_transactions (
            bank_business_id, sim_day, tx_type, is_intercompany,
            counterparty_business_id, loan_id, amount, memo
          )
          VALUES ($1, $2, 'loan_disbursement', true, $3, $4, $5, $6)
          `,
          [
            bankId,
            simDay,
            propId,
            disbursedLoanId,
            loanAmount,
            `CRE acquisition loan disbursement for ${listing.property_name}`,
          ]
        );
      }

      const landVal = round2((askingPrice * Number(listing.land_share_pct)) / 100);
      const bldgVal = round2(askingPrice - landVal);
      const propCode = `HPG-ACQ-${String(listing.id).padStart(2, "0")}`;
      const isLand = listing.property_category === "land_parcel";

      const insProp = await client.query<{ id: number }>(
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
          $10, $11, 0, $9,
          $9, 30, $12, 0,
          0, 0, $13, $14,
          160.00, 650.00, $15,
          0, $16, 'active', true, $17
        )
        RETURNING id
        `,
        [
          propId,
          propCode,
          listing.property_name,
          listing.division,
          listing.property_category,
          listing.location,
          simDay,
          simDate,
          askingPrice,
          landVal,
          bldgVal,
          listing.total_units,
          listing.rentable_sqm,
          listing.est_monthly_rent_per_unit,
          listing.est_monthly_opex,
          isLand ? "held" : "for_lease",
          `Acquired Day ${simDay} (${listing.listing_code})`,
        ]
      );
      const newPropId = insProp.rows[0].id;

      await client.query(
        `UPDATE property_acquisition_market SET is_available = false, acquired_property_id = $1 WHERE id = $2`,
        [newPropId, listing.id]
      );

      if (disbursedLoanId) {
        await client.query(
          `
          INSERT INTO property_financing (
            business_id, property_id, bank_loan_id, facility_code, facility_type,
            lender_name, is_intercompany_bank, principal_amount, outstanding_balance,
            interest_rate_apy, collateral_value, ltv_pct, dscr_at_origination,
            originated_day, maturity_day, status
          )
          VALUES (
            $1, $2, $3, $4, 'acquisition_loan',
            'Sterling & Vale Bank', true, $5, $5,
            $6, $7, $8, $9,
            $10, $11, 'active'
          )
          `,
          [
            propId,
            newPropId,
            disbursedLoanId,
            `HPG-FAC-ACQ-${newPropId}`,
            loanAmount,
            apy,
            askingPrice,
            ltvPct,
            dscr,
            simDay,
            simDay + 1825,
          ]
        );
      }

      await postBalancedLedger(client, propId, simDay, `Acquire ${propCode}`, [
        { code: "1500", name: "Property & Land Fixed Assets", debit: askingPrice, credit: 0 },
        { code: "1000", name: "Cash", debit: 0, credit: downPayment },
        { code: "2100", name: "Intercompany CRE Debt Payable", debit: 0, credit: loanAmount, ic: loanAmount > 0, cp: loanAmount > 0 ? bankId : null },
      ]);

      const nextCash = await applyBalanceSheetDelta(client, propId, simDay, {
        cash: -downPayment,
        grossProp: askingPrice,
        totalDebt: loanAmount,
        icDebt: loanAmount,
        icf: -askingPrice,
        fcf: loanAmount,
        marketValDelta: askingPrice,
      });

      await client.query("COMMIT");
      void logSystemEvent({
        category: "simulation",
        action: "acquire_property",
        actorEmail: actor.email,
        actorRole: actor.role,
        details: { propCode, askingPrice, loanAmount, downPayment, nextCash },
      });
      return NextResponse.json({ ok: true, propertyId: newPropId, nextCash });
    }

    // 2. Create Development Project
    if (action === "create_development_project") {
      const projectName = String(body.projectName ?? "").trim();
      const division = String(body.division ?? "residential") as "commercial" | "development" | "residential";
      const propertyType = String(body.propertyType ?? "Mixed-Use Complex").trim();
      const location = String(body.location ?? "Hawthorne East District").trim();
      const contractorName = String(body.contractorName ?? "Pacific Horizon Builders").trim();
      const landCost = Math.max(0, round2(Number(body.landCost ?? 0)));
      const constructionBudget = Math.max(50000, round2(Number(body.constructionBudget ?? 0)));
      const totalUnits = Math.max(1, Math.round(Number(body.totalUnits ?? 8)));
      const expectedSellingPrice = Math.max(100000, round2(Number(body.expectedSellingPrice ?? 0)));
      const durationDays = Math.max(60, Math.round(Number(body.durationDays ?? 180)));
      const priorityLevel = String(body.priorityLevel ?? "normal") as "high" | "normal" | "low";

      if (!projectName || landCost > currentCash) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: !projectName
              ? "Project name is required."
              : `Insufficient cash for land outlay ($${landCost.toLocaleString()}).`,
          },
          { status: 400 }
        );
      }

      const code = `DEV-${simDay}-${Math.floor(100 + Math.random() * 899)}`;
      const totalCostEst = landCost + constructionBudget;
      const expectedRoi = totalCostEst > 0 ? round2(((expectedSellingPrice - totalCostEst) / totalCostEst) * 100) : 0;

      const ins = await client.query<{ id: number }>(
        `
        INSERT INTO development_projects (
          business_id, project_code, project_name, division, property_type,
          location, contractor_name, land_acquisition_cost, construction_budget,
          actual_construction_cost, cip_inventory_balance, start_day,
          expected_completion_day, delay_days, construction_progress_pct,
          total_units, units_sold, expected_selling_price, expected_roi_pct,
          priority_level, status
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9,
          0, $8, $10,
          $11, 0, 5.00,
          $12, 0, $13, $14,
          $15, 'under_construction'
        )
        RETURNING id
        `,
        [
          propId,
          code,
          projectName,
          division,
          propertyType,
          location,
          contractorName,
          landCost,
          constructionBudget,
          simDay,
          simDay + durationDays,
          totalUnits,
          expectedSellingPrice,
          expectedRoi,
          priorityLevel,
        ]
      );

      if (landCost > 0) {
        await postBalancedLedger(client, propId, simDay, `Dev Land CIP ${code}`, [
          { code: "1400", name: "Construction in Progress Inventory", debit: landCost, credit: 0 },
          { code: "1000", name: "Cash", debit: 0, credit: landCost },
        ]);
        await applyBalanceSheetDelta(client, propId, simDay, {
          cash: -landCost,
          cip: landCost,
          icf: -landCost,
        });
      }

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, projectId: ins.rows[0].id, projectCode: code });
    }

    // 3. Advance / Allocate Construction Draw on Project
    if (action === "advance_project") {
      const projectId = Number(body.projectId);
      const drawAmount = Math.max(0, round2(Number(body.drawAmount ?? 0)));
      const nextStatus = body.status ? String(body.status) : null;
      const nextPriority = body.priorityLevel ? String(body.priorityLevel) : null;

      if (drawAmount > currentCash) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Insufficient cash for requested construction draw." },
          { status: 400 }
        );
      }

      const dpRes = await client.query<{
        id: number;
        project_code: string;
        construction_budget: string;
        actual_construction_cost: string;
        cip_inventory_balance: string;
        construction_progress_pct: string;
        status: string;
        priority_level: string;
      }>(`SELECT * FROM development_projects WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        projectId,
        propId,
      ]);
      const dp = dpRes.rows[0];
      if (!dp) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Project not found." }, { status: 404 });
      }

      const newActual = round2(Number(dp.actual_construction_cost) + drawAmount);
      const newCip = round2(Number(dp.cip_inventory_balance) + drawAmount);
      const budget = Math.max(1, Number(dp.construction_budget));
      const newProg = round2(
        Math.min(
          100,
          Number(dp.construction_progress_pct) + (drawAmount / budget) * 100
        )
      );
      const finalStatus =
        nextStatus ?? (newProg >= 100 && dp.status === "under_construction" ? "launched" : dp.status);

      await client.query(
        `
        UPDATE development_projects
        SET
          actual_construction_cost = $1,
          cip_inventory_balance = $2,
          construction_progress_pct = $3,
          status = $4,
          priority_level = COALESCE($5, priority_level)
        WHERE id = $6
        `,
        [newActual, newCip, newProg, finalStatus, nextPriority, projectId]
      );

      if (drawAmount > 0) {
        await postBalancedLedger(client, propId, simDay, `CIP Draw ${dp.project_code}`, [
          { code: "1400", name: "Construction in Progress Inventory", debit: drawAmount, credit: 0 },
          { code: "1000", name: "Cash", debit: 0, credit: drawAmount },
        ]);
        await applyBalanceSheetDelta(client, propId, simDay, {
          cash: -drawAmount,
          cip: drawAmount,
          icf: -drawAmount,
        });
      }

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, progressPct: newProg, status: finalStatus });
    }

    // 4. Create Lease Contract (External or Intercompany Cairn Courier)
    if (action === "create_lease") {
      const propertyId = Number(body.propertyId);
      const tenantIdInput = body.tenantId ? Number(body.tenantId) : null;
      const newTenantName = String(body.newTenantName ?? "").trim();
      const newTenantType = String(body.newTenantType ?? "corporate") as
        | "corporate"
        | "retail"
        | "industrial"
        | "residential"
        | "intercompany";
      const unitsLeased = Math.max(1, Math.round(Number(body.unitsLeased ?? 1)));
      const monthlyRent = Math.max(100, round2(Number(body.monthlyRent ?? 1500)));
      const monthlyServiceCharge = Math.max(0, round2(Number(body.monthlyServiceCharge ?? 180)));
      const securityDeposit = Math.max(0, round2(Number(body.securityDeposit ?? 0)));
      const durationMonths = Math.max(3, Math.round(Number(body.durationMonths ?? 12)));
      const startNow = body.startNow !== false;

      const propRes = await client.query<{
        id: number;
        total_units: number;
        occupied_units: number;
      }>(`SELECT id, total_units, occupied_units FROM properties WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        propertyId,
        propId,
      ]);
      const prop = propRes.rows[0];
      if (!prop) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Property not found." }, { status: 404 });
      }
      if (prop.occupied_units + unitsLeased > prop.total_units) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `Only ${prop.total_units - prop.occupied_units} vacant units available on this property.`,
          },
          { status: 400 }
        );
      }

      let tenantId = tenantIdInput;
      let isIntercompany = false;
      let counterpartyBizId: number | null = null;

      if (tenantId) {
        const tRes = await client.query<{
          id: number;
          tenant_type: string;
          linked_business_id: number | null;
        }>(`SELECT id, tenant_type, linked_business_id FROM property_tenants WHERE id = $1`, [
          tenantId,
        ]);
        const tRow = tRes.rows[0];
        if (!tRow) {
          await client.query("ROLLBACK");
          return NextResponse.json({ error: "Tenant not found." }, { status: 404 });
        }
        isIntercompany = tRow.tenant_type === "intercompany";
        counterpartyBizId = tRow.linked_business_id ?? (isIntercompany ? cairnId : null);
      } else if (newTenantName) {
        const tCode = `TEN-${simDay}-${Math.floor(100 + Math.random() * 899)}`;
        const tIns = await client.query<{ id: number }>(
          `
          INSERT INTO property_tenants (
            business_id, tenant_code, tenant_name, tenant_type, industry, credit_rating, payment_reliability
          )
          VALUES ($1, $2, $3, $4, 'Commercial Tenant', 'A', 0.9600)
          RETURNING id
          `,
          [propId, tCode, newTenantName, newTenantType]
        );
        tenantId = tIns.rows[0].id;
      } else {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Select a tenant or enter a new tenant name." }, { status: 400 });
      }

      const startDay = startNow ? simDay : simDay + 1;
      const endDay = startDay + durationMonths * 30;
      const leaseCode = `LSE-D${simDay}-${Math.floor(100 + Math.random() * 899)}`;
      const status = startNow ? "active" : "pending";

      await client.query(
        `
        INSERT INTO property_leases (
          business_id, property_id, tenant_id, lease_code, units_leased,
          monthly_rent, monthly_service_charge, security_deposit,
          start_day, end_day, duration_months, is_intercompany,
          counterparty_business_id, arrears_balance, days_overdue, renewal_count, status
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,0,0,0,$14)
        `,
        [
          propId,
          propertyId,
          tenantId,
          leaseCode,
          unitsLeased,
          monthlyRent,
          monthlyServiceCharge,
          securityDeposit,
          startDay,
          endDay,
          durationMonths,
          isIntercompany,
          counterpartyBizId,
          status,
        ]
      );

      if (startNow) {
        await client.query(
          `UPDATE properties SET occupied_units = LEAST(total_units, occupied_units + $1) WHERE id = $2`,
          [unitsLeased, propertyId]
        );
      }

      if (securityDeposit > 0) {
        await postBalancedLedger(client, propId, simDay, `Security Deposit ${leaseCode}`, [
          { code: "1000", name: "Cash", debit: securityDeposit, credit: 0 },
          { code: "2200", name: "Tenant Security Deposits Liability", debit: 0, credit: securityDeposit },
        ]);
        await applyBalanceSheetDelta(client, propId, simDay, {
          cash: securityDeposit,
          secDep: securityDeposit,
          ocf: securityDeposit,
        });
      }

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, leaseCode, status });
    }

    // 5. Renew Lease
    if (action === "renew_lease") {
      const leaseId = Number(body.leaseId);
      const durationMonths = Math.max(3, Math.round(Number(body.durationMonths ?? 12)));
      const newMonthlyRent = body.monthlyRent ? Math.max(100, round2(Number(body.monthlyRent))) : null;

      await client.query(
        `
        UPDATE property_leases
        SET
          end_day = end_day + $1,
          monthly_rent = COALESCE($2, monthly_rent),
          renewal_count = renewal_count + 1,
          status = 'active'
        WHERE id = $3 AND business_id = $4
        `,
        [durationMonths * 30, newMonthlyRent, leaseId, propId]
      );

      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    }

    // 6. Collect Rental Arrears (Cash Settlement of AR, Zero Revenue Double Counting)
    if (action === "collect_arrears") {
      const leaseId = Number(body.leaseId);
      const lRes = await client.query<{
        id: string;
        lease_code: string;
        arrears_balance: string;
      }>(`SELECT id::text, lease_code, arrears_balance::text FROM property_leases WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        leaseId,
        propId,
      ]);
      const lease = lRes.rows[0];
      const arrears = Number(lease?.arrears_balance ?? 0);
      if (!lease || arrears <= 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "No arrears balance to collect." }, { status: 400 });
      }
      const collectAmt = round2(Math.min(arrears, Number(body.amount ?? arrears)));

      await client.query(
        `
        UPDATE property_leases
        SET
          arrears_balance = ROUND(GREATEST(0, arrears_balance - $1), 2),
          days_overdue = CASE WHEN arrears_balance - $1 <= 0.01 THEN 0 ELSE days_overdue END
        WHERE id = $2
        `,
        [collectAmt, leaseId]
      );

      await postBalancedLedger(client, propId, simDay, `Collect AR ${lease.lease_code}`, [
        { code: "1000", name: "Cash", debit: collectAmt, credit: 0 },
        { code: "1100", name: "Tenant Accounts Receivable", debit: 0, credit: collectAmt },
      ]);
      await applyBalanceSheetDelta(client, propId, simDay, {
        cash: collectAmt,
        ar: -collectAmt,
        ocf: collectAmt,
      });

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, collected: collectAmt });
    }

    // 7. Terminate Lease
    if (action === "terminate_lease") {
      const leaseId = Number(body.leaseId);
      const lRes = await client.query<{
        id: string;
        lease_code: string;
        property_id: number;
        units_leased: number;
        security_deposit: string;
        status: string;
      }>(`SELECT * FROM property_leases WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        leaseId,
        propId,
      ]);
      const l = lRes.rows[0];
      if (!l || l.status === "terminated") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Lease not active." }, { status: 404 });
      }
      const dep = Number(l.security_deposit);
      if (dep > currentCash) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Insufficient cash to refund tenant security deposit." },
          { status: 400 }
        );
      }

      await client.query(`UPDATE property_leases SET status = 'terminated' WHERE id = $1`, [leaseId]);
      if (l.status === "active" || l.status === "expiring_soon") {
        await client.query(
          `UPDATE properties SET occupied_units = GREATEST(0, occupied_units - $1) WHERE id = $2`,
          [l.units_leased, l.property_id]
        );
      }
      if (dep > 0) {
        await postBalancedLedger(client, propId, simDay, `Refund Deposit ${l.lease_code}`, [
          { code: "2200", name: "Tenant Security Deposits Liability", debit: dep, credit: 0 },
          { code: "1000", name: "Cash", debit: 0, credit: dep },
        ]);
        await applyBalanceSheetDelta(client, propId, simDay, {
          cash: -dep,
          secDep: -dep,
          ocf: -dep,
        });
      }

      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    }

    // 8. Sell Property Unit from Development Project
    if (action === "sell_property_unit") {
      const projectId = Number(body.projectId);
      const buyerName = String(body.buyerName ?? "Direct Market Buyer").trim();
      const customPrice = body.salePrice ? round2(Number(body.salePrice)) : null;

      const dpRes = await client.query<{
        id: number;
        property_id: number | null;
        project_code: string;
        division: "commercial" | "development" | "residential";
        cip_inventory_balance: string;
        construction_progress_pct: string;
        total_units: number;
        units_sold: number;
        expected_selling_price: string;
        realized_sales_revenue: string;
        realized_cogs: string;
        status: string;
      }>(`SELECT * FROM development_projects WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        projectId,
        propId,
      ]);
      const dp = dpRes.rows[0];
      if (!dp) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Development project not found." }, { status: 404 });
      }
      const remaining = dp.total_units - dp.units_sold;
      if (remaining <= 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "All project units are already sold." }, { status: 400 });
      }
      if (
        Number(dp.construction_progress_pct) < 70 &&
        dp.status !== "completed" &&
        dp.status !== "launched"
      ) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Project must reach >=70% construction completion before unit handovers." },
          { status: 400 }
        );
      }

      const salePrice =
        customPrice && customPrice > 0
          ? customPrice
          : round2(Number(dp.expected_selling_price) / Math.max(1, dp.total_units));
      const costOfSales = round2(Number(dp.cip_inventory_balance) / remaining);
      const devProfit = round2(salePrice - costOfSales);
      const nextUnitIdx = dp.units_sold + 1;
      const saleCode = `SALE-${dp.project_code}-U${nextUnitIdx}-D${simDay}`;

      await client.query(
        `
        INSERT INTO property_sales (
          business_id, property_id, project_id, sale_code,
          sim_day, sim_date, buyer_name, unit_label, units_count,
          sale_price, cost_of_sales, development_profit, division
        )
        VALUES ($1,$2,$3,$4,$5,$6::date,$7,$8,1,$9,$10,$11,$12)
        `,
        [
          propId,
          dp.property_id,
          dp.id,
          saleCode,
          simDay,
          simDate,
          buyerName,
          `UNIT-${String(nextUnitIdx).padStart(2, "0")}`,
          salePrice,
          costOfSales,
          devProfit,
          dp.division,
        ]
      );

      await client.query(
        `
        UPDATE development_projects
        SET
          units_sold = units_sold + 1,
          cip_inventory_balance = ROUND(GREATEST(0, cip_inventory_balance - $1), 2),
          realized_sales_revenue = realized_sales_revenue + $2,
          realized_cogs = realized_cogs + $1,
          status = CASE WHEN units_sold + 1 >= total_units THEN 'sold' ELSE status END
        WHERE id = $3
        `,
        [costOfSales, salePrice, dp.id]
      );

      await postBalancedLedger(client, propId, simDay, `Sale ${saleCode}`, [
        { code: "1000", name: "Cash", debit: salePrice, credit: 0 },
        { code: "4200", name: "Property Development Sales Revenue", debit: 0, credit: salePrice },
        { code: "5100", name: "Cost of Property Units Sold", debit: costOfSales, credit: 0 },
        { code: "1400", name: "Construction in Progress Inventory", debit: 0, credit: costOfSales },
      ]);

      await client.query(
        `
        UPDATE daily_business_pnl
        SET
          orders_count = orders_count + 1,
          gross_revenue = gross_revenue + $1,
          net_revenue = net_revenue + $1,
          cogs = cogs + $2,
          net_profit = net_profit + $3
        WHERE business_id = $4 AND sim_day = $5
        `,
        [salePrice, costOfSales, devProfit, propId, simDay]
      );

      await applyBalanceSheetDelta(client, propId, simDay, {
        cash: salePrice,
        cip: -costOfSales,
        retained: devProfit,
        ocf: salePrice,
      });

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, saleCode, salePrice, devProfit });
    }

    // 9. Log Maintenance / Capital Improvement Activity
    if (action === "log_maintenance") {
      const propertyId = Number(body.propertyId);
      const maintenanceType = String(body.maintenanceType ?? "").trim();
      const category = String(body.category ?? "preventive") as
        | "preventive"
        | "corrective"
        | "capital_improvement"
        | "facility"
        | "security"
        | "utilities";
      const vendorName = String(body.vendorName ?? "Summit Building Care").trim();
      const cost = round2(Number(body.cost ?? 0));
      const notes = String(body.notes ?? "").trim();

      if (!propertyId || !maintenanceType || cost <= 0 || cost > currentCash) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Valid property, maintenance description, positive cost, and sufficient cash required." },
          { status: 400 }
        );
      }

      await client.query(
        `
        INSERT INTO property_maintenance_logs (
          business_id, property_id, sim_day, sim_date,
          maintenance_type, category, vendor_name, cost, status, notes
        )
        VALUES ($1,$2,$3,$4::date,$5,$6,$7,$8,'completed',$9)
        `,
        [propId, propertyId, simDay, simDate, maintenanceType, category, vendorName, cost, notes]
      );

      if (category === "capital_improvement") {
        await client.query(
          `UPDATE properties SET current_book_value = current_book_value + $1, building_cost_basis = building_cost_basis + $1 WHERE id = $2`,
          [cost, propertyId]
        );
        await postBalancedLedger(client, propId, simDay, `CapEx Improvement Prop#${propertyId}`, [
          { code: "1500", name: "Property & Land Fixed Assets", debit: cost, credit: 0 },
          { code: "1000", name: "Cash", debit: 0, credit: cost },
        ]);
        await applyBalanceSheetDelta(client, propId, simDay, {
          cash: -cost,
          grossProp: cost,
          icf: -cost,
        });
      } else {
        await postBalancedLedger(client, propId, simDay, `Maint Expense Prop#${propertyId}`, [
          { code: "5200", name: "Repairs & Asset Maintenance Expense", debit: cost, credit: 0 },
          { code: "1000", name: "Cash", debit: 0, credit: cost },
        ]);
        await client.query(
          `
          UPDATE daily_business_pnl
          SET cogs = cogs + $1, net_profit = net_profit - $1
          WHERE business_id = $2 AND sim_day = $3
          `,
          [cost, propId, simDay]
        );
        await applyBalanceSheetDelta(client, propId, simDay, {
          cash: -cost,
          retained: -cost,
          ocf: -cost,
        });
      }

      await client.query("COMMIT");
      return NextResponse.json({ ok: true });
    }

    // 10. Request CRE Financing from Sterling & Vale Bank (LTV & DSCR Underwriting)
    if (action === "request_cre_financing") {
      const propertyId = body.propertyId ? Number(body.propertyId) : null;
      const facilityType = String(body.facilityType ?? "commercial_mortgage") as
        | "acquisition_loan"
        | "construction_loan"
        | "commercial_mortgage"
        | "refinancing"
        | "working_capital";
      const loanAmount = round2(Number(body.loanAmount ?? 0));
      if (loanAmount <= 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Positive financing amount required." }, { status: 400 });
      }

      const valRows = await client.query<{
        total_market: string;
        total_noi: string;
        existing_debt: string;
      }>(`
        SELECT
          total_estimated_market_value::text AS total_market,
          total_annualized_noi::text AS total_noi,
          (SELECT COALESCE(SUM(outstanding_balance), 0)::text FROM property_financing WHERE business_id = ${propId} AND status = 'active') AS existing_debt
        FROM v_property_investment_valuation
      `);
      const vRow = valRows.rows[0];
      const collateralVal = Number(vRow?.total_market ?? 9000000);
      const totalNoi = Math.max(50000, Number(vRow?.total_noi ?? 500000));
      const existingDebt = Number(vRow?.existing_debt ?? 0);
      const apy = facilityType === "working_capital" ? 0.075 : 0.068;

      const combinedDebt = existingDebt + loanAmount;
      const postLtvPct = collateralVal > 0 ? round2((combinedDebt / collateralVal) * 100) : 100;
      const dscr = round2(totalNoi / Math.max(1, combinedDebt * (apy + 0.025)));
      const rejectedReason =
        postLtvPct > 75
          ? `Portfolio LTV ${postLtvPct.toFixed(1)}% exceeds Sterling & Vale 75% ceiling`
          : dscr < 1.2
          ? `Portfolio DSCR ${dscr.toFixed(2)}x below 1.20x minimum covenant`
          : null;

      const appCode = `SV-APP-CRE-D${simDay}-${Math.floor(100 + Math.random() * 899)}`;
      if (rejectedReason) {
        await client.query(
          `
          INSERT INTO bank_loan_applications (
            bank_business_id, application_code, sim_day, applicant_scope,
            borrower_business_id, applicant_name, sector_industry, risk_tier,
            credit_score, requested_amount, annual_ebitda, dscr, collateral_ltv_pct,
            proposed_apy, decision, rejection_reason, origination_fee
          )
          VALUES (
            $1, $2, $3, 'internal_credit_line',
            $4, 'Hawthorne Properties Group', 'Commercial Real Estate', 'Prime',
            742, $5, $6, $7, $8,
            $9, 'rejected', $10, 0
          )
          `,
          [bankId, appCode, simDay, propId, loanAmount, totalNoi, dscr, postLtvPct, apy, rejectedReason]
        );
        await client.query("COMMIT");
        return NextResponse.json(
          { error: `Sterling & Vale Underwriting Rejected: ${rejectedReason}` },
          { status: 400 }
        );
      }

      const loanCode = `SV-CRE-D${simDay}-${Math.floor(100 + Math.random() * 899)}`;
      const loanIns = await client.query<{ id: string }>(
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
        RETURNING id::text
        `,
        [
          bankId,
          loanCode,
          propId,
          `Hawthorne Properties — ${facilityType.replace(/_/g, " ")}`,
          loanAmount,
          apy,
          simDay,
          postLtvPct,
          ctx.branch_id,
        ]
      );
      const loanId = Number(loanIns.rows[0].id);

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
          $4, 'Hawthorne Properties Group', 'Commercial Real Estate', 'Prime',
          742, $5, $6, $7, $8,
          $9, 'approved', $10, 0
        )
        `,
        [bankId, appCode, simDay, propId, loanAmount, totalNoi, dscr, postLtvPct, apy, loanId]
      );

      await client.query(
        `
        INSERT INTO bank_daily_transactions (
          bank_business_id, sim_day, tx_type, is_intercompany,
          counterparty_business_id, loan_id, amount, memo
        )
        VALUES ($1, $2, 'loan_disbursement', true, $3, $4, $5, $6)
        `,
        [bankId, simDay, propId, loanId, loanAmount, `Sterling & Vale CRE disbursement ${loanCode}`]
      );

      await client.query(
        `
        INSERT INTO property_financing (
          business_id, property_id, bank_loan_id, facility_code, facility_type,
          lender_name, is_intercompany_bank, principal_amount, outstanding_balance,
          interest_rate_apy, collateral_value, ltv_pct, dscr_at_origination,
          originated_day, maturity_day, status
        )
        VALUES (
          $1, $2, $3, $4, $5,
          'Sterling & Vale Bank', true, $6, $6,
          $7, $8, $9, $10,
          $11, $12, 'active'
        )
        `,
        [
          propId,
          propertyId,
          loanId,
          `HPG-FAC-D${simDay}-${loanId}`,
          facilityType,
          loanAmount,
          apy,
          collateralVal,
          postLtvPct,
          dscr,
          simDay,
          simDay + 1825,
        ]
      );

      await postBalancedLedger(client, propId, simDay, `CRE Financing Draw ${loanCode}`, [
        { code: "1000", name: "Cash", debit: loanAmount, credit: 0 },
        { code: "2100", name: "Intercompany CRE Debt Payable", debit: 0, credit: loanAmount, ic: true, cp: bankId },
      ]);
      await applyBalanceSheetDelta(client, propId, simDay, {
        cash: loanAmount,
        totalDebt: loanAmount,
        icDebt: loanAmount,
        fcf: loanAmount,
      });

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, loanCode, ltvPct: postLtvPct, dscr });
    }

    // 11. Repay Loan Principal
    if (action === "repay_loan") {
      const financingId = Number(body.financingId);
      const repayAmount = round2(Number(body.repayAmount ?? 0));

      const fRes = await client.query<{
        id: number;
        facility_code: string;
        bank_loan_id: string | null;
        is_intercompany_bank: boolean;
        outstanding_balance: string;
      }>(`SELECT * FROM property_financing WHERE id = $1 AND business_id = $2 FOR UPDATE`, [
        financingId,
        propId,
      ]);
      const f = fRes.rows[0];
      if (!f || repayAmount <= 0 || repayAmount > Number(f.outstanding_balance) || repayAmount > currentCash) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Invalid principal repayment amount or insufficient cash." },
          { status: 400 }
        );
      }

      const nextBal = round2(Number(f.outstanding_balance) - repayAmount);
      await client.query(
        `
        UPDATE property_financing
        SET
          outstanding_balance = $1::numeric,
          status = CASE WHEN $1::numeric <= 0 THEN 'repaid' ELSE status END
        WHERE id = $2
        `,
        [nextBal, financingId]
      );

      if (f.bank_loan_id) {
        const lid = Number(f.bank_loan_id);
        await client.query(
          `
          UPDATE bank_loans
          SET
            outstanding_balance = ROUND(GREATEST(0, outstanding_balance - $1::numeric), 4),
            cumulative_principal_repaid = cumulative_principal_repaid + $1::numeric,
            status = CASE WHEN outstanding_balance - $1::numeric <= 0.01 THEN 'repaid' ELSE status END
          WHERE id = $2
          `,
          [repayAmount, lid]
        );
        await client.query(
          `
          INSERT INTO bank_daily_transactions (
            bank_business_id, sim_day, tx_type, is_intercompany,
            counterparty_business_id, loan_id, amount, memo
          )
          VALUES ($1, $2, 'principal_repayment', true, $3, $4, $5, $6)
          `,
          [bankId, simDay, propId, lid, repayAmount, `Voluntary CRE principal paydown ${f.facility_code}`]
        );
      }

      await postBalancedLedger(client, propId, simDay, `Repay ${f.facility_code}`, [
        { code: "2100", name: "CRE Debt Payable", debit: repayAmount, credit: 0, ic: f.is_intercompany_bank, cp: f.is_intercompany_bank ? bankId : null },
        { code: "1000", name: "Cash", debit: 0, credit: repayAmount },
      ]);
      await applyBalanceSheetDelta(client, propId, simDay, {
        cash: -repayAmount,
        totalDebt: -repayAmount,
        icDebt: f.is_intercompany_bank ? -repayAmount : 0,
        fcf: -repayAmount,
      });

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, remainingBalance: nextBal });
    }

    // 12. Sell Owned Property Asset (Divestment)
    if (action === "sell_owned_property") {
      const propertyId = Number(body.propertyId);
      const buyerName = String(body.buyerName ?? "Institutional Real Estate Buyer").trim();
      const rationale = String(body.rationale ?? "Portfolio capital recycling").trim();

      const pRes = await client.query<{
        id: number;
        property_code: string;
        property_name: string;
        division: "commercial" | "development" | "residential";
        status: string;
        occupied_units: number;
        total_units: number;
        acquisition_cost: string;
        accumulated_depreciation: string;
        current_book_value: string;
        estimated_market_value: string;
      }>(
        `SELECT * FROM properties WHERE id = $1 AND business_id = $2 FOR UPDATE`,
        [propertyId, propId]
      );
      const prop = pRes.rows[0];
      if (!prop || prop.status !== "active") {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Property is not active or does not exist." },
          { status: 404 }
        );
      }
      if (prop.occupied_units > 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `Cannot sell ${prop.property_code} while ${prop.occupied_units} units have active leases. Terminate or relocate leases first.`,
          },
          { status: 400 }
        );
      }

      const activeDebtRes = await client.query<{ cnt: number }>(
        `SELECT COUNT(*)::int AS cnt FROM property_financing WHERE property_id = $1 AND status = 'active' AND outstanding_balance > 0.01`,
        [propertyId]
      );
      if ((activeDebtRes.rows[0]?.cnt ?? 0) > 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          {
            error: `Repay active CRE mortgage tied to ${prop.property_code} before divesting this asset.`,
          },
          { status: 400 }
        );
      }

      const acqCost = round2(Number(prop.acquisition_cost));
      const accumDepr = round2(Number(prop.accumulated_depreciation));
      const bookVal = round2(Math.max(0, acqCost - accumDepr));
      const estMkt = round2(Number(prop.estimated_market_value));
      const requestedPrice = body.salePrice ? round2(Number(body.salePrice)) : estMkt;
      if (!Number.isFinite(requestedPrice) || requestedPrice <= 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Valid positive disposal sale price required." },
          { status: 400 }
        );
      }

      const salePrice = requestedPrice;
      const gainOrLoss = round2(salePrice - bookVal);
      const saleCode = `DISP-${prop.property_code}-D${simDay}-${Math.floor(100 + Math.random() * 899)}`;

      await client.query(
        `
        UPDATE properties
        SET
          status = 'sold',
          listing_status = 'sold',
          sold_units = total_units,
          for_sale_units = 0,
          current_book_value = 0,
          accumulated_depreciation = 0
        WHERE id = $1
        `,
        [propertyId]
      );

      await client.query(
        `
        INSERT INTO property_sales (
          business_id, property_id, project_id, sale_code,
          sim_day, sim_date, buyer_name, unit_label, units_count,
          sale_price, cost_of_sales, development_profit, division
        )
        VALUES ($1,$2,NULL,$3,$4,$5::date,$6,'WHOLE-ASSET',$7,$8,$9,$10,$11)
        `,
        [
          propId,
          propertyId,
          saleCode,
          simDay,
          simDate,
          buyerName,
          prop.total_units,
          salePrice,
          bookVal,
          gainOrLoss,
          prop.division,
        ]
      );

      const disposalLines: Array<{ code: string; name: string; debit: number; credit: number }> = [
        { code: "1000", name: "Cash", debit: salePrice, credit: 0 },
        { code: "1500", name: "Property & Land Fixed Assets", debit: 0, credit: acqCost },
      ];
      if (accumDepr > 0) {
        disposalLines.push({
          code: "1590",
          name: "Accumulated Depreciation — Properties",
          debit: accumDepr,
          credit: 0,
        });
      }
      if (gainOrLoss >= 0) {
        disposalLines.push({
          code: "4250",
          name: "Property Disposal Revenue / Gain",
          debit: 0,
          credit: gainOrLoss,
        });
      } else {
        disposalLines.push({
          code: "5150",
          name: "Loss on Property Disposal",
          debit: Math.abs(gainOrLoss),
          credit: 0,
        });
      }
      await postBalancedLedger(client, propId, simDay, `Disposal ${saleCode}`, disposalLines);

      await client.query(
        `
        UPDATE daily_business_pnl
        SET
          orders_count = orders_count + 1,
          gross_revenue = gross_revenue + $1,
          net_revenue = net_revenue + $1,
          cogs = cogs + $2,
          net_profit = net_profit + $3
        WHERE business_id = $4 AND sim_day = $5
        `,
        [salePrice, bookVal, gainOrLoss, propId, simDay]
      );

      await applyBalanceSheetDelta(client, propId, simDay, {
        cash: salePrice,
        grossProp: -acqCost,
        accumDepr: -accumDepr,
        retained: gainOrLoss,
        icf: salePrice,
        marketValDelta: -estMkt,
      });

      await client.query(
        `
        INSERT INTO management_decisions (
          business_id, sim_day, decision_type, title, description,
          parameter_before, parameter_after, actor_user_id, actor_email
        )
        VALUES ($1, $2, 'real_estate_property_sale', $3, $4, $5::jsonb, $6::jsonb, $7::uuid, $8)
        `,
        [
          propId,
          simDay,
          `Divest ${prop.property_name} (${prop.property_code})`,
          rationale,
          JSON.stringify({ status: "active", book_value: bookVal, estimated_market_value: estMkt }),
          JSON.stringify({ status: "sold", sale_price: salePrice, gain_or_loss: gainOrLoss, buyer: buyerName }),
          actor.id,
          actor.email,
        ]
      );

      void logSystemEvent({
        category: "decision",
        action: "sell_owned_property",
        actorEmail: actor.email,
        actorRole: actor.role,
        statusCode: 200,
        severity: "info",
        details: { propertyId, saleCode, salePrice, gainOrLoss },
      });

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, saleCode, salePrice, gainOrLoss });
    }

    // 13. Update Tenant Lease Terms (Rent, Service Charge, Duration)
    if (action === "update_lease_terms") {
      const leaseId = Number(body.leaseId);
      const monthlyRent = round2(Number(body.monthlyRent ?? 0));
      const monthlyServiceCharge = Math.max(0, round2(Number(body.monthlyServiceCharge ?? 0)));
      const durationMonths = Math.max(3, Math.round(Number(body.durationMonths ?? 12)));
      const rationale = String(body.rationale ?? "Lease commercial terms renegotiation").trim();

      const lRes = await client.query<{
        id: string;
        lease_code: string;
        monthly_rent: string;
        monthly_service_charge: string;
        duration_months: number;
        start_day: number;
        status: string;
      }>(
        `SELECT id::text, lease_code, monthly_rent::text, monthly_service_charge::text, duration_months, start_day, status FROM property_leases WHERE id = $1 AND business_id = $2 FOR UPDATE`,
        [leaseId, propId]
      );
      const l = lRes.rows[0];
      if (!l || monthlyRent <= 0) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Active lease and positive monthly rent required." },
          { status: 400 }
        );
      }

      const nextEndDay = Math.max(simDay + 30, l.start_day + durationMonths * 30);
      await client.query(
        `
        UPDATE property_leases
        SET
          monthly_rent = $1,
          monthly_service_charge = $2,
          duration_months = $3,
          end_day = $4
        WHERE id = $5
        `,
        [monthlyRent, monthlyServiceCharge, durationMonths, nextEndDay, leaseId]
      );

      await client.query(
        `
        INSERT INTO management_decisions (
          business_id, sim_day, decision_type, title, description,
          parameter_before, parameter_after, actor_user_id, actor_email
        )
        VALUES ($1, $2, 'real_estate_lease_terms', $3, $4, $5::jsonb, $6::jsonb, $7::uuid, $8)
        `,
        [
          propId,
          simDay,
          `Update Lease Terms: ${l.lease_code}`,
          rationale,
          JSON.stringify({
            monthly_rent: Number(l.monthly_rent),
            monthly_service_charge: Number(l.monthly_service_charge),
            duration_months: l.duration_months,
          }),
          JSON.stringify({
            monthly_rent: monthlyRent,
            monthly_service_charge: monthlyServiceCharge,
            duration_months: durationMonths,
          }),
          actor.id,
          actor.email,
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, leaseCode: l.lease_code });
    }

    // 14. Approve or Adjust Development Project Budget & Priority
    if (action === "approve_development_project") {
      const projectId = Number(body.projectId);
      const constructionBudget = body.constructionBudget ? round2(Number(body.constructionBudget)) : null;
      const priorityLevel = body.priorityLevel ? String(body.priorityLevel) : null;
      const rationale = String(body.rationale ?? "Development project approval & budget allocation").trim();

      const dpRes = await client.query<{
        id: number;
        project_code: string;
        project_name: string;
        status: string;
        priority_level: string;
        construction_budget: string;
      }>(
        `SELECT id, project_code, project_name, status, priority_level, construction_budget::text FROM development_projects WHERE id = $1 AND business_id = $2 FOR UPDATE`,
        [projectId, propId]
      );
      const dp = dpRes.rows[0];
      if (!dp) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Development project not found." }, { status: 404 });
      }

      const nextStatus =
        dp.status === "planning" || dp.status === "on_hold" ? "under_construction" : dp.status;
      const nextPriority =
        priorityLevel && ["high", "normal", "low"].includes(priorityLevel)
          ? priorityLevel
          : dp.priority_level;
      const nextBudget =
        constructionBudget && constructionBudget > 0
          ? constructionBudget
          : Number(dp.construction_budget);

      await client.query(
        `
        UPDATE development_projects
        SET status = $1, priority_level = $2, construction_budget = $3
        WHERE id = $4
        `,
        [nextStatus, nextPriority, nextBudget, projectId]
      );

      await client.query(
        `
        INSERT INTO management_decisions (
          business_id, sim_day, decision_type, title, description,
          parameter_before, parameter_after, actor_user_id, actor_email
        )
        VALUES ($1, $2, 'real_estate_project_approval', $3, $4, $5::jsonb, $6::jsonb, $7::uuid, $8)
        `,
        [
          propId,
          simDay,
          `Approve & Allocate ${dp.project_code}`,
          rationale,
          JSON.stringify({
            status: dp.status,
            priority_level: dp.priority_level,
            construction_budget: Number(dp.construction_budget),
          }),
          JSON.stringify({
            status: nextStatus,
            priority_level: nextPriority,
            construction_budget: nextBudget,
          }),
          actor.id,
          actor.email,
        ]
      );

      await client.query("COMMIT");
      return NextResponse.json({ ok: true, projectCode: dp.project_code, status: nextStatus });
    }

    await client.query("ROLLBACK");
    return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (err) {
    await client.query("ROLLBACK");
    const message = err instanceof Error ? err.message : "Action failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    client.release();
  }
}
