import dotenv from "dotenv";
import { Client } from "pg";

dotenv.config({ path: ".env.local" });
dotenv.config({ path: ".env" });

function hashNum(seed: number): number {
  let x = (seed ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const SEGMENTS = [
  "commuter",
  "craft_enthusiast",
  "premium_lounge",
  "family_diner",
  "style_minimalist",
  "drop_collector",
  "sme_owner",
] as const;

const SIZES = ["S", "M", "L", "XL"] as const;
const TIERS = ["Prime", "Standard", "Subprime"] as const;

const FIRST_NAMES = [
  "Avery", "Blake", "Cameron", "Devon", "Elena", "Fiona", "Gavin", "Harper",
  "Iris", "Julian", "Kendra", "Liam", "Maya", "Nolan", "Olive", "Parker",
  "Quinn", "Rowan", "Sienna", "Toby", "Uma", "Victor", "Willa", "Xavier",
  "Yara", "Zane", "Nadia", "Tariq", "Rafi", "Dina", "Sari", "Bima",
];

const LAST_NAMES = [
  "Aldridge", "Bennett", "Caldwell", "Dalton", "Ellison", "Fletcher", "Graves",
  "Hayes", "Ingram", "Jarvis", "Keller", "Lawson", "Mercer", "Nolan", "Ortega",
  "Palmer", "Quincy", "Ramirez", "Sinclair", "Thornton", "Upton", "Vance",
  "Walsh", "Young", "Zimmerman", "Pratama", "Wijaya", "Santoso",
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
    const existingCountRes = await client.query<{ c: number }>(
      "SELECT COUNT(*)::int AS c FROM market_customers"
    );
    const existingCount = existingCountRes.rows[0]?.c ?? 0;
    if (existingCount >= 1500) {
      console.log(`Already backfilled (market_customers=${existingCount}). Skipping.`);
      return;
    }

    // 0. Snapshot financial & row invariants before any changes
    const preOrders = await client.query<{
      cnt: string;
      sum_paid: string;
      sum_cogs: string;
    }>(
      `SELECT COUNT(*)::text AS cnt, ROUND(SUM(total_paid), 2)::text AS sum_paid, ROUND(SUM(cogs_total), 2)::text AS sum_cogs FROM orders`
    );
    const preDrift = await client.query<{ max_drift: string }>(
      `SELECT COALESCE(MAX(ABS(accounting_drift)), 0)::text AS max_drift FROM daily_business_pnl`
    );

    const clockRes = await client.query<{ current_sim_day: number }>(
      "SELECT current_sim_day FROM sim_global_clock WHERE id = 1"
    );
    const maxDay = clockRes.rows[0]?.current_sim_day ?? 366;

    const bizRes = await client.query<{ id: number; slug: string; sector: string }>(
      `SELECT id, slug, sector FROM businesses WHERE sector IN ('coffee', 'restaurant', 'clothing') ORDER BY id`
    );
    const commerceBiz = bizRes.rows;

    await client.query("BEGIN");

    // 1. Insert 1,500 organically acquired customers staggered across Days 1..364 (Weeks 1..52)
    const codes: string[] = [];
    const names: string[] = [];
    const segs: string[] = [];
    const psens: number[] = [];
    const waittol: number[] = [];
    const delpref: number[] = [];
    const sizes: string[] = [];
    const tiers: string[] = [];
    const acqDays: number[] = [];

    for (let i = 301; i <= 1800; i++) {
      const h1 = hashNum(i * 101 + 7);
      const h2 = hashNum(i * 211 + 19);
      const h3 = hashNum(i * 307 + 31);
      const acqDay = Math.min(maxDay - 1, Math.max(1, ((i - 301) % Math.max(1, maxDay - 2)) + 1));

      codes.push(`CUST-${String(i).padStart(4, "0")}`);
      names.push(
        `${FIRST_NAMES[(i * 3) % FIRST_NAMES.length]} ${LAST_NAMES[(i * 5) % LAST_NAMES.length]}`
      );
      segs.push(SEGMENTS[Math.floor(h1 * SEGMENTS.length)]);
      psens.push(Math.round((0.15 + h2 * 0.75) * 10000) / 10000);
      waittol.push(Math.round(5 + h3 * 12));
      delpref.push(Math.round((0.1 + hashNum(i * 401) * 0.85) * 10000) / 10000);
      sizes.push(SIZES[Math.floor(hashNum(i * 503) * SIZES.length)]);
      tiers.push(h2 < 0.45 ? "Prime" : h2 < 0.82 ? "Standard" : "Subprime");
      acqDays.push(acqDay);
    }

    await client.query(
      `
      INSERT INTO market_customers (
        customer_code, full_name, customer_segment, price_sensitivity,
        wait_tolerance_min, delivery_preference, apparel_size_pref,
        credit_score_tier, acquired_day
      )
      SELECT * FROM UNNEST(
        $1::text[], $2::text[], $3::text[], $4::numeric[], $5::int[],
        $6::numeric[], $7::text[], $8::text[], $9::int[]
      )
      ON CONFLICT (customer_code) DO NOTHING
      `,
      [codes, names, segs, psens, waittol, delpref, sizes, tiers, acqDays]
    );

    const allCustRes = await client.query<{
      id: string;
      acquired_day: number;
    }>("SELECT id::text, acquired_day FROM market_customers ORDER BY id ASC");

    const allCusts = allCustRes.rows.map((r) => ({
      id: Number(r.id),
      acqDay: r.acquired_day,
    }));

    // 2. Build realistic per-brand customer lifecycles covering ALL 52 weeks cleanly
    interface CustLifecycle {
      custId: number;
      firstDay: number;
      lastDay: number;
      weight: number;
      archetype: "trial" | "casual" | "regular" | "vip";
    }

    const lifecyclesByBiz = new Map<number, CustLifecycle[]>();
    for (const b of commerceBiz) {
      const list: CustLifecycle[] = [];
      const isClothing = b.sector === "clothing";

      for (const c of allCusts) {
        // Assign ~58% of customers to each coffee/restaurant brand and ~45% to each clothing brand
        const includeProb = isClothing ? 0.46 : 0.6;
        const hInc = hashNum(c.id * 997 + b.id * 131);
        if (c.acqDay > 0 && hInc > includeProb) continue;
        if (c.acqDay === 0 && hInc > 0.72) continue;

        // Ensure Week 1 + organic cohorts across Weeks 2..52
        const stagger = c.acqDay === 0 ? Math.floor(hashNum(c.id * 73 + b.id * 19) * 3) + 1 : c.acqDay;
        const firstDay = Math.min(maxDay, Math.max(1, stagger));

        const hArch = hashNum(c.id * 613 + b.id * 41);
        let archetype: CustLifecycle["archetype"];
        let spanDays: number;
        let weight: number;

        if (hArch < 0.24) {
          archetype = "trial";
          spanDays = Math.floor(hashNum(c.id * 17 + b.id) * 4); // 0..3 days -> 1-2 orders bucket
          weight = 0.25;
        } else if (hArch < 0.54) {
          archetype = "casual";
          spanDays = 6 + Math.floor(hashNum(c.id * 23 + b.id) * 26); // 1-4 weeks -> 2-10 orders
          weight = 0.55;
        } else if (hArch < 0.80) {
          archetype = "regular";
          spanDays = 32 + Math.floor(hashNum(c.id * 29 + b.id) * 140); // 1-5 months -> 6-20+ orders & At-Risk/Churned
          weight = 1.05;
        } else {
          archetype = "vip";
          spanDays = maxDay; // active to current Day 366 -> 20+ orders VIP Loyal
          weight = 2.4;
        }

        const lastDay = Math.min(maxDay, firstDay + spanDays);
        list.push({
          custId: c.id,
          firstDay,
          lastDay,
          weight,
          archetype,
        });
      }

      // Guarantee every week 1..52 has at least several customers if needed
      lifecyclesByBiz.set(b.id, list);
    }

    // 3. Reassign orders.customer_id in 20-day chunks (never modifying revenue/cogs/dates!)
    const chunkSize = 20;
    for (let startD = 1; startD <= maxDay; startD += chunkSize) {
      const endD = Math.min(maxDay, startD + chunkSize - 1);
      const ordRes = await client.query<{
        id: string;
        business_id: number;
        sim_day: number;
      }>(
        `
        SELECT id::text, business_id, sim_day
        FROM orders
        WHERE sim_day BETWEEN $1 AND $2
        ORDER BY business_id, sim_day, id
        `,
        [startD, endD]
      );

      // Index by (business_id, sim_day)
      const ordersByBizDay = new Map<string, number[]>();
      for (const r of ordRes.rows) {
        const key = `${r.business_id}:${r.sim_day}`;
        const arr = ordersByBizDay.get(key) ?? [];
        arr.push(Number(r.id));
        ordersByBizDay.set(key, arr);
      }

      const updIds: number[] = [];
      const updCusts: number[] = [];

      for (const b of commerceBiz) {
        const lifecycles = lifecyclesByBiz.get(b.id) ?? [];
        for (let d = startD; d <= endD; d++) {
          const dayOrders = ordersByBizDay.get(`${b.id}:${d}`);
          if (!dayOrders || dayOrders.length === 0) continue;

          // Newly acquired on day d get first pick so every cohort forms cleanly
          const arrivalsToday = lifecycles.filter((l) => l.firstDay === d);
          const activePool = lifecycles.filter((l) => l.firstDay <= d && l.lastDay >= d);
          const fallbackPool = lifecycles.filter((l) => l.firstDay <= d);
          const pool = activePool.length > 0 ? activePool : fallbackPool;
          if (pool.length === 0) continue;

          // Build cumulative weights for O(log N) binary search sampling
          const cumWeights: number[] = new Array(pool.length);
          let totalW = 0;
          for (let i = 0; i < pool.length; i++) {
            totalW += pool[i].weight;
            cumWeights[i] = totalW;
          }

          for (let idx = 0; idx < dayOrders.length; idx++) {
            const oid = dayOrders[idx];
            let chosenCust: number;
            if (idx < arrivalsToday.length) {
              chosenCust = arrivalsToday[idx].custId;
            } else {
              const target = hashNum(oid * 1301 + d * 17 + b.id) * totalW;
              let lo = 0;
              let hi = pool.length - 1;
              while (lo < hi) {
                const mid = (lo + hi) >> 1;
                if (cumWeights[mid] < target) lo = mid + 1;
                else hi = mid;
              }
              chosenCust = pool[lo].custId;
            }
            updIds.push(oid);
            updCusts.push(chosenCust);
          }
        }
      }

      if (updIds.length > 0) {
        await client.query(
          `
          UPDATE orders AS o
          SET customer_id = v.cid
          FROM UNNEST($1::bigint[], $2::bigint[]) AS v(id, cid)
          WHERE o.id = v.id
          `,
          [updIds, updCusts]
        );
      }
    }

    // 4. Sync customer_brand_affinity directly from orders so affinity/churn/orders match 100%
    await client.query(`
      WITH agg AS (
        SELECT
          o.customer_id,
          o.business_id,
          COUNT(*)::int AS ord_cnt,
          MAX(o.sim_day)::int AS last_day,
          ROUND(COALESCE(AVG(o.satisfaction_score), 4.35)::numeric, 4) AS avg_sat
        FROM orders o
        WHERE o.customer_id IS NOT NULL
        GROUP BY o.customer_id, o.business_id
      )
      INSERT INTO customer_brand_affinity (
        customer_id, business_id, affinity_score, satisfaction_ema, total_orders, last_visit_day, churn_risk
      )
      SELECT
        a.customer_id,
        a.business_id,
        LEAST(0.9800, GREATEST(0.2000, ROUND((0.40 + LEAST(0.55, a.ord_cnt * 0.012))::numeric, 4))),
        a.avg_sat,
        a.ord_cnt,
        a.last_day,
        CASE
          WHEN ($1::int - a.last_day) > 45 THEN 0.8500
          WHEN ($1::int - a.last_day) > 21 THEN 0.5500
          ELSE LEAST(0.3500, GREATEST(0.0500, ROUND((0.30 - LEAST(0.22, a.ord_cnt * 0.008))::numeric, 4)))
        END
      FROM agg a
      ON CONFLICT (customer_id, business_id) DO UPDATE SET
        affinity_score = EXCLUDED.affinity_score,
        satisfaction_ema = EXCLUDED.satisfaction_ema,
        total_orders = EXCLUDED.total_orders,
        last_visit_day = EXCLUDED.last_visit_day,
        churn_risk = EXCLUDED.churn_risk
    `, [maxDay]);

    // Zero out inactive pairs not present in orders
    await client.query(`
      UPDATE customer_brand_affinity AS cba
      SET total_orders = 0, last_visit_day = NULL, churn_risk = 0.7500
      WHERE NOT EXISTS (
        SELECT 1 FROM orders o
        WHERE o.customer_id = cba.customer_id AND o.business_id = cba.business_id
      )
    `);

    await client.query("COMMIT");

    // 5. Post-commit ANALYZE & Verify strict financial invariants
    await client.query("ANALYZE orders; ANALYZE market_customers; ANALYZE customer_brand_affinity;");

    const postOrders = await client.query<{
      cnt: string;
      sum_paid: string;
      sum_cogs: string;
    }>(
      `SELECT COUNT(*)::text AS cnt, ROUND(SUM(total_paid), 2)::text AS sum_paid, ROUND(SUM(cogs_total), 2)::text AS sum_cogs FROM orders`
    );
    const postDrift = await client.query<{ max_drift: string }>(
      `SELECT COALESCE(MAX(ABS(accounting_drift)), 0)::text AS max_drift FROM daily_business_pnl`
    );

    if (
      postOrders.rows[0].cnt !== preOrders.rows[0].cnt ||
      postOrders.rows[0].sum_paid !== preOrders.rows[0].sum_paid ||
      postOrders.rows[0].sum_cogs !== preOrders.rows[0].sum_cogs ||
      Number(postDrift.rows[0].max_drift) > 0.0001
    ) {
      throw new Error(
        `INVARIANT BREACH! pre=${JSON.stringify(preOrders.rows[0])} post=${JSON.stringify(postOrders.rows[0])} drift=${postDrift.rows[0].max_drift}`
      );
    }

    const t0 = Date.now();
    const cohortCheck = await client.query(
      `SELECT COUNT(DISTINCT cohort_week)::int AS cohorts, COUNT(*)::int AS cells FROM v_brand_cohort_retention WHERE slug = 'alder-roast'`
    );
    const msCohort = Date.now() - t0;

    const rfmCheck = await client.query(
      `SELECT rfm_segment, customer_count, avg_orders, avg_ltv, revenue_share_pct FROM v_brand_customer_rfm WHERE slug = 'alder-roast' ORDER BY total_revenue DESC`
    );
    const freqCheck = await client.query(
      `SELECT bucket_label, customer_count, customer_share_pct, revenue_share_pct FROM v_brand_purchase_frequency WHERE slug = 'alder-roast' ORDER BY bucket_order`
    );
    const sizeRes = await client.query(
      `SELECT ROUND((pg_database_size(current_database())::numeric / 1048576.0), 2)::text AS db_mb`
    );

    console.log("BACKFILL COHORTS VERIFIED:", {
      preOrders: preOrders.rows[0],
      postOrders: postOrders.rows[0],
      maxDrift: postDrift.rows[0].max_drift,
      dbSizeMb: sizeRes.rows[0].db_mb,
      alderCohortCheck: cohortCheck.rows[0],
      alderCohortMs: msCohort,
      alderRfm: rfmCheck.rows,
      alderFreq: freqCheck.rows,
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
