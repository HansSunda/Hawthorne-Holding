import { Pool, type PoolClient } from "pg";
import { resetRealEstateToDay0 } from "@/lib/sim/resetRealEstate";

let sharedResetPool: Pool | null = null;

function getResetPool(): Pool {
  if (!sharedResetPool) {
    const connectionString =
      process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error("Missing DATABASE_URL environment variable.");
    }
    sharedResetPool = new Pool({ connectionString, max: 2 });
  }
  return sharedResetPool;
}

const EXTERNAL_DEPOSITS = [
  { code: "SV-EXT-DEP-01", scope: "external_sme", name: "Northbridge Timber Supply LLC", balance: 380000, apy: 0.028 },
  { code: "SV-EXT-DEP-02", scope: "external_sme", name: "Cedarhill Packaging Co.", balance: 260000, apy: 0.028 },
  { code: "SV-EXT-DEP-03", scope: "external_sme", name: "Harborview Dairy Cooperative", balance: 510000, apy: 0.030 },
  { code: "SV-EXT-DEP-04", scope: "external_sme", name: "Loomcraft Textile Mill", balance: 430000, apy: 0.029 },
  { code: "SV-EXT-DEP-05", scope: "external_retail", name: "Household Premier Savings Pool A", balance: 420000, apy: 0.024 },
  { code: "SV-EXT-DEP-06", scope: "external_retail", name: "Household Premier Savings Pool B", balance: 340000, apy: 0.024 },
  { code: "SV-EXT-DEP-07", scope: "external_sme", name: "Pacific Grain Merchants", balance: 310000, apy: 0.027 },
  { code: "SV-EXT-DEP-08", scope: "external_retail", name: "Private Wealth Term Account I", balance: 540000, apy: 0.034 },
  { code: "SV-EXT-DEP-09", scope: "external_sme", name: "Beacon Cold Chain Services", balance: 240000, apy: 0.026 },
  { code: "SV-EXT-DEP-10", scope: "external_retail", name: "Mass Retail Checking Pool", balance: 470000, apy: 0.015 },
  { code: "SV-EXT-DEP-11", scope: "external_sme", name: "Alderbrook Ceramic Studio", balance: 150000, apy: 0.025 },
  { code: "SV-EXT-DEP-12", scope: "external_sme", name: "Cascade Green Roasters Supply", balance: 270000, apy: 0.027 },
];

const EXTERNAL_LOANS = [
  { code: "SV-LN-01", name: "Harborview Dairy Fleet Expansion", industry: "Agri-Food", tier: "Prime", score: 758, principal: 340000, ebitda: 185000, dscr: 2.15, ltv: 58, apy: 0.072, originatedDay: -60, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-02", name: "Northbridge Timber Equipment Line", industry: "Forestry", tier: "Prime", score: 742, principal: 310000, ebitda: 162000, dscr: 1.98, ltv: 60, apy: 0.075, originatedDay: -52, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-03", name: "Loomcraft Dye House Upgrade", industry: "Textiles", tier: "Prime", score: 735, principal: 290000, ebitda: 148000, dscr: 1.88, ltv: 62, apy: 0.074, originatedDay: -45, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-04", name: "Pacific Grain Silo Working Cap", industry: "Logistics", tier: "Prime", score: 749, principal: 260000, ebitda: 140000, dscr: 1.92, ltv: 61, apy: 0.073, originatedDay: -38, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-05", name: "Willamette Precision Millworks", industry: "Manufacturing", tier: "Prime", score: 726, principal: 240000, ebitda: 128000, dscr: 1.76, ltv: 64, apy: 0.076, originatedDay: -30, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-06", name: "Astoria Maritime Cold Storage", industry: "Cold Chain", tier: "Prime", score: 731, principal: 250000, ebitda: 132000, dscr: 1.81, ltv: 63, apy: 0.078, originatedDay: -22, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-07", name: "Columbia Solar Rooftop REIT", industry: "Commercial RE", tier: "Prime", score: 722, principal: 250000, ebitda: 130000, dscr: 1.72, ltv: 65, apy: 0.079, originatedDay: -14, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-08", name: "Bellingham Medical Labs", industry: "Healthcare", tier: "Prime", score: 764, principal: 180000, ebitda: 110000, dscr: 2.25, ltv: 55, apy: 0.074, originatedDay: -7, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-09", name: "Cedarhill Corrugated Press", industry: "Packaging", tier: "Standard", score: 678, principal: 225000, ebitda: 94000, dscr: 1.48, ltv: 70, apy: 0.105, originatedDay: -50, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-10", name: "Beacon Cold Chain Van Lease", industry: "Logistics", tier: "Standard", score: 669, principal: 205000, ebitda: 86000, dscr: 1.42, ltv: 72, apy: 0.108, originatedDay: -42, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-11", name: "Cascade Roaster Drum Retrofit", industry: "Coffee Roastery", tier: "Standard", score: 684, principal: 190000, ebitda: 82000, dscr: 1.52, ltv: 69, apy: 0.104, originatedDay: -34, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-12", name: "Alderbrook Kiln Expansion", industry: "Ceramics", tier: "Standard", score: 662, principal: 180000, ebitda: 76000, dscr: 1.38, ltv: 74, apy: 0.111, originatedDay: -24, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-13", name: "Fremont Craft Linen Dyeing", industry: "Apparel", tier: "Standard", score: 658, principal: 165000, ebitda: 72000, dscr: 1.35, ltv: 73, apy: 0.112, originatedDay: -15, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-14", name: "Burnside Regional Bakeries", industry: "Hospitality", tier: "Standard", score: 654, principal: 155000, ebitda: 68000, dscr: 1.33, ltv: 75, apy: 0.114, originatedDay: -6, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-15", name: "Eastside Bakery Seasonal Line", industry: "Foodservice", tier: "Subprime", score: 612, principal: 125000, ebitda: 48000, dscr: 1.24, ltv: 79, apy: 0.154, originatedDay: -20, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-16", name: "Metro Streetwear Pop-Up Bridge", industry: "Retail", tier: "Subprime", score: 604, principal: 115000, ebitda: 45000, dscr: 1.21, ltv: 80, apy: 0.159, originatedDay: -20, dpd: 0, status: "active", allowancePct: 0.005 },
  { code: "SV-LN-17", name: "Dockside Seafood Cold Storage", industry: "Foodservice", tier: "Subprime", score: 596, principal: 105000, ebitda: 41000, dscr: 1.18, ltv: 81, apy: 0.164, originatedDay: -54, dpd: 42, status: "delinquent_30", allowancePct: 0.08 },
  { code: "SV-LN-18", name: "Oakridge Independent Press", industry: "Publishing", tier: "Subprime", score: 590, principal: 95000, ebitda: 38000, dscr: 1.16, ltv: 82, apy: 0.168, originatedDay: -102, dpd: 86, status: "delinquent_30", allowancePct: 0.08 },
];

const REJECTED_BASELINE_APPS = [
  { code: "SV-APP-REJ-01", day: -35, name: "Harborview Express Cafe", industry: "Hospitality", tier: "Subprime", score: 562, amt: 85000, ebitda: 24000, dscr: 0.96, ltv: 84, apy: 0.175, reason: "credit_score_cutoff" },
  { code: "SV-APP-REJ-02", day: -28, name: "Klamath Salvage Freight", industry: "Logistics", tier: "Subprime", score: 602, amt: 140000, ebitda: 36000, dscr: 1.04, ltv: 82, apy: 0.168, reason: "low_dscr" },
  { code: "SV-APP-REJ-03", day: -21, name: "Rainier Boutique Builders", industry: "Construction", tier: "Standard", score: 645, amt: 210000, ebitda: 68000, dscr: 1.28, ltv: 92, apy: 0.118, reason: "high_ltv" },
  { code: "SV-APP-REJ-04", day: -14, name: "Bayside Vinyl Mastering", industry: "Media", tier: "Subprime", score: 574, amt: 65000, ebitda: 19000, dscr: 0.99, ltv: 80, apy: 0.172, reason: "credit_score_cutoff" },
  { code: "SV-APP-REJ-05", day: -8, name: "Glacier Ice Cream Fleet", industry: "Foodservice", tier: "Standard", score: 652, amt: 130000, ebitda: 34000, dscr: 1.08, ltv: 77, apy: 0.114, reason: "low_dscr" },
  { code: "SV-APP-REJ-06", day: -3, name: "Monarch Event Staging", industry: "Events", tier: "Subprime", score: 598, amt: 110000, ebitda: 35000, dscr: 1.19, ltv: 90, apy: 0.165, reason: "high_ltv" },
];

export interface ResetHoldingResult {
  ok: true;
  currentSimDay: number;
  simDate: string;
  seed: number;
}

export async function resetHoldingDataset(options?: {
  seed?: number;
  client?: PoolClient;
}): Promise<ResetHoldingResult> {
  const externalClient = options?.client;
  const baseSeed =
    typeof options?.seed === "number" && Number.isFinite(options.seed) && options.seed > 0
      ? Math.floor(options.seed)
      : 20260101;

  const client = externalClient ?? (await getResetPool().connect());
  const manageTx = !externalClient;

  try {
    if (manageTx) {
      await client.query("BEGIN");
    }

    // 1. Truncate operational & transactional simulation tables (preserve users & static catalogs)
    await client.query(`
      TRUNCATE TABLE
        order_items,
        order_returns,
        shipments,
        orders,
        hourly_queue_metrics,
        staff_shifts,
        daily_business_pnl,
        ledger_entries,
        bank_daily_transactions,
        bank_daily_ratios,
        fleet_daily_capacity,
        decision_spillover_impacts,
        management_decisions,
        inventory_lots,
        variant_inventory,
        bank_accounts,
        bank_loan_applications,
        bank_loans
      RESTART IDENTITY CASCADE;
    `);

    // 2. Reset businesses to Day 0 state & seed
    await client.query(
      `
      UPDATE businesses
      SET
        cash_balance = opening_cash,
        current_sim_day = 0,
        is_auto_running = false,
        seed = $1 + (id - 1);
      `,
      [baseSeed]
    );

    // 3. Reset business_operating_params to Day 0 defaults
    await client.query(`
      UPDATE business_operating_params AS p
      SET
        price_multiplier = 1.0000,
        promo_discount_pct = 0.00,
        staff_per_shift = CASE b.slug
          WHEN 'alder-roast' THEN 3
          WHEN 'birch-steam' THEN 4
          WHEN 'rowan-house' THEN 3
          WHEN 'hearth-sage' THEN 6
          WHEN 'bramble-bowl' THEN 4
          WHEN 'linen-loom' THEN 3
          WHEN 'wren-stitch' THEN 3
          WHEN 'cairn-courier' THEN 11
          WHEN 'sterling-vale' THEN 6
          WHEN 'hawthorne-properties' THEN 8
          ELSE 3
        END,
        daily_marketing_budget = CASE b.slug
          WHEN 'alder-roast' THEN 40.00
          WHEN 'birch-steam' THEN 35.00
          WHEN 'rowan-house' THEN 45.00
          WHEN 'hearth-sage' THEN 75.00
          WHEN 'bramble-bowl' THEN 55.00
          WHEN 'linen-loom' THEN 65.00
          WHEN 'wren-stitch' THEN 85.00
          WHEN 'cairn-courier' THEN 30.00
          WHEN 'sterling-vale' THEN 60.00
          WHEN 'hawthorne-properties' THEN 140.00
          ELSE 35.00
        END,
        daily_rent_overhead = CASE b.slug
          WHEN 'sterling-vale' THEN 320.00
          WHEN 'hawthorne-properties' THEN 380.00
          ELSE p.daily_rent_overhead
        END,
        open_hour = COALESCE((b.hourly_profile->>'open')::INT, 7),
        close_hour = COALESCE((b.hourly_profile->>'close')::INT, 20),
        min_credit_score = 585,
        origination_fee_rate = 0.0150,
        deposit_apy_spread = 0.0000,
        sla_target_multiplier = 1.0000,
        fuel_surcharge_per_km = 0.4800,
        max_stops_per_driver = 24,
        updated_at = now()
      FROM businesses b
      WHERE p.business_id = b.id;
    `);

    // 4. Reset shared customer affinities & global simulation clock
    await client.query(`
      UPDATE customer_brand_affinity
      SET
        total_orders = 0,
        last_visit_day = NULL,
        satisfaction_ema = 4.2500,
        churn_risk = 0.1400;
    `);

    await client.query(`
      UPDATE sim_global_clock
      SET
        current_sim_day = 0,
        sim_date = '2026-01-01',
        is_running = false,
        active_tick_lock = false,
        speed_multiplier = 1.00,
        last_real_tick_at = NULL,
        updated_at = now()
      WHERE id = 1;
    `);

    // 5. Re-seed Day 0 F&B FIFO ingredient lots from existing ingredients table
    await client.query(`
      INSERT INTO inventory_lots (
        business_id, ingredient_id, lot_code, received_day, expires_day,
        qty_received, qty_remaining, unit_cost, spoiled_qty
      )
      SELECT
        business_id,
        id,
        code || '-LOT-000',
        0,
        shelf_life_days,
        ROUND(par_level * 0.88, 2),
        ROUND(par_level * 0.88, 2),
        unit_cost,
        0
      FROM ingredients;
    `);

    // 6. Re-seed Day 0 Clothing variant inventory from product_variants
    await client.query(`
      INSERT INTO variant_inventory (
        variant_id, business_id, qty_on_hand, last_restock_day, days_on_hand
      )
      SELECT
        pv.id,
        p.business_id,
        CASE WHEN pv.size_label IN ('M', 'L') THEN 24 ELSE 15 END,
        0,
        0
      FROM product_variants pv
      JOIN products p ON p.id = pv.product_id;
    `);

    // 7. Re-seed Cairn Courier Day 0 capacity
    const bizRows = await client.query<{
      id: number;
      slug: string;
      brand_name: string;
      opening_cash: string;
    }>(`SELECT id, slug, brand_name, opening_cash::text FROM businesses ORDER BY id ASC`);

    const cairn = bizRows.rows.find((b) => b.slug === "cairn-courier");
    const bank = bizRows.rows.find((b) => b.slug === "sterling-vale");

    if (cairn) {
      await client.query(
        `
        INSERT INTO fleet_daily_capacity (
          business_id, sim_day, active_drivers, max_deliveries_per_day, total_dispatched, on_time_rate_pct
        )
        VALUES ($1, 0, 11, 264, 0, 100.00)
        `,
        [cairn.id]
      );
    }

    // 8. Re-seed Sterling & Vale Bank Day 0 deposits, loans, underwriting & ratios
    if (bank) {
      for (const b of bizRows.rows) {
        if (b.slug === "sterling-vale") continue;
        await client.query(
          `
          INSERT INTO bank_accounts (
            bank_business_id, account_code, account_scope, owner_business_id,
            owner_name, balance, interest_rate_apy, status
          )
          VALUES ($1, $2, 'internal_subsidiary', $3, $4, $5, 0.0000, 'active')
          `,
          [bank.id, `SV-INT-${b.slug.toUpperCase()}`, b.id, b.brand_name, Number(b.opening_cash)]
        );
      }

      for (const dep of EXTERNAL_DEPOSITS) {
        await client.query(
          `
          INSERT INTO bank_accounts (
            bank_business_id, account_code, account_scope, owner_business_id,
            owner_name, balance, interest_rate_apy, status
          )
          VALUES ($1, $2, $3, NULL, $4, $5, $6, 'active')
          `,
          [bank.id, dep.code, dep.scope, dep.name, dep.balance, dep.apy]
        );
      }

      for (let i = 0; i < EXTERNAL_LOANS.length; i++) {
        const ln = EXTERNAL_LOANS[i];
        const allowance = Number((ln.principal * ln.allowancePct).toFixed(4));
        const loanIns = await client.query<{ id: string }>(
          `
          INSERT INTO bank_loans (
            bank_business_id, loan_code, loan_scope, borrower_business_id,
            borrower_name, risk_tier, principal, outstanding_balance,
            interest_rate_apy, originated_day, days_past_due, status,
            allowance_balance, collateral_ltv_pct
          )
          VALUES ($1, $2, 'external_sme', NULL, $3, $4, $5, $5, $6, $7, $8, $9, $10, $11)
          RETURNING id::text
          `,
          [
            bank.id,
            ln.code,
            ln.name,
            ln.tier,
            ln.principal,
            ln.apy,
            ln.originatedDay,
            ln.dpd,
            ln.status,
            allowance,
            ln.ltv,
          ]
        );

        const loanId = Number(loanIns.rows[0].id);
        const origFee = Number((ln.principal * 0.0125).toFixed(4));
        await client.query(
          `
          INSERT INTO bank_loan_applications (
            bank_business_id, application_code, sim_day, applicant_scope,
            borrower_business_id, applicant_name, sector_industry, risk_tier,
            credit_score, requested_amount, annual_ebitda, dscr,
            collateral_ltv_pct, proposed_apy, decision, rejection_reason,
            disbursed_loan_id, origination_fee
          )
          VALUES (
            $1, $2, $3, 'external_sme', NULL, $4, $5, $6,
            $7, $8, $9, $10, $11, $12, 'approved', NULL, $13, $14
          )
          `,
          [
            bank.id,
            `SV-APP-${String(i + 1).padStart(4, "0")}`,
            ln.originatedDay,
            ln.name,
            ln.industry,
            ln.tier,
            ln.score,
            ln.principal,
            ln.ebitda,
            ln.dscr,
            ln.ltv,
            ln.apy,
            loanId,
            origFee,
          ]
        );
      }

      for (const rj of REJECTED_BASELINE_APPS) {
        await client.query(
          `
          INSERT INTO bank_loan_applications (
            bank_business_id, application_code, sim_day, applicant_scope,
            borrower_business_id, applicant_name, sector_industry, risk_tier,
            credit_score, requested_amount, annual_ebitda, dscr,
            collateral_ltv_pct, proposed_apy, decision, rejection_reason,
            disbursed_loan_id, origination_fee
          )
          VALUES (
            $1, $2, $3, 'external_sme', NULL, $4, $5, $6,
            $7, $8, $9, $10, $11, $12, 'rejected', $13, NULL, 0
          )
          `,
          [
            bank.id,
            rj.code,
            rj.day,
            rj.name,
            rj.industry,
            rj.tier,
            rj.score,
            rj.amt,
            rj.ebitda,
            rj.dscr,
            rj.ltv,
            rj.apy,
            rj.reason,
          ]
        );
      }

      // 9. Reset Hawthorne Properties Group to Day 0 & link CRE loans before computing Day 0 bank ratios
      const propBiz = bizRows.rows.find((b) => b.slug === "hawthorne-properties");
      if (propBiz) {
        const brRes = await client.query<{ id: number }>(
          `SELECT id FROM bank_branches WHERE branch_code = 'BR-MAIN' LIMIT 1`
        );
        await resetRealEstateToDay0(client, {
          propBizId: propBiz.id,
          bankId: bank.id,
          cairnId: cairn?.id ?? null,
          mainBranchId: brRes.rows[0]?.id ?? null,
        });
      }

      await client.query(
        `
        INSERT INTO bank_daily_ratios (
          bank_business_id, sim_day, total_deposits, total_loans,
          npl_balance, nim_pct, ldr_pct, npl_ratio_pct, fee_income_share_pct
        )
        SELECT
          $1,
          0,
          COALESCE((SELECT SUM(balance) FROM bank_accounts WHERE bank_business_id = $1), 0),
          COALESCE((SELECT SUM(outstanding_balance) FROM bank_loans WHERE bank_business_id = $1), 0),
          0,
          5.650,
          ROUND(
            COALESCE((SELECT SUM(outstanding_balance) FROM bank_loans WHERE bank_business_id = $1), 0)
            / NULLIF(COALESCE((SELECT SUM(balance) FROM bank_accounts WHERE bank_business_id = $1), 0), 0) * 100.0,
            2
          ),
          0.000,
          0.00
        `,
        [bank.id]
      );
    }

    if (manageTx) {
      await client.query("COMMIT");
    }

    return {
      ok: true,
      currentSimDay: 0,
      simDate: "2026-01-01",
      seed: baseSeed,
    };
  } catch (err) {
    if (manageTx) {
      await client.query("ROLLBACK");
    }
    throw err;
  } finally {
    if (manageTx) {
      client.release();
    }
  }
}
