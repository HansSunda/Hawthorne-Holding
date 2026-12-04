import { execSync } from "node:child_process";
import dotenv from "dotenv";
import { Client } from "pg";
import { advanceHoldingSimulation } from "../src/lib/sim/runner";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL.");
  }

  console.log("1/4 Resetting Holding database to Day 0...");
  execSync("npx.cmd tsx db/sim-reset.ts", { stdio: "inherit" });

  // Restore baseline operating levers across all 9 entities
  const client = new Client({ connectionString });
  await client.connect();
  try {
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
          ELSE 3
        END,
        daily_rent_overhead = CASE b.slug
          WHEN 'sterling-vale' THEN 320.00
          ELSE p.daily_rent_overhead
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
          ELSE 35.00
        END,
        updated_at = now()
      FROM businesses b
      WHERE p.business_id = b.id;
    `);
  } finally {
    await client.end();
  }

  console.log("2/4 Running 30-day Baseline (Days 1-30) across 9 subsidiaries...");
  const baselineRes = await advanceHoldingSimulation(30);
  console.log("Baseline summary:", JSON.stringify(baselineRes));

    console.log("3/4 Applying 4 Cross-Sector Management Experiments at Day 30...");
    const expClient = new Client({ connectionString });
    await expClient.connect();
    try {
      await expClient.query("BEGIN");

      const bizRes = await expClient.query<{ id: number; slug: string }>(
        `SELECT id, slug FROM businesses`
      );
      const idBySlug = new Map(bizRes.rows.map((r) => [r.slug, r.id]));

      const experiments = [
        {
          slug: "birch-steam",
          title: "Commuter Repricing (+12%), Morning Promo (5%) & Lean Shift",
          description:
            "Raise Birch & Steam price_multiplier to 1.12, activate 5% commuter promo to measure coffee cross-shopping, and right-size staff_per_shift from 4 to 3.",
          before: { price_multiplier: 1, promo_discount_pct: 0, staff_per_shift: 4, daily_marketing_budget: 35 },
          after: { price_multiplier: 1.12, promo_discount_pct: 5, staff_per_shift: 3, daily_marketing_budget: 45 },
        },
        {
          slug: "linen-loom",
          title: "Boutique Lean Staffing & Targeted 5% Essentials Promo",
          description:
            "Optimize floor shift from 3 to 2 associates, activate a targeted 5% essentials promo, and set marketing to $80/day to improve apparel profitability.",
          before: { price_multiplier: 1, promo_discount_pct: 0, staff_per_shift: 3, daily_marketing_budget: 65 },
          after: { price_multiplier: 1, promo_discount_pct: 5, staff_per_shift: 2, daily_marketing_budget: 80 },
        },
        {
          slug: "cairn-courier",
          title: "Expand Urban Fleet (+4 Drivers) to Protect Inter-Company SLA",
          description:
            "Scale Cairn Courier active_drivers from 11 to 15 (360/day parcel capacity) to absorb weekend apparel drops, rainy delivery surges, and lunch peak.",
          before: { price_multiplier: 1, promo_discount_pct: 0, staff_per_shift: 11, daily_marketing_budget: 30 },
          after: { price_multiplier: 1, promo_discount_pct: 0, staff_per_shift: 15, daily_marketing_budget: 30 },
        },
        {
          slug: "sterling-vale",
          title: "Tighten SME Credit Policy (DSCR >= 1.25x & +8% Risk Spread)",
          description:
            "Raise Sterling & Vale underwriting spread_multiplier to 1.08, increasing minimum DSCR cutoff from 1.15x to 1.25x and lifting SME loan pricing by 8%.",
          before: { price_multiplier: 1, promo_discount_pct: 0, staff_per_shift: 6, daily_marketing_budget: 60 },
          after: { price_multiplier: 1.08, promo_discount_pct: 0, staff_per_shift: 6, daily_marketing_budget: 60 },
        },
      ];

    for (const exp of experiments) {
      const bizId = idBySlug.get(exp.slug)!;
      await expClient.query(
        `
        UPDATE business_operating_params
        SET
          price_multiplier = $1,
          promo_discount_pct = $2,
          staff_per_shift = $3,
          daily_marketing_budget = $4,
          updated_at = now()
        WHERE business_id = $5
        `,
        [
          exp.after.price_multiplier,
          exp.after.promo_discount_pct,
          exp.after.staff_per_shift,
          exp.after.daily_marketing_budget,
          bizId,
        ]
      );

      await expClient.query(
        `
        INSERT INTO management_decisions (
          business_id, sim_day, decision_type, title, description,
          parameter_before, parameter_after, actor_email
        )
        VALUES ($1, 30, 'portfolio_experiment', $2, $3, $4::jsonb, $5::jsonb, 'portfolio-experiment@hawthorne.co')
        `,
        [
          bizId,
          exp.title,
          exp.description,
          JSON.stringify(exp.before),
          JSON.stringify(exp.after),
        ]
      );
    }

    await expClient.query("COMMIT");
  } catch (err) {
    await expClient.query("ROLLBACK");
    throw err;
  } finally {
    await expClient.end();
  }

  console.log("4/4 Running 30-day Post-Experiment Window (Days 31-60)...");
  const postRes = await advanceHoldingSimulation(30);
  console.log("Post-experiment summary:", JSON.stringify(postRes));

  // Query final 60-day verified report
  const reportClient = new Client({ connectionString });
  await reportClient.connect();
  try {
    const recon = await reportClient.query(`
      SELECT
        COUNT(*)::int AS pnl_rows,
        SUM(CASE WHEN audit_status = 'RECONCILED' THEN 1 ELSE 0 END)::int AS reconciled_rows,
        MAX(ABS(accounting_drift))::float8 AS max_drift,
        MAX(ledger_imbalance)::float8 AS max_ledger_imbalance
      FROM v_holding_accounting_reconciliation
    `);

    const consolidation = await reportClient.query(`
      SELECT
        COUNT(*)::int AS days_cnt,
        SUM(total_orders)::int AS total_orders,
        ROUND(SUM(standalone_net_revenue), 2)::float8 AS standalone_net_revenue,
        ROUND(SUM(intercompany_eliminated_revenue), 2)::float8 AS intercompany_eliminated_revenue,
        ROUND(SUM(consolidated_net_revenue), 2)::float8 AS consolidated_net_revenue,
        ROUND(SUM(consolidated_net_profit), 2)::float8 AS consolidated_net_profit,
        MAX(ABS(elimination_variance))::float8 AS max_elim_variance
      FROM v_holding_consolidated_daily
    `);

    const brands60d = await reportClient.query(`
      SELECT
        b.slug,
        b.brand_name,
        b.sector,
        SUM(p.orders_count)::int AS orders_60d,
        ROUND(SUM(p.net_revenue), 2)::float8 AS net_rev_60d,
        ROUND(SUM(p.net_profit), 2)::float8 AS net_profit_60d,
        ROUND(b.cash_balance, 2)::float8 AS ending_cash
      FROM daily_business_pnl p
      JOIN businesses b ON b.id = p.business_id
      GROUP BY b.id, b.slug, b.brand_name, b.sector, b.cash_balance
      ORDER BY b.id
    `);

    const cairnSla = await reportClient.query(`
      SELECT
        CASE WHEN sim_day <= 30 THEN 'Days 01-30 (11 Drivers)' ELSE 'Days 31-60 (15 Drivers)' END AS period,
        ROUND(AVG(on_time_rate_pct), 2)::float8 AS avg_on_time_pct,
        SUM(total_dispatched)::int AS parcels
      FROM fleet_daily_capacity
      WHERE sim_day > 0
      GROUP BY 1
      ORDER BY 1
    `);

    const bankDay60 = await reportClient.query(`
      SELECT
        sim_day,
        ROUND(total_deposits, 2)::float8 AS total_deposits,
        ROUND(total_loans, 2)::float8 AS total_loans,
        ROUND(npl_balance, 2)::float8 AS npl_balance,
        nim_pct::float8 AS nim_pct,
        ldr_pct::float8 AS ldr_pct,
        npl_ratio_pct::float8 AS npl_ratio_pct,
        fee_income_share_pct::float8 AS fee_income_share_pct
      FROM bank_daily_ratios
      WHERE sim_day = 60
      LIMIT 1
    `);

    const cohorts = await reportClient.query(`
      SELECT
        risk_tier,
        loan_count,
        total_outstanding::float8 AS total_outstanding,
        avg_apy_pct::float8 AS avg_apy_pct,
        npl_count,
        npl_ratio_pct::float8 AS npl_ratio_pct
      FROM v_bank_credit_risk_cohorts
      ORDER BY risk_tier
    `);

    const experiments30v30 = await reportClient.query(`
      SELECT
        b.slug,
        ROUND(AVG(CASE WHEN p.sim_day <= 30 THEN p.net_revenue END), 2)::float8 AS pre_avg_rev,
        ROUND(AVG(CASE WHEN p.sim_day > 30 THEN p.net_revenue END), 2)::float8 AS post_avg_rev,
        ROUND(AVG(CASE WHEN p.sim_day <= 30 THEN p.net_profit END), 2)::float8 AS pre_avg_profit,
        ROUND(AVG(CASE WHEN p.sim_day > 30 THEN p.net_profit END), 2)::float8 AS post_avg_profit
      FROM daily_business_pnl p
      JOIN businesses b ON b.id = p.business_id
      WHERE b.slug IN ('birch-steam','alder-roast','rowan-house','linen-loom','wren-stitch','cairn-courier')
      GROUP BY b.slug, b.id
      ORDER BY b.id
    `);

    console.log(
      "\n=== 60-DAY HOLDING CASE STUDY REPORT ===\n" +
        JSON.stringify(
          {
            reconciliation: recon.rows[0],
            consolidation: consolidation.rows[0],
            brands_60d: brands60d.rows,
            cairn_sla: cairnSla.rows,
            bank_day60: bankDay60.rows[0],
            bank_cohorts: cohorts.rows,
            experiments_30v30: experiments30v30.rows,
          },
          null,
          2
        )
    );
  } finally {
    await reportClient.end();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("60-day portfolio simulation failed:", err);
    process.exit(1);
  });
