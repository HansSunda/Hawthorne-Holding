import { execSync } from "node:child_process";
import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL.");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await client.query("BEGIN");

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

    await client.query(`
      UPDATE businesses
      SET
        cash_balance = opening_cash,
        current_sim_day = 0;
    `);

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
        updated_at = now()
      WHERE id = 1;
    `);

    await client.query("COMMIT");
    console.log("Reset simulation tables and clock to Day 0.");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    await client.end();
  }

  console.log("Re-seeding Day 0 baseline lots, apparel variants, fleet & bank book...");
  execSync("npx.cmd tsx db/seed.ts", { stdio: "inherit" });

  // Ensure internal treasury accounts remain 0% APY for clean 1:1 elimination
  const postClient = new Client({ connectionString });
  await postClient.connect();
  try {
    await postClient.query(`
      UPDATE bank_accounts
      SET interest_rate_apy = 0.0000
      WHERE account_scope = 'internal_subsidiary';
    `);
  } finally {
    await postClient.end();
  }

  console.log("Reset complete. Holding ready at Day 0 (2026-01-01).");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Reset failed:", err);
    process.exit(1);
  });
