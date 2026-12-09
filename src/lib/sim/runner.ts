import { Pool } from "pg";
import { simulateFnbDay } from "@/lib/sim/fnbEngine";
import { simulateClothingDay } from "@/lib/sim/clothingEngine";
import { simulateLogisticsDay } from "@/lib/sim/logisticsEngine";
import { simulateRealEstateDay } from "@/lib/sim/realEstateEngine";
import { simulateBankingDay } from "@/lib/sim/bankingEngine";

let sharedPool: Pool | null = null;

function getPool(): Pool {
  if (!sharedPool) {
    const connectionString =
      process.env.DATABASE_URL ?? process.env.DATABASE_URL_UNPOOLED;
    if (!connectionString) {
      throw new Error("Missing DATABASE_URL environment variable.");
    }
    sharedPool = new Pool({
      connectionString,
      max: 3,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 10000,
    });
    sharedPool.on("error", () => {
      sharedPool = null;
    });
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
  requestedDays: number,
  options?: { activeSlugs?: string[] }
): Promise<SimulationRunResult> {
  const days = Math.max(1, Math.min(30, Math.floor(requestedDays)));
  const started = Date.now();
  const pool = getPool();
  const client = await pool.connect();

  const activeSet =
    options?.activeSlugs && options.activeSlugs.length > 0
      ? new Set(options.activeSlugs)
      : undefined;
  const cairnActive = !activeSet || activeSet.has("cairn-courier");
  const propActive = !activeSet || activeSet.has("hawthorne-properties");
  const bankActive = !activeSet || activeSet.has("sterling-vale");

  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL lock_timeout = '15s'");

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

      // 1. F&B Sector (up to 3 Coffee + 2 Restaurant)
      const fnbRes = await simulateFnbDay(client, currentDay, simDateStr, {
        activeSlugs: activeSet,
        cairnActive,
        bankActive,
        propActive,
      });

      // 2. Clothing Sector (up to 2 Apparel Brands)
      const clothRes = await simulateClothingDay(client, currentDay, simDateStr, {
        activeSlugs: activeSet,
        cairnActive,
        bankActive,
        propActive,
      });

      // 3. Logistics Sector (Cairn Courier Co.)
      const allInternalDeliveries = [
        ...fnbRes.deliveries,
        ...clothRes.deliveries,
      ];
      const logRes = cairnActive
        ? await simulateLogisticsDay(
            client,
            currentDay,
            simDateStr,
            allInternalDeliveries,
            { bankActive, propActive }
          )
        : {
            totalShipments: 0,
            internalShipments: 0,
            externalShipments: 0,
            lateShipments: 0,
            onTimeRatePct: 100,
            intercompanyRevenue: 0,
            externalRevenue: 0,
            netProfit: 0,
            maxAbsDrift: 0,
            icWarehouseRentPaid: 0,
            cairnMdrLink: null,
          };

      // 4. Real Estate Sector (Hawthorne Properties Group)
      const propRes = propActive
        ? await simulateRealEstateDay(client, currentDay, simDateStr, {
            cairnActive,
            bankActive,
            activeSlugs: activeSet,
            icWarehouseRentFromCairn: logRes.icWarehouseRentPaid,
          })
        : {
            ordersCount: 0,
            rentalRevenue: 0,
            salesRevenue: 0,
            icRentRevenue: 0,
            icLoanInterestExpense: 0,
            netRevenue: 0,
            netProfit: 0,
            endingCash: 0,
            occupancyRatePct: 0,
            maxAbsDrift: 0,
            propMdrLink: null,
          };

      // 5. Commercial Banking Sector (Sterling & Vale)
      const allSubsidiaryLinks = [
        ...fnbRes.mdrLinks,
        ...clothRes.mdrLinks,
        ...(logRes.cairnMdrLink ? [logRes.cairnMdrLink] : []),
        ...(propRes.propMdrLink ? [propRes.propMdrLink] : []),
      ];
      const bankRes = bankActive
        ? await simulateBankingDay(
            client,
            currentDay,
            simDateStr,
            allSubsidiaryLinks
          )
        : {
            mdrIncome: 0,
            loanInterestIncome: 0,
            icLoanInterestIncome: 0,
            originationFeeIncome: 0,
            recoveryIncome: 0,
            netRevenue: 0,
            depositInterestExpense: 0,
            loanLossProvision: 0,
            netProfit: 0,
            nimPct: 0,
            ldrPct: 0,
            nplRatioPct: 0,
            feeIncomeSharePct: 0,
            maxAbsDrift: 0,
          };

      brandsSimulated =
        fnbRes.brandsSimulated +
        clothRes.brandsSimulated +
        (cairnActive ? 1 : 0) +
        (propActive ? 1 : 0) +
        (bankActive ? 1 : 0);
      totalOrders += fnbRes.totalOrders + clothRes.totalOrders + propRes.ordersCount;
      totalShipments += logRes.totalShipments;
      lastOnTimeRatePct = logRes.onTimeRatePct;

      const dayStandaloneRev =
        fnbRes.totalNetRevenue +
        clothRes.totalNetRevenue +
        logRes.intercompanyRevenue +
        logRes.externalRevenue +
        propRes.netRevenue +
        bankRes.netRevenue;
      const dayIntercompany =
        logRes.intercompanyRevenue +
        bankRes.mdrIncome +
        propRes.icRentRevenue +
        bankRes.icLoanInterestIncome;
      const dayProfit =
        fnbRes.totalNetProfit +
        clothRes.totalNetProfit +
        logRes.netProfit +
        propRes.netProfit +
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
        propRes.maxAbsDrift,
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
        last_real_tick_at = now(),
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
