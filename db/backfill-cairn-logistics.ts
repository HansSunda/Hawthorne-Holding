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

async function main() {
  const connectionString =
    process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Missing DATABASE_URL_UNPOOLED / DATABASE_URL");
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const checkRes = await client.query<{
      linked: number;
      contracts: number;
    }>(
      `
      SELECT
        (SELECT COUNT(*)::int FROM shipments WHERE route_id IS NOT NULL) AS linked,
        (SELECT COUNT(*)::int FROM logistics_contracts) AS contracts
      `
    );
    const { linked, contracts } = checkRes.rows[0];
    if (linked >= 100000 && contracts >= 18) {
      console.log(`Already backfilled (linked=${linked}, contracts=${contracts}). Skipping.`);
      return;
    }

    // 0. Snapshot invariants
    const preShip = await client.query<{
      cnt: string;
      sum_fee: string;
      sum_fuel: string;
      sum_drv: string;
    }>(
      `
      SELECT
        COUNT(*)::text AS cnt,
        ROUND(SUM(shipping_fee)::numeric, 2)::text AS sum_fee,
        ROUND(SUM(fuel_cost)::numeric, 2)::text AS sum_fuel,
        ROUND(SUM(driver_cost)::numeric, 2)::text AS sum_drv
      FROM shipments
      `
    );
    const preDrift = await client.query<{ max_drift: string }>(
      `SELECT COALESCE(MAX(ABS(accounting_drift)), 0)::text AS max_drift FROM daily_business_pnl`
    );

    const cairnRes = await client.query<{ id: number }>(
      `SELECT id FROM businesses WHERE slug = 'cairn-courier' LIMIT 1`
    );
    const cairnId = cairnRes.rows[0]?.id;
    if (!cairnId) throw new Error("cairn-courier not found.");

    const routeRes = await client.query<{ id: number; route_code: string }>(
      `SELECT id, route_code FROM delivery_routes WHERE business_id = $1 AND is_active = true ORDER BY id`,
      [cairnId]
    );
    const routes = routeRes.rows;
    if (routes.length === 0) throw new Error("delivery_routes not seeded.");

    await client.query("BEGIN");

    // 1. Add 13 realistic staggered B2B 3PL partner contracts across Days 22..345
    const extraContracts: Array<{
      code: string;
      client: string;
      ind: string;
      minShip: number;
      rate: number;
      sla: number;
      startDay: number;
      endDay: number;
      status: string;
      weight: number;
    }> = [
      { code: "3PL-B2B-06", client: "Vanguard Pharma Cold-Chain", ind: "Pharmaceuticals", minShip: 340, rate: 12.20, sla: 97.5, startDay: 22, endDay: 999, status: "active", weight: 1.4 },
      { code: "3PL-B2B-07", client: "Cascade Boutique Wines", ind: "Beverage & Spirits", minShip: 210, rate: 9.80, sla: 94.0, startDay: 44, endDay: 148, status: "paused", weight: 0.7 },
      { code: "3PL-B2B-08", client: "Juniper Home & Ceramics", ind: "Homewares E-Commerce", minShip: 420, rate: 8.60, sla: 93.0, startDay: 65, endDay: 999, status: "active", weight: 1.3 },
      { code: "3PL-B2B-09", client: "Cobalt Office Consumables", ind: "B2B Office Supply", minShip: 180, rate: 7.20, sla: 92.0, startDay: 88, endDay: 205, status: "paused", weight: 0.6 },
      { code: "3PL-B2B-10", client: "Alderbrook Specialty Roasters", ind: "Food & Beverage", minShip: 310, rate: 8.10, sla: 95.0, startDay: 115, endDay: 999, status: "active", weight: 1.1 },
      { code: "3PL-B2B-11", client: "Veridian Diagnostic Labs", ind: "Medical Couriers", minShip: 280, rate: 13.40, sla: 98.0, startDay: 142, endDay: 999, status: "active", weight: 1.2 },
      { code: "3PL-B2B-12", client: "Kestrel Eco Packaging", ind: "Sustainable Packaging", minShip: 240, rate: 7.80, sla: 91.5, startDay: 168, endDay: 268, status: "paused", weight: 0.65 },
      { code: "3PL-B2B-13", client: "Silverline Consumer Audio", ind: "Consumer Electronics", minShip: 390, rate: 10.40, sla: 95.5, startDay: 196, endDay: 999, status: "active", weight: 1.25 },
      { code: "3PL-B2B-14", client: "Willamette Fresh Florists", ind: "Perishable Floral", minShip: 260, rate: 9.20, sla: 96.0, startDay: 225, endDay: 999, status: "active", weight: 0.95 },
      { code: "3PL-B2B-15", client: "Timberline Hardware Direct", ind: "Building Supplies", minShip: 350, rate: 8.95, sla: 93.0, startDay: 254, endDay: 999, status: "active", weight: 1.1 },
      { code: "3PL-B2B-16", client: "Hearthstone Pet Nutrition", ind: "Pet Care Subscriptions", minShip: 410, rate: 8.40, sla: 94.5, startDay: 285, endDay: 999, status: "active", weight: 1.2 },
      { code: "3PL-B2B-17", client: "Monarch Optical Atelier", ind: "Luxury Eyewear", minShip: 190, rate: 11.10, sla: 96.5, startDay: 315, endDay: 999, status: "active", weight: 0.8 },
      { code: "3PL-B2B-18", client: "Solstice Activewear Co.", ind: "DTC Apparel", minShip: 300, rate: 8.75, sla: 94.0, startDay: 342, endDay: 999, status: "active", weight: 0.9 },
    ];

    for (const ct of extraContracts) {
      await client.query(
        `
        INSERT INTO logistics_contracts (
          business_id, contract_code, client_name, industry, monthly_min_shipments,
          rate_per_parcel, sla_target_pct, start_day, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (contract_code) DO NOTHING
        `,
        [cairnId, ct.code, ct.client, ct.ind, ct.minShip, ct.rate, ct.sla, ct.startDay, ct.status]
      );
    }

    const contractRows = await client.query<{
      id: number;
      contract_code: string;
      start_day: number;
      status: string;
    }>(
      `SELECT id, contract_code, start_day, status FROM logistics_contracts WHERE business_id = $1 ORDER BY start_day, id`,
      [cairnId]
    );

    const endDayMap = new Map(extraContracts.map((e) => [e.code, e.endDay]));
    const weightMap = new Map(extraContracts.map((e) => [e.code, e.weight]));
    const contractLifecycles = contractRows.rows.map((r) => ({
      id: r.id,
      code: r.contract_code,
      startDay: r.start_day,
      endDay: endDayMap.get(r.contract_code) ?? 999,
      weight: weightMap.get(r.contract_code) ?? 1.6,
    }));

    // 2. Link route_id + contract_id deterministically in 30-day batches without changing financial columns
    const maxDayRes = await client.query<{ m: number }>(
      `SELECT COALESCE(MAX(sim_day), 366)::int AS m FROM shipments`
    );
    const maxDay = maxDayRes.rows[0]?.m ?? 366;

    const batchSize = 30;
    for (let startD = 1; startD <= maxDay; startD += batchSize) {
      const endD = Math.min(maxDay, startD + batchSize - 1);
      const shRes = await client.query<{
        id: string;
        sim_day: number;
        is_intercompany: boolean;
        distance_km: string;
      }>(
        `
        SELECT id::text, sim_day, is_intercompany, distance_km::text
        FROM shipments
        WHERE sim_day BETWEEN $1 AND $2
        ORDER BY sim_day, id
        `,
        [startD, endD]
      );

      const updIds: number[] = [];
      const updRouteIds: number[] = [];
      const updContractIds: Array<number | null> = [];

      // Track first shipment per new contract to guarantee Cohort Wk 0 activity
      const assignedOnDay = new Map<string, boolean>();

      for (const sh of shRes.rows) {
        const sid = Number(sh.id);
        const dist = Number(sh.distance_km);

        // Route selection aligned roughly to distance profile
        let routeIdx: number;
        if (dist <= 4.5) routeIdx = 0; // RT-CORE
        else if (dist <= 6.0) routeIdx = hashNum(sid * 17) < 0.55 ? 1 : 3; // RT-NORTH / RT-WEST
        else if (dist <= 7.8) routeIdx = hashNum(sid * 31) < 0.5 ? 3 : 4; // RT-WEST / RT-EAST
        else routeIdx = 2; // RT-HARBOR
        const rId = routes[routeIdx % routes.length].id;

        let cId: number | null = null;
        if (!sh.is_intercompany) {
          const activeOnDay = contractLifecycles.filter(
            (c) => c.startDay <= sh.sim_day && c.endDay >= sh.sim_day
          );
          const onboardingToday = activeOnDay.filter(
            (c) => c.startDay === sh.sim_day && !assignedOnDay.get(`${c.id}:${sh.sim_day}`)
          );
          if (onboardingToday.length > 0) {
            cId = onboardingToday[0].id;
            assignedOnDay.set(`${cId}:${sh.sim_day}`, true);
          } else if (activeOnDay.length > 0) {
            const totalW = activeOnDay.reduce((s, c) => s + c.weight, 0);
            let roll = hashNum(sid * 79 + sh.sim_day * 13) * totalW;
            let chosen = activeOnDay[0];
            for (const cand of activeOnDay) {
              roll -= cand.weight;
              if (roll <= 0) {
                chosen = cand;
                break;
              }
            }
            cId = chosen.id;
          }
        }

        updIds.push(sid);
        updRouteIds.push(rId);
        updContractIds.push(cId);
      }

      if (updIds.length > 0) {
        await client.query(
          `
          UPDATE shipments AS s
          SET
            route_id = v.route_id,
            contract_id = v.contract_id
          FROM UNNEST($1::bigint[], $2::int[], $3::int[]) AS v(id, route_id, contract_id)
          WHERE s.id = v.id
          `,
          [updIds, updRouteIds, updContractIds]
        );
      }
    }

    await client.query("COMMIT");

    await client.query("VACUUM FULL ANALYZE shipments;");

    const postShip = await client.query<{
      cnt: string;
      sum_fee: string;
      sum_fuel: string;
      sum_drv: string;
    }>(
      `
      SELECT
        COUNT(*)::text AS cnt,
        ROUND(SUM(shipping_fee)::numeric, 2)::text AS sum_fee,
        ROUND(SUM(fuel_cost)::numeric, 2)::text AS sum_fuel,
        ROUND(SUM(driver_cost)::numeric, 2)::text AS sum_drv
      FROM shipments
      `
    );
    const postDrift = await client.query<{ max_drift: string }>(
      `SELECT COALESCE(MAX(ABS(accounting_drift)), 0)::text AS max_drift FROM daily_business_pnl`
    );

    if (
      postShip.rows[0].cnt !== preShip.rows[0].cnt ||
      postShip.rows[0].sum_fee !== preShip.rows[0].sum_fee ||
      postShip.rows[0].sum_fuel !== preShip.rows[0].sum_fuel ||
      postShip.rows[0].sum_drv !== preShip.rows[0].sum_drv ||
      Number(postDrift.rows[0].max_drift) > 0.0001
    ) {
      throw new Error(
        `CAIRN INVARIANT BREACH! pre=${JSON.stringify(preShip.rows[0])} post=${JSON.stringify(postShip.rows[0])} drift=${postDrift.rows[0].max_drift}`
      );
    }

    const viewBench: Record<string, { rows: number; ms: number }> = {};
    for (const v of [
      "v_cairn_sender_scorecard",
      "v_cairn_shipper_cohort_retention",
      "v_cairn_delivery_latency_stats",
      "v_cairn_sla_volume_correlation",
      "v_cairn_3pl_vs_internal_econ",
      "v_cairn_fleet_unit_economics",
    ]) {
      const t0 = Date.now();
      const r = await client.query<{ c: number }>(`SELECT COUNT(*)::int AS c FROM ${v}`);
      viewBench[v] = { rows: r.rows[0]?.c ?? 0, ms: Date.now() - t0 };
    }

    const sizeRes = await client.query<{ db_mb: string }>(
      `SELECT ROUND((pg_database_size(current_database())::numeric / 1048576.0), 2)::text AS db_mb`
    );

    console.log("CAIRN LOGISTICS BACKFILL COMPLETE:", {
      preShip: preShip.rows[0],
      postShip: postShip.rows[0],
      maxDrift: postDrift.rows[0].max_drift,
      dbSizeMb: sizeRes.rows[0].db_mb,
      viewBench,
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
