import { Pool } from "pg";
import { simulateFnbDay } from "@/lib/sim/fnbEngine";
import { simulateClothingDay } from "@/lib/sim/clothingEngine";
import { simulateLogisticsDay } from "@/lib/sim/logisticsEngine";
import { simulateBankingDay } from "@/lib/sim/bankingEngine";

let sharedPool: Pool | null = null;

function getPool(): Pool {
  if (!sharedPool) {
    const connectionString =
      process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
    if (!connectionString) {
      throw new Error("Missing DATABASE_URL environment variable.");
    }
    sharedPool = new Pool({ connectionString, max: 3 });
  }
  return sharedPool;
}

export interface SimulationRunResult {
  fromDay: number;
  toDay: number;
  simDate: string;
  brandsSimulated: number;
  totalOrders: number;
  totalShipments: number;
  onTimeRatePct: number;
  totalNetRevenue: number;
  intercompanyEliminated: number;
  consolidatedNetRevenue: number;
  totalNetProfit: number;
  nimPct: number;
  ldrPct: number;
  nplRatioPct: number;
  maxAbsDrift: number;
  durationMs: number;
}

export async function advanceHoldingSimulation(
  requestedDays: number
): Promise<SimulationRunResult> {
  const days = Math.max(1, Math.min(30, Math.floor(requestedDays)));
  const started = Date.now();
  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const clockRes = await client.query<{
      current_sim_day: number;
      sim_date: string;
    }>(
      `SELECT current_sim_day, sim_date::text AS sim_date FROM sim_global_clock WHERE id = 1 FOR UPDATE`
    );

    const clock = clockRes.rows[0];
    if (!clock) {
      throw new Error("sim_global_clock row id=1 not found.");
    }

    const fromDay = clock.current_sim_day + 1;
    let currentDay = clock.current_sim_day;
    let currentDateObj = new Date(`${clock.sim_date}T00:00:00Z`);

    let totalOrders = 0;
    let totalShipments = 0;
    let lastOnTimeRatePct = 100;
    let totalStandaloneRev = 0;
    let totalIntercompanyElim = 0;
    let totalNetProfit = 0;
    let lastNim = 0;
    let lastLdr = 0;
    let lastNpl = 0;
    let maxAbsDrift = 0;
    let brandsSimulated = 0;

    for (let i = 0; i < days; i++) {
      currentDay += 1;
      currentDateObj = new Date(currentDateObj.getTime() + 86400000);
      const simDateStr = currentDateObj.toISOString().slice(0, 10);

      // 1. F&B Sector (3 Coffee + 2 Restaurant)
      const fnbRes = await simulateFnbDay(client, currentDay, simDateStr);

      // 2. Clothing Sector (2 Apparel Brands)
      const clothRes = await simulateClothingDay(client, currentDay, simDateStr);

      // 3. Logistics Sector (Cairn Courier Co. — intercompany deliveries + 3PL + SLA impact)
      const allInternalDeliveries = [
        ...fnbRes.deliveries,
        ...clothRes.deliveries,
      ];
      const logRes = await simulateLogisticsDay(
        client,
        currentDay,
        simDateStr,
        allInternalDeliveries
      );

      // 4. Commercial Banking Sector (Sterling & Vale — internal MDR/treasury + external DPK/loans)
      const allSubsidiaryLinks = [
        ...fnbRes.mdrLinks,
        ...clothRes.mdrLinks,
        logRes.cairnMdrLink,
      ];
      const bankRes = await simulateBankingDay(
        client,
        currentDay,
        simDateStr,
        allSubsidiaryLinks
      );

      brandsSimulated = fnbRes.brandsSimulated + clothRes.brandsSimulated + 2;
      totalOrders += fnbRes.totalOrders + clothRes.totalOrders;
      totalShipments += logRes.totalShipments;
      lastOnTimeRatePct = logRes.onTimeRatePct;

      const dayStandaloneRev =
        fnbRes.totalNetRevenue +
        clothRes.totalNetRevenue +
        logRes.intercompanyRevenue +
        logRes.externalRevenue +
        bankRes.mdrIncome +
        bankRes.loanInterestIncome;
      const dayIntercompany = logRes.intercompanyRevenue + bankRes.mdrIncome;
      const dayProfit =
        fnbRes.totalNetProfit +
        clothRes.totalNetProfit +
        logRes.netProfit +
        bankRes.netProfit;

      totalStandaloneRev =
        Math.round((totalStandaloneRev + dayStandaloneRev) * 10000) / 10000;
      totalIntercompanyElim =
        Math.round((totalIntercompanyElim + dayIntercompany) * 10000) / 10000;
      totalNetProfit =
        Math.round((totalNetProfit + dayProfit) * 10000) / 10000;

      lastNim = bankRes.nimPct;
      lastLdr = bankRes.ldrPct;
      lastNpl = bankRes.nplRatioPct;

      maxAbsDrift = Math.max(
        maxAbsDrift,
        fnbRes.maxAbsDrift,
        clothRes.maxAbsDrift,
        logRes.maxAbsDrift,
        bankRes.maxAbsDrift
      );
    }

    const finalSimDate = currentDateObj.toISOString().slice(0, 10);
    await client.query(
      `
      UPDATE sim_global_clock
      SET
        current_sim_day = $1,
        sim_date = $2::date,
        updated_at = now()
      WHERE id = 1
      `,
      [currentDay, finalSimDate]
    );

    await client.query("COMMIT");

    return {
      fromDay,
      toDay: currentDay,
      simDate: finalSimDate,
      brandsSimulated,
      totalOrders,
      totalShipments,
      onTimeRatePct: lastOnTimeRatePct,
      totalNetRevenue: totalStandaloneRev,
      intercompanyEliminated: totalIntercompanyElim,
      consolidatedNetRevenue:
        Math.round((totalStandaloneRev - totalIntercompanyElim) * 10000) / 10000,
      totalNetProfit,
      nimPct: lastNim,
      ldrPct: lastLdr,
      nplRatioPct: lastNpl,
      maxAbsDrift,
      durationMs: Date.now() - started,
    };
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}
