import type { PoolClient } from "pg";
import {
  createPrng,
  getDayMacroSignals,
  round2,
  round4,
  type DeliveryOrderLink,
  type SubsidiaryMdrLink,
} from "@/lib/sim/fnbEngine";

export interface LogisticsDaySummary {
  totalShipments: number;
  internalShipments: number;
  externalShipments: number;
  lateShipments: number;
  onTimeRatePct: number;
  intercompanyRevenue: number;
  externalRevenue: number;
  netProfit: number;
  maxAbsDrift: number;
  icWarehouseRentPaid: number;
  cairnMdrLink: SubsidiaryMdrLink;
}

export async function simulateLogisticsDay(
  client: PoolClient,
  simDay: number,
  simDate: string,
  internalDeliveries: DeliveryOrderLink[],
  options?: { bankActive?: boolean; propActive?: boolean }
): Promise<LogisticsDaySummary> {
  const rand = createPrng(20261500, simDay);

  const bizRes = await client.query<{
    id: number;
    slug: string;
    cash_balance: string;
    credit_limit: string;
    price_multiplier: string | null;
    promo_discount_pct: string | null;
    staff_per_shift: number | null;
    hourly_wage: string | null;
    daily_marketing_budget: string | null;
    daily_rent_overhead: string | null;
    delivery_fee_charged: string | null;
    mdr_rate: string | null;
    sla_target_multiplier: string | null;
    fuel_surcharge_per_km: string | null;
    max_stops_per_driver: number | null;
  }>(`
    SELECT
      b.id, b.slug, b.cash_balance::text, b.credit_limit::text,
      p.price_multiplier::text, p.promo_discount_pct::text,
      p.staff_per_shift, p.hourly_wage::text,
      p.daily_marketing_budget::text, p.daily_rent_overhead::text,
      p.delivery_fee_charged::text, p.mdr_rate::text,
      p.sla_target_multiplier::text, p.fuel_surcharge_per_km::text,
      p.max_stops_per_driver
    FROM businesses b
    LEFT JOIN business_operating_params p ON p.business_id = b.id
    WHERE b.slug IN ('cairn-courier', 'sterling-vale')
  `);

  const cairn = bizRes.rows.find((b) => b.slug === "cairn-courier");
  const bank = bizRes.rows.find((b) => b.slug === "sterling-vale");
  if (!cairn) {
    throw new Error("cairn-courier business record not found.");
  }

  const cairnId = cairn.id;
  const bankId = bank?.id ?? null;
  const macro = getDayMacroSignals(simDay, simDate);
  const activeDrivers = cairn.staff_per_shift ?? 12;
  const maxStopsPerDriver = Math.max(12, Math.min(40, cairn.max_stops_per_driver ?? 24));
  const maxDeliveriesPerDay = activeDrivers * maxStopsPerDriver;
  const hourlyWage = Number(cairn.hourly_wage ?? 19);
  const rentAndOverhead = round4(Number(cairn.daily_rent_overhead ?? 190));
  const marketingCost = round4(Number(cairn.daily_marketing_budget ?? 30));
  const mdrRate = Number(cairn.mdr_rate ?? 0.018);
  const priceMult = Number(cairn.price_multiplier ?? 1);
  const promoPct = Number(cairn.promo_discount_pct ?? 0);
  const base3plTariff = Number(cairn.delivery_fee_charged ?? 7.4);
  const fuelSurchargePerKm = Number(cairn.fuel_surcharge_per_km ?? 0.48);
  const slaMult = Math.max(0.7, Math.min(1.4, Number(cairn.sla_target_multiplier ?? 1)));

  const mktDemandFactor = 1 + Math.min(0.28, Math.max(-0.08, (marketingCost - 30) / 220));
  const priceDemandFactor = Math.max(0.6, 1 - (priceMult - 1) * 0.45 + (promoPct / 100) * 0.5);
  const externalCount = Math.round(
    (62 + rand() * 24) *
      (macro.weather === "rainy" ? 1.16 : 1.0) *
      (macro.isPaydayWindow ? 1.08 : 1.0) *
      mktDemandFactor *
      priceDemandFactor
  );
  const totalShipments = internalDeliveries.length + externalCount;
  const utilization = totalShipments / Math.max(1, maxDeliveriesPerDay);
  const slaPressure = slaMult < 1 ? (1 - slaMult) * 0.25 : -(slaMult - 1) * 0.08;
  const lateProbability = Math.min(
    0.48,
    Math.max(0.02, 0.03 + Math.max(0, utilization - 0.78) * 0.65 + slaPressure)
  );

  const routeRes = await client.query<{ id: number }>(
    `SELECT id FROM delivery_routes WHERE business_id = $1 AND is_active = true ORDER BY id`,
    [cairnId]
  );
  const routeIds = routeRes.rows.map((r) => r.id);

  const contractRes = await client.query<{ id: number }>(
    `SELECT id FROM logistics_contracts WHERE business_id = $1 AND status = 'active' ORDER BY id`,
    [cairnId]
  );
  const contractIds = contractRes.rows.map((r) => r.id);

  const propActive = options?.propActive ?? true;
  let icWarehouseRent = 0;
  let icPropBizId: number | null = null;
  if (propActive) {
    const icLeaseRes = await client.query<{
      business_id: number;
      monthly_rent: string;
      monthly_service_charge: string;
    }>(
      `
      SELECT business_id, monthly_rent::text, monthly_service_charge::text
      FROM property_leases
      WHERE counterparty_business_id = $1
        AND is_intercompany = true
        AND (
          status IN ('active', 'expiring_soon')
          OR (status = 'pending' AND start_day <= $2)
        )
      ORDER BY id ASC
      `,
      [cairnId, simDay]
    );
    for (const lr of icLeaseRes.rows) {
      icPropBizId = lr.business_id;
      icWarehouseRent = round4(
        icWarehouseRent +
          round2(Number(lr.monthly_rent) / 30) +
          round2(Number(lr.monthly_service_charge) / 30)
      );
    }
  }

  function pickRouteId(distanceKm: number): number | null {
    if (routeIds.length === 0) return null;
    if (distanceKm <= 4.5) return routeIds[0];
    if (distanceKm <= 6.0) return routeIds[(rand() < 0.55 ? 1 : 3) % routeIds.length];
    if (distanceKm <= 7.8) return routeIds[(rand() < 0.5 ? 3 : 4) % routeIds.length];
    return routeIds[2 % routeIds.length];
  }

  interface PendingShipment {
    source_business_id: number | null;
    source_order_id: number | null;
    route_id: number | null;
    contract_id: number | null;
    dispatch_hour: number;
    is_intercompany: boolean;
    distance_km: number;
    shipping_fee: number;
    driver_cost: number;
    fuel_cost: number;
    sla_target_min: number;
    actual_min: number;
    is_late: boolean;
  }

  const shipments: PendingShipment[] = [];
  const lateOrderIds: number[] = [];
  const lateCustPairs = new Map<string, { customerId: number; businessId: number }>();

  let intercompanyRevenue = 0;
  let externalRevenue = 0;
  let totalFuelCost = 0;
  let totalDriverCost = 0;
  let lateShipments = 0;

  // Internal inter-company shipments from F&B and Clothing orders
  for (const d of internalDeliveries) {
    const isClothing = d.sector === "clothing";
    const baseSla = isClothing ? 120 : 35;
    const slaTarget = Math.max(15, Math.round(baseSla * slaMult));
    const distanceKm = round2(
      isClothing ? 4.5 + rand() * 8.5 : 1.5 + rand() * 4.5
    );
    const isLate = rand() < lateProbability;
    const actualMin = isLate
      ? Math.round(slaTarget + 8 + rand() * 18)
      : Math.max(12, Math.round(slaTarget * (0.55 + rand() * 0.35)));
    const fuelCost = round4(distanceKm * 0.22);
    const driverCost = round4(isClothing ? 1.85 : 1.35);

    if (isLate) {
      lateShipments++;
      lateOrderIds.push(d.orderId);
      if (d.customerId) {
        lateCustPairs.set(`${d.customerId}:${d.businessId}`, {
          customerId: d.customerId,
          businessId: d.businessId,
        });
      }
    }

    intercompanyRevenue = round4(intercompanyRevenue + d.shippingCost);
    totalFuelCost = round4(totalFuelCost + fuelCost);
    totalDriverCost = round4(totalDriverCost + driverCost);

    shipments.push({
      source_business_id: d.businessId,
      source_order_id: d.orderId,
      route_id: pickRouteId(distanceKm),
      contract_id: null,
      dispatch_hour: d.orderHour,
      is_intercompany: true,
      distance_km: distanceKm,
      shipping_fee: round4(d.shippingCost),
      driver_cost: driverCost,
      fuel_cost: fuelCost,
      sla_target_min: slaTarget,
      actual_min: actualMin,
      is_late: isLate,
    });
  }

  // External 3PL shipments
  for (let i = 0; i < externalCount; i++) {
    const distanceKm = round2(2.5 + rand() * 11.5);
    const shippingFee = round4(
      (base3plTariff + distanceKm * fuelSurchargePerKm) *
        priceMult *
        (1 - promoPct / 100)
    );
    const slaTarget = Math.max(30, Math.round(90 * slaMult));
    const isLate = rand() < lateProbability;
    const actualMin = isLate
      ? Math.round(slaTarget + 10 + rand() * 25)
      : Math.max(25, Math.round(slaTarget * (0.58 + rand() * 0.34)));
    const fuelCost = round4(distanceKm * 0.22);
    const driverCost = 2.0;

    if (isLate) lateShipments++;

    externalRevenue = round4(externalRevenue + shippingFee);
    totalFuelCost = round4(totalFuelCost + fuelCost);
    totalDriverCost = round4(totalDriverCost + driverCost);

    const chosenContractId =
      contractIds.length > 0 ? contractIds[(i + simDay) % contractIds.length] : null;
    shipments.push({
      source_business_id: null,
      source_order_id: null,
      route_id: pickRouteId(distanceKm),
      contract_id: chosenContractId,
      dispatch_hour: Math.floor(8 + rand() * 12),
      is_intercompany: false,
      distance_km: distanceKm,
      shipping_fee: shippingFee,
      driver_cost: driverCost,
      fuel_cost: fuelCost,
      sla_target_min: slaTarget,
      actual_min: actualMin,
      is_late: isLate,
    });
  }

  if (shipments.length > 0) {
    await client.query(
      `
      INSERT INTO shipments (
        courier_business_id, source_business_id, source_order_id, sim_day,
        dispatch_hour, is_intercompany, distance_km, shipping_fee, driver_cost,
        fuel_cost, sla_target_min, actual_min, is_late, status, route_id, contract_id
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::bigint[], $4::int[], $5::int[], $6::boolean[],
        $7::numeric[], $8::numeric[], $9::numeric[], $10::numeric[], $11::int[],
        $12::int[], $13::boolean[], $14::text[], $15::int[], $16::int[]
      )
      `,
      [
        shipments.map(() => cairnId),
        shipments.map((s) => s.source_business_id),
        shipments.map((s) => s.source_order_id),
        shipments.map(() => simDay),
        shipments.map((s) => s.dispatch_hour),
        shipments.map((s) => s.is_intercompany),
        shipments.map((s) => s.distance_km),
        shipments.map((s) => s.shipping_fee),
        shipments.map((s) => s.driver_cost),
        shipments.map((s) => s.fuel_cost),
        shipments.map((s) => s.sla_target_min),
        shipments.map((s) => s.actual_min),
        shipments.map((s) => s.is_late),
        shipments.map(() => "delivered"),
        shipments.map((s) => s.route_id),
        shipments.map((s) => s.contract_id),
      ]
    );
  }

  // Causal feedback loop: late inter-company shipments degrade sender satisfaction & affinity
  if (lateOrderIds.length > 0) {
    await client.query(
      `
      UPDATE orders
      SET satisfaction_score = GREATEST(1.20, ROUND(COALESCE(satisfaction_score, 4.0) - 0.85, 2))
      WHERE id = ANY($1::bigint[])
      `,
      [lateOrderIds]
    );
  }

  if (lateCustPairs.size > 0) {
    const pairs = Array.from(lateCustPairs.values());
    await client.query(
      `
      UPDATE customer_brand_affinity AS a
      SET
        affinity_score = GREATEST(0.0800, ROUND(a.affinity_score - 0.0250, 4)),
        satisfaction_ema = GREATEST(1.5000, ROUND(a.satisfaction_ema - 0.1800, 4)),
        churn_risk = LEAST(0.9500, ROUND(a.churn_risk + 0.0200, 4))
      FROM UNNEST($1::bigint[], $2::int[]) AS v(customer_id, business_id)
      WHERE a.customer_id = v.customer_id AND a.business_id = v.business_id
      `,
      [pairs.map((p) => p.customerId), pairs.map((p) => p.businessId)]
    );
  }

  const onTimeRatePct =
    totalShipments > 0
      ? round2((100 * (totalShipments - lateShipments)) / totalShipments)
      : 100.0;

  await client.query(
    `
    INSERT INTO fleet_daily_capacity (
      business_id, sim_day, active_drivers, max_deliveries_per_day,
      total_dispatched, on_time_rate_pct
    )
    VALUES ($1, $2, $3, $4, $5, $6)
    ON CONFLICT (business_id, sim_day) DO UPDATE SET
      active_drivers = EXCLUDED.active_drivers,
      max_deliveries_per_day = EXCLUDED.max_deliveries_per_day,
      total_dispatched = EXCLUDED.total_dispatched,
      on_time_rate_pct = EXCLUDED.on_time_rate_pct
    `,
    [cairnId, simDay, activeDrivers, maxDeliveriesPerDay, totalShipments, onTimeRatePct]
  );

  if (utilization > 0.8 || simDay % 6 === 0) {
    const maintTypes = [
      { type: "Preventive Oil & Filter Service", hrs: 3.0, cost: 165.0 },
      { type: "Brake Pad & Rotor Inspection", hrs: 4.5, cost: 340.0 },
      { type: "EV Battery & Thermal Check", hrs: 2.5, cost: 190.0 },
      { type: "Tire Rotation & Alignment", hrs: 2.0, cost: 135.0 },
      { type: "Transmission & Suspension Tune", hrs: 6.0, cost: 480.0 },
    ];
    const mt = maintTypes[(simDay + totalShipments) % maintTypes.length];
    const vanNo = ((simDay * 3 + totalShipments) % Math.max(8, activeDrivers)) + 1;
    await client.query(
      `
      INSERT INTO fleet_maintenance_events (
        business_id, sim_day, vehicle_code, maintenance_type, downtime_hours, cost, status
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'completed')
      `,
      [
        cairnId,
        simDay,
        `VAN-${String(vanNo).padStart(2, "0")}`,
        mt.type,
        mt.hrs,
        round2(mt.cost * (0.9 + rand() * 0.2)),
      ]
    );
  }

  // External card settlement MDR (~90% of external 3PL revenue)
  const bankActive = options?.bankActive ?? true;
  const bankFees = bankActive ? round4(externalRevenue * 0.9 * mdrRate) : 0;
  const totalRentOverhead = Math.max(rentAndOverhead, icWarehouseRent);
  const externalRentOverhead = round4(totalRentOverhead - icWarehouseRent);
  const totalIntercompanyExpense = round4(bankFees + icWarehouseRent);
  const netRevenue = round4(intercompanyRevenue + externalRevenue);
  const baseDispatchLabor = round4(2 * 8 * hourlyWage);
  const laborCost = round4(totalDriverCost + baseDispatchLabor);
  const cogs = round4(totalFuelCost);

  const netProfit = round4(
    netRevenue - cogs - laborCost - totalRentOverhead - marketingCost - bankFees
  );

  const endingCash = round4(Number(cairn.cash_balance) + netProfit);

  const ledgerLines: Array<{
    account_code: string;
    account_name: string;
    debit: number;
    credit: number;
    is_intercompany: boolean;
    counterparty_business_id: number | null;
    elimination_category: string | null;
  }> = [];

  if (netProfit >= 0) {
    ledgerLines.push({
      account_code: "1000",
      account_name: "Cash",
      debit: netProfit,
      credit: 0,
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  } else {
    ledgerLines.push({
      account_code: "1000",
      account_name: "Cash",
      debit: 0,
      credit: Math.abs(netProfit),
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  }

  if (externalRevenue > 0) {
    ledgerLines.push({
      account_code: "4000",
      account_name: "External 3PL Courier Revenue",
      debit: 0,
      credit: externalRevenue,
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  }
  if (intercompanyRevenue > 0) {
    ledgerLines.push({
      account_code: "4050",
      account_name: "Intercompany Courier Revenue",
      debit: 0,
      credit: intercompanyRevenue,
      is_intercompany: true,
      counterparty_business_id: null,
      elimination_category: "courier_shipping",
    });
  }
  if (cogs > 0) {
    ledgerLines.push({
      account_code: "5000",
      account_name: "Fleet Fuel & Route COGS",
      debit: cogs,
      credit: 0,
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  }
  if (laborCost > 0) {
    ledgerLines.push({
      account_code: "6100",
      account_name: "Driver & Dispatch Labor",
      debit: laborCost,
      credit: 0,
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  }
  if (externalRentOverhead > 0) {
    ledgerLines.push({
      account_code: "6200",
      account_name: "Hub Rent & Overhead",
      debit: externalRentOverhead,
      credit: 0,
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  }
  if (icWarehouseRent > 0) {
    ledgerLines.push({
      account_code: "6210",
      account_name: "Intercompany Warehouse Lease Expense",
      debit: icWarehouseRent,
      credit: 0,
      is_intercompany: true,
      counterparty_business_id: icPropBizId,
      elimination_category: "intercompany_rent",
    });
  }
  if (marketingCost > 0) {
    ledgerLines.push({
      account_code: "6300",
      account_name: "Marketing Expense",
      debit: marketingCost,
      credit: 0,
      is_intercompany: false,
      counterparty_business_id: null,
      elimination_category: null,
    });
  }
  if (bankFees > 0) {
    ledgerLines.push({
      account_code: "6500",
      account_name: "Intercompany Bank MDR",
      debit: bankFees,
      credit: 0,
      is_intercompany: true,
      counterparty_business_id: bankId,
      elimination_category: "bank_mdr",
    });
  }

  const debitsSum = round4(ledgerLines.reduce((a, l) => a + l.debit, 0));
  const creditsSum = round4(ledgerLines.reduce((a, l) => a + l.credit, 0));
  const imbalance = round4(debitsSum - creditsSum);
  if (Math.abs(imbalance) > 0.0001) {
    throw new Error(`Cairn accounting imbalance day ${simDay}: ${imbalance}`);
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
    VALUES ($1, $2, $3::date, $4, $5, 0, $5, $6, $7, 0, $8, $9, $10, 0, $11, $12, $13, $14, 0)
    ON CONFLICT (business_id, sim_day) DO UPDATE SET
      orders_count = EXCLUDED.orders_count,
      gross_revenue = EXCLUDED.gross_revenue,
      net_revenue = EXCLUDED.net_revenue,
      intercompany_revenue = EXCLUDED.intercompany_revenue,
      cogs = EXCLUDED.cogs,
      labor_cost = EXCLUDED.labor_cost,
      rent_and_overhead = EXCLUDED.rent_and_overhead,
      marketing_cost = EXCLUDED.marketing_cost,
      bank_fees_and_interest = EXCLUDED.bank_fees_and_interest,
      intercompany_expense = EXCLUDED.intercompany_expense,
      net_profit = EXCLUDED.net_profit,
      ending_cash = EXCLUDED.ending_cash,
      accounting_drift = 0
    `,
    [
      cairnId,
      simDay,
      simDate,
      totalShipments,
      netRevenue,
      intercompanyRevenue,
      cogs,
      laborCost,
      totalRentOverhead,
      marketingCost,
      bankFees,
      totalIntercompanyExpense,
      netProfit,
      endingCash,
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
        ledgerLines.map(() => cairnId),
        ledgerLines.map(() => simDay),
        ledgerLines.map((l) => l.account_code),
        ledgerLines.map((l) => l.account_name),
        ledgerLines.map((l) => l.debit),
        ledgerLines.map((l) => l.credit),
        ledgerLines.map((l) => l.is_intercompany),
        ledgerLines.map((l) => l.counterparty_business_id),
        ledgerLines.map((l) => l.elimination_category),
        ledgerLines.map(() => `Day ${simDay} cairn-courier`),
      ]
    );
  }

  await client.query(
    `UPDATE businesses SET cash_balance = $1, current_sim_day = $2 WHERE id = $3`,
    [endingCash, simDay, cairnId]
  );

  return {
    totalShipments,
    internalShipments: internalDeliveries.length,
    externalShipments: externalCount,
    lateShipments,
    onTimeRatePct,
    intercompanyRevenue,
    externalRevenue,
    netProfit,
    maxAbsDrift: Math.abs(imbalance),
    icWarehouseRentPaid: icWarehouseRent,
    cairnMdrLink: {
      businessId: cairnId,
      slug: "cairn-courier",
      mdrAmount: bankFees,
      endingCash,
      creditLimit: Number(cairn.credit_limit),
    },
  };
}
