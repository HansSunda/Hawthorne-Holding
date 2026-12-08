import dotenv from "dotenv";
import { Pool } from "pg";
import { resetRealEstateToDay0 } from "../src/lib/sim/resetRealEstate";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL");
  }

  const pool = new Pool({ connectionString, max: 1 });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const clockRes = await client.query<{ current_sim_day: number }>(
      `SELECT current_sim_day FROM sim_global_clock WHERE id = 1 FOR UPDATE`
    );
    const currentDay = clockRes.rows[0]?.current_sim_day ?? -1;

    if (currentDay !== 0) {
      console.log(
        `[skip] sim_global_clock.current_sim_day = ${currentDay} (not Day 0). Aborting non-destructively.`
      );
      await client.query("ROLLBACK");
      return;
    }

    const bizRes = await client.query<{ id: number; slug: string }>(
      `SELECT id, slug FROM businesses WHERE slug IN ('hawthorne-properties', 'sterling-vale', 'cairn-courier')`
    );
    const propBizId = bizRes.rows.find((b) => b.slug === "hawthorne-properties")?.id;
    const bankId = bizRes.rows.find((b) => b.slug === "sterling-vale")?.id ?? null;
    const cairnId = bizRes.rows.find((b) => b.slug === "cairn-courier")?.id ?? null;

    if (!propBizId) {
      throw new Error("hawthorne-properties business record not found.");
    }

    const brRes = await client.query<{ id: number }>(
      `SELECT id FROM bank_branches WHERE branch_code = 'BR-MAIN' LIMIT 1`
    );
    const mainBranchId = brRes.rows[0]?.id ?? null;

    const summary = await resetRealEstateToDay0(client, {
      propBizId,
      bankId,
      cairnId,
      mainBranchId,
    });

    // Refresh Day 0 Sterling & Vale bank_daily_ratios so LDR & total_loans include the 2 CRE loans
    if (bankId) {
      await client.query(
        `
        UPDATE bank_daily_ratios
        SET
          total_deposits = COALESCE((SELECT SUM(balance) FROM bank_accounts WHERE bank_business_id = $1), 0),
          total_loans = COALESCE((SELECT SUM(outstanding_balance) FROM bank_loans WHERE bank_business_id = $1 AND status IN ('active','delinquent_30','npl_90')), 0),
          ldr_pct = ROUND(
            COALESCE((SELECT SUM(outstanding_balance) FROM bank_loans WHERE bank_business_id = $1 AND status IN ('active','delinquent_30','npl_90')), 0)
            / NULLIF(COALESCE((SELECT SUM(balance) FROM bank_accounts WHERE bank_business_id = $1), 0), 0) * 100.0,
            2
          )
        WHERE bank_business_id = $1 AND sim_day = 0
        `,
        [bankId]
      );
    }

    await client.query("COMMIT");
    console.log("[ok] Synchronized Hawthorne Properties to Day 0:", summary);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
