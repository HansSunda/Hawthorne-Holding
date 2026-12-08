import type { PoolClient } from "pg";

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function createPrng(seedA: number, seedB: number): () => number {
  let s = ((seedA ^ (seedB * 2654435761)) >>> 0) || 1;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function getDayMacroSignals(
  simDay: number,
  simDate: string
): { weather: "rainy" | "cloudy" | "sunny"; isPaydayWindow: boolean } {
  const wRoll = (simDay * 37 + 11) % 100;
  const weather: "rainy" | "cloudy" | "sunny" =
    wRoll < 18 ? "rainy" : wRoll < 45 ? "cloudy" : "sunny";
  const dom = Number(simDate.slice(8, 10));
  const isPaydayWindow = [1, 2, 3, 15, 16, 17].includes(dom);
  return { weather, isPaydayWindow };
}

export interface DeliveryOrderLink {
  orderId: number;
  businessId: number;
  customerId: number | null;
  orderHour: number;
  sector: "coffee" | "restaurant" | "clothing";
  shippingCost: number;
}

export interface SubsidiaryMdrLink {
  businessId: number;
  slug: string;
  mdrAmount: number;
  endingCash: number;
  creditLimit: number;
}

interface SimBusiness {
  id: number;
  slug: string;
  brand_name: string;
  sector: "coffee" | "restaurant";
  seed: number;
  cash_balance: number;
  credit_limit: number;
  hourly_profile: {
    open: number;
    close: number;
    peak_hours: number[];
  };
  price_multiplier: number;
  promo_discount_pct: number;
  staff_per_shift: number;
  hourly_wage: number;
  daily_marketing_budget: number;
  daily_rent_overhead: number;
  delivery_fee_charged: number;
  mdr_rate: number;
}

interface SimProduct {
  id: number;
  business_id: number;
  base_price: number;
  unit_cost: number;
}

interface SimIngredient {
  id: number;
  business_id: number;
  code: string;
  unit_cost: number;
  shelf_life_days: number;
  reorder_point: number;
  par_level: number;
}

interface SimRecipe {
  product_id: number;
  ingredient_id: number;
  qty_per_unit: number;
}

interface SimLot {
  id: number;
  business_id: number;
  ingredient_id: number;
  expires_day: number;
  qty_remaining: number;
  unit_cost: number;
  spoiled_qty: number;
  dirty?: boolean;
}

interface SimCustomer {
  id: number;
  customer_segment: string;
  price_sensitivity: number;
  wait_tolerance_min: number;
  delivery_preference: number;
}

interface AffinityRecord {
  customer_id: number;
  business_id: number;
  affinity_score: number;
  satisfaction_ema: number;
  total_orders: number;
  last_visit_day: number | null;
  churn_risk: number;
  dirty?: boolean;
}

export interface FnbDaySummary {
  simDay: number;
  simDate: string;
  brandsSimulated: number;
  totalOrders: number;
  totalNetRevenue: number;
  totalNetProfit: number;
  maxAbsDrift: number;
  deliveries: DeliveryOrderLink[];
  mdrLinks: SubsidiaryMdrLink[];
}

const THROUGHPUT_PER_STAFF_HOUR: Record<string, number> = {
  "alder-roast": 22,
  "birch-steam": 30,
  "rowan-house": 18,
  "hearth-sage": 12,
  "bramble-bowl": 22,
};

const DELIVERY_SHARE_BY_SLUG: Record<string, number> = {
  "alder-roast": 0.14,
  "birch-steam": 0.08,
  "rowan-house": 0.06,
  "hearth-sage": 0.14,
  "bramble-bowl": 0.56,
};

const DELIVERY_INTERNAL_COST = 3.85;

export interface EngineSelectOptions {
  activeSlugs?: Set<string>;
  cairnActive?: boolean;
  bankActive?: boolean;
  propActive?: boolean;
}

export async function simulateFnbDay(
  client: PoolClient,
  simDay: number,
  simDate: string,
  options?: EngineSelectOptions
): Promise<FnbDaySummary> {
  const rand = createPrng(20260900, simDay);

  const dt = new Date(`${simDate}T00:00:00Z`);
  const dayOfWeek = dt.getUTCDay();
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const macro = getDayMacroSignals(simDay, simDate);

  const allBizRes = await client.query<{
    id: number;
    slug: string;
    brand_name: string;
    sector: string;
    seed: number;
    cash_balance: string;
    credit_limit: string;
    hourly_profile: { open?: number; close?: number; peak_hours?: number[] };
    price_multiplier: string | null;
    promo_discount_pct: string | null;
    staff_per_shift: number | null;
    hourly_wage: string | null;
    daily_marketing_budget: string | null;
    daily_rent_overhead: string | null;
    delivery_fee_charged: string | null;
    mdr_rate: string | null;
    open_hour: number | null;
    close_hour: number | null;
  }>(`
    SELECT
      b.id,
      b.slug,
      b.brand_name,
      b.sector,
      b.seed,
      b.cash_balance::text,
      b.credit_limit::text,
      b.hourly_profile,
      p.price_multiplier::text,
      p.promo_discount_pct::text,
      p.staff_per_shift,
      p.hourly_wage::text,
      p.daily_marketing_budget::text,
      p.daily_rent_overhead::text,
      p.delivery_fee_charged::text,
      p.mdr_rate::text,
      p.open_hour,
      p.close_hour
    FROM businesses b
    LEFT JOIN business_operating_params p ON p.business_id = b.id
    ORDER BY b.id ASC
  `);

  const cairnBiz = allBizRes.rows.find((b) => b.slug === "cairn-courier");
  const bankBiz = allBizRes.rows.find((b) => b.slug === "sterling-vale");
  const cairnId = cairnBiz?.id ?? null;
  const bankId = bankBiz?.id ?? null;

  const cairnActive = options?.cairnActive ?? true;
  const bankActive = options?.bankActive ?? true;

  const fnbBusinesses: SimBusiness[] = allBizRes.rows
    .filter(
      (b) =>
        (b.sector === "coffee" || b.sector === "restaurant") &&
        (!options?.activeSlugs || options.activeSlugs.has(b.slug))
    )
    .map((b) => ({
      id: b.id,
      slug: b.slug,
      brand_name: b.brand_name,
      sector: b.sector as "coffee" | "restaurant",
      seed: b.seed,
      cash_balance: Number(b.cash_balance),
      credit_limit: Number(b.credit_limit),
      hourly_profile: (() => {
        const openH = Math.max(5, Math.min(12, b.open_hour ?? b.hourly_profile?.open ?? 7));
        const closeH = Math.max(openH + 4, Math.min(23, b.close_hour ?? b.hourly_profile?.close ?? 20));
        return {
          open: openH,
          close: closeH,
          peak_hours: b.hourly_profile?.peak_hours ?? [8, 12],
        };
      })(),
      price_multiplier: Number(b.price_multiplier ?? 1),
      promo_discount_pct: Number(b.promo_discount_pct ?? 0),
      staff_per_shift: b.staff_per_shift ?? 3,
      hourly_wage: Number(b.hourly_wage ?? 18),
      daily_marketing_budget: Number(b.daily_marketing_budget ?? 40),
      daily_rent_overhead: Number(b.daily_rent_overhead ?? 180),
      delivery_fee_charged: Number(b.delivery_fee_charged ?? 4.5),
      mdr_rate: Number(b.mdr_rate ?? 0.018),
    }));

  if (fnbBusinesses.length === 0) {
    return {
      simDay,
      simDate,
      brandsSimulated: 0,
      totalOrders: 0,
      totalNetRevenue: 0,
      totalNetProfit: 0,
      maxAbsDrift: 0,
      deliveries: [],
      mdrLinks: [],
    };
  }

  const fnbIds = fnbBusinesses.map((b) => b.id);
  const propActive = options?.propActive ?? true;

  // Optional internal retail lease obligations owed to Hawthorne Properties
  const icRetailRentByBiz = new Map<number, { amount: number; propBizId: number | null }>();
  if (propActive) {
    const icLeaseRes = await client.query<{
      counterparty_business_id: number;
      business_id: number;
      monthly_rent: string;
      monthly_service_charge: string;
    }>(
      `
      SELECT counterparty_business_id, business_id, monthly_rent::text, monthly_service_charge::text
      FROM property_leases
      WHERE counterparty_business_id = ANY($1::int[])
        AND is_intercompany = true
        AND (
          status IN ('active', 'expiring_soon')
          OR (status = 'pending' AND start_day <= $2)
        )
      ORDER BY id ASC
      `,
      [fnbIds, simDay]
    );
    for (const lr of icLeaseRes.rows) {
      const cur = icRetailRentByBiz.get(lr.counterparty_business_id) ?? {
        amount: 0,
        propBizId: lr.business_id,
      };
      cur.amount = round4(
        cur.amount +
          round2(Number(lr.monthly_rent) / 30) +
          round2(Number(lr.monthly_service_charge) / 30)
      );
      icRetailRentByBiz.set(lr.counterparty_business_id, cur);
    }
  }

  // Sequential queries on single PoolClient (avoids pg deprecation warning)
  const prodRes = await client.query<{
    id: string;
    business_id: number;
    base_price: string;
    unit_cost: string;
  }>(
    `SELECT id::text, business_id, base_price::text, unit_cost::text FROM products WHERE business_id = ANY($1::int[]) AND is_active = true`,
    [fnbIds]
  );

  const ingRes = await client.query<{
    id: string;
    business_id: number;
    code: string;
    unit_cost: string;
    shelf_life_days: number;
    reorder_point: string;
    par_level: string;
  }>(
    `SELECT id::text, business_id, code, unit_cost::text, shelf_life_days, reorder_point::text, par_level::text FROM ingredients WHERE business_id = ANY($1::int[])`,
    [fnbIds]
  );

  const recRes = await client.query<{
    product_id: string;
    ingredient_id: string;
    qty_per_unit: string;
  }>(
    `SELECT pr.product_id::text, pr.ingredient_id::text, pr.qty_per_unit::text FROM product_recipes pr JOIN products p ON p.id = pr.product_id WHERE p.business_id = ANY($1::int[])`,
    [fnbIds]
  );

  const lotRes = await client.query<{
    id: string;
    business_id: number;
    ingredient_id: string;
    expires_day: number;
    qty_remaining: string;
    unit_cost: string;
    spoiled_qty: string;
  }>(
    `SELECT id::text, business_id, ingredient_id::text, expires_day, qty_remaining::text, unit_cost::text, spoiled_qty::text FROM inventory_lots WHERE business_id = ANY($1::int[]) AND qty_remaining > 0 ORDER BY received_day ASC, id ASC`,
    [fnbIds]
  );

  const newCustCodes = [1, 2, 3].map((k) => `CUST-D${simDay}-${k}`);
  const segList = [
    "commuter",
    "craft_enthusiast",
    "premium_lounge",
    "family_diner",
    "style_minimalist",
    "drop_collector",
    "sme_owner",
  ];
  const sizeList = ["S", "M", "L", "XL"];
  const insertedNewCusts = await client.query<{ id: string }>(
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
    RETURNING id::text
    `,
    [
      newCustCodes,
      newCustCodes.map((c, idx) => `Guest ${c} (#${idx + 1})`),
      newCustCodes.map((_, idx) => segList[(simDay + idx) % segList.length]),
      newCustCodes.map(() => round4(0.2 + rand() * 0.7)),
      newCustCodes.map(() => Math.round(6 + rand() * 10)),
      newCustCodes.map(() => round4(0.15 + rand() * 0.75)),
      newCustCodes.map((_, idx) => sizeList[(simDay + idx) % sizeList.length]),
      newCustCodes.map((_, idx) => (idx === 0 ? "Prime" : idx === 1 ? "Standard" : "Subprime")),
      newCustCodes.map(() => simDay),
    ]
  );

  if (insertedNewCusts.rows.length > 0) {
    const newIds = insertedNewCusts.rows.map((r) => Number(r.id));
    await client.query(
      `
      INSERT INTO customer_brand_affinity (
        customer_id, business_id, affinity_score, satisfaction_ema, total_orders, last_visit_day, churn_risk
      )
      SELECT cid, b.id, 0.5500, 4.3000, 0, NULL, 0.1500
      FROM UNNEST($1::bigint[]) AS cid
      CROSS JOIN businesses b
      WHERE b.sector IN ('coffee', 'restaurant', 'clothing')
      ON CONFLICT (customer_id, business_id) DO NOTHING
      `,
      [newIds]
    );
  }

  const custRes = await client.query<{
    id: string;
    customer_segment: string;
    price_sensitivity: string;
    wait_tolerance_min: number;
    delivery_preference: string;
  }>(
    `SELECT id::text, customer_segment, price_sensitivity::text, wait_tolerance_min, delivery_preference::text FROM market_customers`
  );

  const affRes = await client.query<{
    customer_id: string;
    business_id: number;
    affinity_score: string;
    satisfaction_ema: string;
    total_orders: number;
    last_visit_day: number | null;
    churn_risk: string;
  }>(
    `SELECT customer_id::text, business_id, affinity_score::text, satisfaction_ema::text, total_orders, last_visit_day, churn_risk::text FROM customer_brand_affinity WHERE business_id = ANY($1::int[])`,
    [fnbIds]
  );

  const supRes = await client.query<{
    id: number;
    business_id: number;
    supplier_code: string;
    lead_time_days: number;
    reliability_pct: string;
  }>(
    `SELECT id, business_id, supplier_code, lead_time_days, reliability_pct::text FROM suppliers WHERE business_id = ANY($1::int[]) AND is_active = true ORDER BY business_id, id`,
    [fnbIds]
  );
  const suppliersByBiz = new Map<number, typeof supRes.rows>();
  for (const s of supRes.rows) {
    const arr = suppliersByBiz.get(s.business_id) ?? [];
    arr.push(s);
    suppliersByBiz.set(s.business_id, arr);
  }

  const productsByBiz = new Map<number, SimProduct[]>();
  for (const r of prodRes.rows) {
    const item: SimProduct = {
      id: Number(r.id),
      business_id: r.business_id,
      base_price: Number(r.base_price),
      unit_cost: Number(r.unit_cost),
    };
    const arr = productsByBiz.get(r.business_id) ?? [];
    arr.push(item);
    productsByBiz.set(r.business_id, arr);
  }

  const ingredientsByBiz = new Map<number, SimIngredient[]>();
  for (const r of ingRes.rows) {
    const item: SimIngredient = {
      id: Number(r.id),
      business_id: r.business_id,
      code: r.code,
      unit_cost: Number(r.unit_cost),
      shelf_life_days: r.shelf_life_days,
      reorder_point: Number(r.reorder_point),
      par_level: Number(r.par_level),
    };
    const arr = ingredientsByBiz.get(r.business_id) ?? [];
    arr.push(item);
    ingredientsByBiz.set(r.business_id, arr);
  }

  const recipesByProduct = new Map<number, SimRecipe[]>();
  for (const r of recRes.rows) {
    const pid = Number(r.product_id);
    const arr = recipesByProduct.get(pid) ?? [];
    arr.push({
      product_id: pid,
      ingredient_id: Number(r.ingredient_id),
      qty_per_unit: Number(r.qty_per_unit),
    });
    recipesByProduct.set(pid, arr);
  }

  const lotsByIngredient = new Map<number, SimLot[]>();
  for (const r of lotRes.rows) {
    const ingId = Number(r.ingredient_id);
    const arr = lotsByIngredient.get(ingId) ?? [];
    arr.push({
      id: Number(r.id),
      business_id: r.business_id,
      ingredient_id: ingId,
      expires_day: r.expires_day,
      qty_remaining: Number(r.qty_remaining),
      unit_cost: Number(r.unit_cost),
      spoiled_qty: Number(r.spoiled_qty),
    });
    lotsByIngredient.set(ingId, arr);
  }

  const customers: SimCustomer[] = custRes.rows.map((r) => ({
    id: Number(r.id),
    customer_segment: r.customer_segment,
    price_sensitivity: Number(r.price_sensitivity),
    wait_tolerance_min: r.wait_tolerance_min,
    delivery_preference: Number(r.delivery_preference),
  }));

  const affinityMap = new Map<string, AffinityRecord>();
  for (const r of affRes.rows) {
    const cid = Number(r.customer_id);
    affinityMap.set(`${cid}:${r.business_id}`, {
      customer_id: cid,
      business_id: r.business_id,
      affinity_score: Number(r.affinity_score),
      satisfaction_ema: Number(r.satisfaction_ema),
      total_orders: r.total_orders,
      last_visit_day: r.last_visit_day,
      churn_risk: Number(r.churn_risk),
    });
  }

  const arrivalsByBizHour = new Map<string, SimCustomer[]>();
  const coffeeBrands = fnbBusinesses.filter((b) => b.sector === "coffee");
  const restaurantBrands = fnbBusinesses.filter(
    (b) => b.sector === "restaurant"
  );

  function assignPoolArrivals(
    poolBrands: SimBusiness[],
    baseDemandPerHour: (hour: number) => number
  ) {
    if (poolBrands.length === 0) return;
    for (let hour = 6; hour <= 22; hour++) {
      const openBrands = poolBrands.filter(
        (b) => hour >= b.hourly_profile.open && hour < b.hourly_profile.close
      );
      if (openBrands.length === 0) continue;

      const avgDemand = baseDemandPerHour(hour) * (isWeekend ? 1.14 : 1.0);
      const arrivalCount = Math.max(
        2,
        Math.round(avgDemand * (0.85 + rand() * 0.35))
      );

      for (let i = 0; i < arrivalCount; i++) {
        let cust = customers[Math.floor(rand() * customers.length)];
        // Prefer lower-churn active customers slightly so inactive segments stay inactive organically
        const cand2 = customers[Math.floor(rand() * customers.length)];
        const c1Risk = affinityMap.get(`${cust.id}:${openBrands[0].id}`)?.churn_risk ?? 0.25;
        const c2Risk = affinityMap.get(`${cand2.id}:${openBrands[0].id}`)?.churn_risk ?? 0.25;
        if (c2Risk < c1Risk && rand() < 0.65) {
          cust = cand2;
        }
        const weights = openBrands.map((b) => {
          const aff =
            affinityMap.get(`${cust.id}:${b.id}`)?.affinity_score ?? 0.5;
          const isPeak = b.hourly_profile.peak_hours.includes(hour) ? 1.45 : 0.9;
          const segmentDayFactor =
            b.slug === "birch-steam"
              ? !isWeekend && hour <= 10
                ? 1.18
                : isWeekend
                ? 0.84
                : 1.0
              : b.sector === "coffee" && isWeekend
              ? 1.15
              : 1.0;
          const promoBoost =
            1 + (b.promo_discount_pct / 100) * (0.8 + cust.price_sensitivity * 1.8);
          const pricePenalty = Math.max(
            0.35,
            1 - (b.price_multiplier - 1) * (0.7 + cust.price_sensitivity * 1.4)
          );
          const mktBoost = 1 + Math.min(0.4, b.daily_marketing_budget / 180);
          return Math.max(
            0.05,
            aff * isPeak * segmentDayFactor * promoBoost * pricePenalty * mktBoost
          );
        });

        const totalWeight = weights.reduce((a, b) => a + b, 0);
        let roll = rand() * totalWeight;
        let chosen = openBrands[0];
        for (let idx = 0; idx < openBrands.length; idx++) {
          roll -= weights[idx];
          if (roll <= 0) {
            chosen = openBrands[idx];
            break;
          }
        }

        const key = `${chosen.id}:${hour}`;
        const list = arrivalsByBizHour.get(key) ?? [];
        list.push(cust);
        arrivalsByBizHour.set(key, list);
      }
    }
  }

  // Calibrated realistic urban foot-traffic + macro payday/weather signals
  const coffeeMacro =
    (macro.isPaydayWindow ? 1.08 : 1.0) * (macro.weather === "rainy" ? 0.93 : 1.0);
  const restMacro =
    (macro.isPaydayWindow ? 1.12 : 1.0) * (macro.weather === "rainy" ? 0.95 : 1.0);

  assignPoolArrivals(coffeeBrands, (h) => {
    const base = h >= 7 && h <= 10 ? 68 : h >= 11 && h <= 16 ? 44 : 25;
    return base * coffeeMacro;
  });

  assignPoolArrivals(restaurantBrands, (h) => {
    const base = h >= 12 && h <= 14 ? 36 : h >= 18 && h <= 20 ? 42 : 15;
    return base * restMacro;
  });

  interface PendingOrder {
    business_id: number;
    customer_id: number;
    sim_day: number;
    order_hour: number;
    channel: string;
    payment_method: string;
    subtotal: number;
    discount: number;
    tax: number;
    shipping_fee: number;
    mdr_fee: number;
    total_paid: number;
    cogs_total: number;
    is_intercompany: boolean;
    counterparty_business_id: number | null;
    satisfaction_score: number;
    sector: "coffee" | "restaurant";
    items: Array<{
      product_id: number;
      quantity: number;
      unit_price: number;
      unit_cost: number;
      line_total: number;
    }>;
  }

  const pendingOrders: PendingOrder[] = [];
  const pendingQueueMetrics: Array<{
    business_id: number;
    sim_day: number;
    hour_of_day: number;
    arrivals: number;
    served: number;
    abandoned: number;
    avg_wait_min: number;
    seat_utilization_pct: number;
  }> = [];
  const pendingShifts: Array<{
    business_id: number;
    sim_day: number;
    shift_name: string;
    start_hour: number;
    end_hour: number;
    staff_count: number;
    hourly_wage: number;
    total_wage_cost: number;
  }> = [];
  const pendingNewLots: Array<{
    business_id: number;
    ingredient_id: number;
    lot_code: string;
    received_day: number;
    expires_day: number;
    qty_received: number;
    qty_remaining: number;
    unit_cost: number;
  }> = [];
  const pendingPnl: Array<{
    business_id: number;
    sim_day: number;
    sim_date: string;
    orders_count: number;
    gross_revenue: number;
    discounts: number;
    net_revenue: number;
    intercompany_revenue: number;
    cogs: number;
    waste_and_returns_cost: number;
    labor_cost: number;
    rent_and_overhead: number;
    marketing_cost: number;
    shipping_expense: number;
    bank_fees_and_interest: number;
    intercompany_expense: number;
    net_profit: number;
    ending_cash: number;
    accounting_drift: number;
  }> = [];
  const pendingLedger: Array<{
    business_id: number;
    sim_day: number;
    account_code: string;
    account_name: string;
    debit: number;
    credit: number;
    is_intercompany: boolean;
    counterparty_business_id: number | null;
    elimination_category: string | null;
    memo: string;
  }> = [];
  const businessUpdates: Array<{ id: number; endingCash: number }> = [];
  const mdrLinks: SubsidiaryMdrLink[] = [];

  function consumeFifoIngredient(
    ingredientId: number,
    qtyNeeded: number,
    fallbackUnitCost: number
  ): number {
    let remainingToTake = qtyNeeded;
    let totalCost = 0;
    const lots = lotsByIngredient.get(ingredientId) ?? [];

    for (const lot of lots) {
      if (remainingToTake <= 0) break;
      if (lot.qty_remaining <= 0) continue;
      const take = Math.min(lot.qty_remaining, remainingToTake);
      lot.qty_remaining = round4(lot.qty_remaining - take);
      lot.dirty = true;
      totalCost += take * lot.unit_cost;
      remainingToTake = round4(remainingToTake - take);
    }

    if (remainingToTake > 0) {
      totalCost += remainingToTake * fallbackUnitCost;
    }

    return round4(totalCost);
  }

  let totalDayOrders = 0;
  let totalDayNetRevenue = 0;
  let totalDayNetProfit = 0;
  let maxAbsDrift = 0;

  for (const biz of fnbBusinesses) {
    const bizProducts = productsByBiz.get(biz.id) ?? [];
    const bizIngredients = ingredientsByBiz.get(biz.id) ?? [];

    let grossRevenue = 0;
    let discounts = 0;
    let cogsTotal = 0;
    let bankFees = 0;
    let deliveryCount = 0;
    let bizOrdersCount = 0;

    for (let hour = biz.hourly_profile.open; hour < biz.hourly_profile.close; hour++) {
      const arrivals = arrivalsByBizHour.get(`${biz.id}:${hour}`) ?? [];
      const capacityPerHour = Math.max(
        6,
        biz.staff_per_shift * (THROUGHPUT_PER_STAFF_HOUR[biz.slug] ?? 16)
      );
      const utilization = arrivals.length / capacityPerHour;
      const avgWaitMin = round2(
        Math.max(1.5, 2.0 + utilization * 6.5 + (utilization > 1 ? (utilization - 1) * 8 : 0))
      );

      let served = 0;
      let abandoned = 0;

      for (const cust of arrivals) {
        const affKey = `${cust.id}:${biz.id}`;
        const aff = affinityMap.get(affKey);

        if (utilization > 1.12 && avgWaitMin > cust.wait_tolerance_min && rand() < 0.6) {
          abandoned++;
          if (aff) {
            aff.affinity_score = round4(Math.max(0.08, aff.affinity_score - 0.025));
            aff.churn_risk = round4(Math.min(0.95, aff.churn_risk + 0.02));
            aff.dirty = true;
          }
          continue;
        }

        served++;
        bizOrdersCount++;

        const itemCount =
          biz.sector === "coffee"
            ? (() => {
                const rItem = rand();
                return rItem < 0.42 ? 1 : rItem < 0.86 ? 2 : 3;
              })()
            : rand() < 0.58
            ? 2
            : 1;
        const chosenItems: PendingOrder["items"] = [];
        let orderSubtotal = 0;
        let orderCogs = 0;

        for (let k = 0; k < itemCount; k++) {
          const prod = bizProducts[Math.floor(rand() * bizProducts.length)];
          const qty = 1;
          const unitPrice = round4(prod.base_price * biz.price_multiplier);
          const lineTotal = round4(unitPrice * qty);

          const recipe = recipesByProduct.get(prod.id) ?? [];
          let itemCogs = 0;
          if (recipe.length > 0) {
            for (const step of recipe) {
              const ingObj = bizIngredients.find((g) => g.id === step.ingredient_id);
              itemCogs = round4(
                itemCogs +
                  consumeFifoIngredient(
                    step.ingredient_id,
                    step.qty_per_unit * qty,
                    ingObj?.unit_cost ?? prod.unit_cost
                  )
              );
            }
          } else {
            itemCogs = round4(prod.unit_cost * qty);
          }

          chosenItems.push({
            product_id: prod.id,
            quantity: qty,
            unit_price: unitPrice,
            unit_cost: itemCogs,
            line_total: lineTotal,
          });

          orderSubtotal = round4(orderSubtotal + lineTotal);
          orderCogs = round4(orderCogs + itemCogs);
        }

        const weatherDelivMult = macro.weather === "rainy" ? 1.32 : 1.0;
        const delivProb = Math.min(
          0.85,
          (DELIVERY_SHARE_BY_SLUG[biz.slug] ?? 0.1) *
            (0.75 + cust.delivery_preference * 0.5) *
            weatherDelivMult
        );
        const isDelivery = cairnActive ? rand() < delivProb : false;
        const channel = isDelivery
          ? "delivery"
          : biz.sector === "restaurant"
          ? rand() < 0.78
            ? "dine_in"
            : "pickup"
          : rand() < 0.7
          ? "in_store"
          : "pickup";

        const payRoll = rand();
        const paymentMethod =
          payRoll < 0.64 ? "card" : payRoll < 0.9 ? "digital_wallet" : "cash";

        const orderDiscount = round4(orderSubtotal * (biz.promo_discount_pct / 100));
        const shippingFee = isDelivery ? round4(biz.delivery_fee_charged) : 0;
        const grossLine = round4(orderSubtotal + shippingFee);
        const totalPaid = round4(grossLine - orderDiscount);
        const mdrFee =
          bankActive && paymentMethod !== "cash"
            ? round4(totalPaid * biz.mdr_rate)
            : 0;
        const satisfactionScore = round2(
          Math.max(1.5, Math.min(5.0, 4.75 - Math.max(0, avgWaitMin - 5) * 0.14 + (rand() - 0.5) * 0.35))
        );

        if (isDelivery) deliveryCount++;

        grossRevenue = round4(grossRevenue + grossLine);
        discounts = round4(discounts + orderDiscount);
        cogsTotal = round4(cogsTotal + orderCogs);
        bankFees = round4(bankFees + mdrFee);

        pendingOrders.push({
          business_id: biz.id,
          customer_id: cust.id,
          sim_day: simDay,
          order_hour: hour,
          channel,
          payment_method: paymentMethod,
          subtotal: orderSubtotal,
          discount: orderDiscount,
          tax: 0,
          shipping_fee: shippingFee,
          mdr_fee: mdrFee,
          total_paid: totalPaid,
          cogs_total: orderCogs,
          is_intercompany: false,
          counterparty_business_id: null,
          satisfaction_score: satisfactionScore,
          sector: biz.sector,
          items: chosenItems,
        });

        if (aff) {
          aff.satisfaction_ema = round4(
            aff.satisfaction_ema * 0.8 + satisfactionScore * 0.2
          );
          aff.affinity_score = round4(
            Math.max(0.1, Math.min(0.99, aff.affinity_score + (satisfactionScore >= 4 ? 0.015 : -0.02)))
          );
          aff.total_orders += 1;
          aff.last_visit_day = simDay;
          aff.churn_risk = round4(
            Math.max(0.05, Math.min(0.9, 1 - aff.satisfaction_ema / 5.5))
          );
          aff.dirty = true;
        }
      }

      pendingQueueMetrics.push({
        business_id: biz.id,
        sim_day: simDay,
        hour_of_day: hour,
        arrivals: arrivals.length,
        served,
        abandoned,
        avg_wait_min: avgWaitMin,
        seat_utilization_pct: round2(Math.min(100, utilization * 72)),
      });
    }

    let wasteCost = 0;
    let inventoryPurchasesCash = 0;

    for (const ing of bizIngredients) {
      const lots = lotsByIngredient.get(ing.id) ?? [];
      let stockRemaining = 0;

      for (const lot of lots) {
        if (lot.qty_remaining <= 0) continue;
        if (lot.expires_day <= simDay) {
          lot.spoiled_qty = round4(lot.spoiled_qty + lot.qty_remaining);
          wasteCost = round4(wasteCost + lot.qty_remaining * lot.unit_cost);
          lot.qty_remaining = 0;
          lot.dirty = true;
        } else {
          if (ing.shelf_life_days <= 3 && lot.id > 0) {
            const trimQty = round4(lot.qty_remaining * (0.03 + rand() * 0.025));
            if (trimQty > 0) {
              lot.qty_remaining = round4(Math.max(0, lot.qty_remaining - trimQty));
              lot.spoiled_qty = round4(lot.spoiled_qty + trimQty);
              wasteCost = round4(wasteCost + trimQty * lot.unit_cost);
              lot.dirty = true;
            }
          }
          stockRemaining = round4(stockRemaining + lot.qty_remaining);
        }
      }

      if (stockRemaining < ing.reorder_point) {
        const buyQty = round4(ing.par_level - stockRemaining);
        if (buyQty > 0) {
          const lotCode = `${ing.code}-LOT-${String(simDay).padStart(3, "0")}`;
          const newLot: SimLot = {
            id: -1,
            business_id: biz.id,
            ingredient_id: ing.id,
            expires_day: simDay + ing.shelf_life_days,
            qty_remaining: buyQty,
            unit_cost: ing.unit_cost,
            spoiled_qty: 0,
          };
          lots.push(newLot);
          lotsByIngredient.set(ing.id, lots);

          pendingNewLots.push({
            business_id: biz.id,
            ingredient_id: ing.id,
            lot_code: lotCode,
            received_day: simDay,
            expires_day: simDay + ing.shelf_life_days,
            qty_received: buyQty,
            qty_remaining: buyQty,
            unit_cost: ing.unit_cost,
          });

          inventoryPurchasesCash = round4(
            inventoryPurchasesCash + buyQty * ing.unit_cost
          );
        }
      }
    }

    const openH = biz.hourly_profile.open;
    const closeH = biz.hourly_profile.close;
    const midH = Math.floor((openH + closeH) / 2);
    const shift1Hours = Math.max(1, midH - openH);
    const shift2Hours = Math.max(1, closeH - midH);
    const shift1Staff = biz.staff_per_shift;
    const shift2Staff = Math.max(1, Math.ceil(biz.staff_per_shift * 0.68));
    const shift1Cost = round4(shift1Staff * shift1Hours * biz.hourly_wage);
    const shift2Cost = round4(shift2Staff * shift2Hours * biz.hourly_wage);
    const laborCost = round4(shift1Cost + shift2Cost);

    pendingShifts.push(
      {
        business_id: biz.id,
        sim_day: simDay,
        shift_name: "Morning Shift",
        start_hour: openH,
        end_hour: midH,
        staff_count: shift1Staff,
        hourly_wage: biz.hourly_wage,
        total_wage_cost: shift1Cost,
      },
      {
        business_id: biz.id,
        sim_day: simDay,
        shift_name: "Afternoon Shift",
        start_hour: midH,
        end_hour: closeH,
        staff_count: shift2Staff,
        hourly_wage: biz.hourly_wage,
        total_wage_cost: shift2Cost,
      }
    );

    const icLeaseInfo = icRetailRentByBiz.get(biz.id);
    const icRetailRent = icLeaseInfo?.amount ?? 0;
    const externalRentOverhead = Math.max(0, round4(biz.daily_rent_overhead - icRetailRent));
    const rentAndOverhead = round4(externalRentOverhead + icRetailRent);
    const marketingCost = round4(biz.daily_marketing_budget);
    const shippingExpense = round4(deliveryCount * DELIVERY_INTERNAL_COST);
    const intercompanyExpense = round4(shippingExpense + bankFees + icRetailRent);
    const netRevenue = round4(grossRevenue - discounts);

    const netProfit = round4(
      netRevenue -
        cogsTotal -
        wasteCost -
        laborCost -
        rentAndOverhead -
        marketingCost -
        shippingExpense -
        bankFees
    );

    const cashNetChange = round4(
      netRevenue -
        inventoryPurchasesCash -
        laborCost -
        rentAndOverhead -
        marketingCost -
        shippingExpense -
        bankFees
    );

    const inventoryAssetDelta = round4(
      inventoryPurchasesCash - cogsTotal - wasteCost
    );

    const endingCash = round4(biz.cash_balance + cashNetChange);

    const ledgerLines: typeof pendingLedger = [];
    const pushLine = (
      account_code: string,
      account_name: string,
      debit: number,
      credit: number,
      is_intercompany = false,
      counterparty_business_id: number | null = null,
      elimination_category: string | null = null
    ) => {
      if (debit === 0 && credit === 0) return;
      ledgerLines.push({
        business_id: biz.id,
        sim_day: simDay,
        account_code,
        account_name,
        debit: round4(debit),
        credit: round4(credit),
        is_intercompany,
        counterparty_business_id,
        elimination_category,
        memo: `Day ${simDay} ${biz.slug}`,
      });
    };

    if (cashNetChange >= 0) {
      pushLine("1000", "Cash", cashNetChange, 0);
    } else {
      pushLine("1000", "Cash", 0, Math.abs(cashNetChange));
    }

    if (inventoryAssetDelta >= 0) {
      pushLine("1200", "Inventory Asset", inventoryAssetDelta, 0);
    } else {
      pushLine("1200", "Inventory Asset", 0, Math.abs(inventoryAssetDelta));
    }

    pushLine("4000", "Gross Revenue", 0, grossRevenue);
    pushLine("4010", "Sales Discounts", discounts, 0);
    pushLine("5000", "Cost of Goods Sold", cogsTotal, 0);
    pushLine("5050", "Perishable Spoilage", wasteCost, 0);
    pushLine("6100", "Labor Expense", laborCost, 0);
    if (externalRentOverhead > 0) {
      pushLine("6200", "Rent & Overhead", externalRentOverhead, 0);
    }
    if (icRetailRent > 0) {
      pushLine(
        "6210",
        "Intercompany Retail Lease Expense",
        icRetailRent,
        0,
        true,
        icLeaseInfo?.propBizId ?? null,
        "intercompany_rent"
      );
    }
    pushLine("6300", "Marketing Expense", marketingCost, 0);
    pushLine(
      "6400",
      "Intercompany Delivery Expense",
      shippingExpense,
      0,
      true,
      cairnId,
      "courier_shipping"
    );
    pushLine(
      "6500",
      "Intercompany Bank MDR",
      bankFees,
      0,
      true,
      bankId,
      "bank_mdr"
    );

    const debitsSum = round4(
      ledgerLines.reduce((acc, l) => acc + l.debit, 0)
    );
    const creditsSum = round4(
      ledgerLines.reduce((acc, l) => acc + l.credit, 0)
    );
    const ledgerImbalance = round4(debitsSum - creditsSum);

    if (Math.abs(ledgerImbalance) > 0.0001) {
      throw new Error(
        `Accounting drift invariant failed for ${biz.slug} on day ${simDay}: imbalance=${ledgerImbalance}`
      );
    }

    const accountingDrift = round4(
      cashNetChange + inventoryAssetDelta - netProfit
    );
    if (Math.abs(accountingDrift) > 0.0001) {
      throw new Error(
        `P&L-to-cash drift invariant failed for ${biz.slug} on day ${simDay}: drift=${accountingDrift}`
      );
    }

    maxAbsDrift = Math.max(
      maxAbsDrift,
      Math.abs(accountingDrift),
      Math.abs(ledgerImbalance)
    );

    pendingLedger.push(...ledgerLines);
    pendingPnl.push({
      business_id: biz.id,
      sim_day: simDay,
      sim_date: simDate,
      orders_count: bizOrdersCount,
      gross_revenue: grossRevenue,
      discounts,
      net_revenue: netRevenue,
      intercompany_revenue: 0,
      cogs: cogsTotal,
      waste_and_returns_cost: wasteCost,
      labor_cost: laborCost,
      rent_and_overhead: rentAndOverhead,
      marketing_cost: marketingCost,
      shipping_expense: shippingExpense,
      bank_fees_and_interest: bankFees,
      intercompany_expense: intercompanyExpense,
      net_profit: netProfit,
      ending_cash: endingCash,
      accounting_drift: accountingDrift,
    });

    businessUpdates.push({ id: biz.id, endingCash });
    mdrLinks.push({
      businessId: biz.id,
      slug: biz.slug,
      mdrAmount: bankFees,
      endingCash,
      creditLimit: biz.credit_limit,
    });

    totalDayOrders += bizOrdersCount;
    totalDayNetRevenue = round4(totalDayNetRevenue + netRevenue);
    totalDayNetProfit = round4(totalDayNetProfit + netProfit);
  }

  const deliveries: DeliveryOrderLink[] = [];

  if (pendingOrders.length > 0) {
    const insertedOrders = await client.query<{ id: string }>(
      `
      INSERT INTO orders (
        business_id, customer_id, sim_day, order_hour, channel, payment_method,
        subtotal, discount, tax, shipping_fee, mdr_fee, total_paid, cogs_total,
        is_intercompany, counterparty_business_id, satisfaction_score
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::bigint[], $3::int[], $4::int[], $5::text[], $6::text[],
        $7::numeric[], $8::numeric[], $9::numeric[], $10::numeric[], $11::numeric[],
        $12::numeric[], $13::numeric[], $14::boolean[], $15::int[], $16::numeric[]
      )
      RETURNING id::text
      `,
      [
        pendingOrders.map((o) => o.business_id),
        pendingOrders.map((o) => o.customer_id),
        pendingOrders.map((o) => o.sim_day),
        pendingOrders.map((o) => o.order_hour),
        pendingOrders.map((o) => o.channel),
        pendingOrders.map((o) => o.payment_method),
        pendingOrders.map((o) => o.subtotal),
        pendingOrders.map((o) => o.discount),
        pendingOrders.map((o) => o.tax),
        pendingOrders.map((o) => o.shipping_fee),
        pendingOrders.map((o) => o.mdr_fee),
        pendingOrders.map((o) => o.total_paid),
        pendingOrders.map((o) => o.cogs_total),
        pendingOrders.map((o) => o.is_intercompany),
        pendingOrders.map((o) => o.counterparty_business_id),
        pendingOrders.map((o) => o.satisfaction_score),
      ]
    );

    const itemOrderIds: number[] = [];
    const itemProdIds: number[] = [];
    const itemQtys: number[] = [];
    const itemPrices: number[] = [];
    const itemCosts: number[] = [];
    const itemTotals: number[] = [];

    insertedOrders.rows.forEach((row, idx) => {
      const oid = Number(row.id);
      const po = pendingOrders[idx];
      if (po.channel === "delivery") {
        deliveries.push({
          orderId: oid,
          businessId: po.business_id,
          customerId: po.customer_id,
          orderHour: po.order_hour,
          sector: po.sector,
          shippingCost: DELIVERY_INTERNAL_COST,
        });
      }
      for (const it of po.items) {
        itemOrderIds.push(oid);
        itemProdIds.push(it.product_id);
        itemQtys.push(it.quantity);
        itemPrices.push(it.unit_price);
        itemCosts.push(it.unit_cost);
        itemTotals.push(it.line_total);
      }
    });

    if (itemOrderIds.length > 0) {
      await client.query(
        `
        INSERT INTO order_items (
          order_id, product_id, quantity, unit_price, unit_cost, line_total
        )
        SELECT * FROM UNNEST(
          $1::bigint[], $2::bigint[], $3::int[], $4::numeric[], $5::numeric[], $6::numeric[]
        )
        `,
        [itemOrderIds, itemProdIds, itemQtys, itemPrices, itemCosts, itemTotals]
      );
    }
  }

  if (pendingQueueMetrics.length > 0) {
    await client.query(
      `
      INSERT INTO hourly_queue_metrics (
        business_id, sim_day, hour_of_day, arrivals, served, abandoned,
        avg_wait_min, seat_utilization_pct
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::int[], $4::int[], $5::int[], $6::int[],
        $7::numeric[], $8::numeric[]
      )
      ON CONFLICT (business_id, sim_day, hour_of_day) DO UPDATE SET
        arrivals = EXCLUDED.arrivals,
        served = EXCLUDED.served,
        abandoned = EXCLUDED.abandoned,
        avg_wait_min = EXCLUDED.avg_wait_min,
        seat_utilization_pct = EXCLUDED.seat_utilization_pct
      `,
      [
        pendingQueueMetrics.map((m) => m.business_id),
        pendingQueueMetrics.map((m) => m.sim_day),
        pendingQueueMetrics.map((m) => m.hour_of_day),
        pendingQueueMetrics.map((m) => m.arrivals),
        pendingQueueMetrics.map((m) => m.served),
        pendingQueueMetrics.map((m) => m.abandoned),
        pendingQueueMetrics.map((m) => m.avg_wait_min),
        pendingQueueMetrics.map((m) => m.seat_utilization_pct),
      ]
    );
  }

  if (pendingShifts.length > 0) {
    await client.query(
      `
      INSERT INTO staff_shifts (
        business_id, sim_day, shift_name, start_hour, end_hour,
        staff_count, hourly_wage, total_wage_cost
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::text[], $4::int[], $5::int[],
        $6::int[], $7::numeric[], $8::numeric[]
      )
      `,
      [
        pendingShifts.map((s) => s.business_id),
        pendingShifts.map((s) => s.sim_day),
        pendingShifts.map((s) => s.shift_name),
        pendingShifts.map((s) => s.start_hour),
        pendingShifts.map((s) => s.end_hour),
        pendingShifts.map((s) => s.staff_count),
        pendingShifts.map((s) => s.hourly_wage),
        pendingShifts.map((s) => s.total_wage_cost),
      ]
    );
  }

  const dirtyLots: SimLot[] = [];
  for (const list of lotsByIngredient.values()) {
    for (const lot of list) {
      if (lot.id > 0 && lot.dirty) {
        dirtyLots.push(lot);
      }
    }
  }
  if (dirtyLots.length > 0) {
    await client.query(
      `
      UPDATE inventory_lots AS l
      SET
        qty_remaining = v.qty_remaining,
        spoiled_qty = v.spoiled_qty
      FROM UNNEST($1::bigint[], $2::numeric[], $3::numeric[]) AS v(id, qty_remaining, spoiled_qty)
      WHERE l.id = v.id
      `,
      [
        dirtyLots.map((l) => l.id),
        dirtyLots.map((l) => l.qty_remaining),
        dirtyLots.map((l) => l.spoiled_qty),
      ]
    );
  }

  if (pendingNewLots.length > 0) {
    await client.query(
      `
      INSERT INTO inventory_lots (
        business_id, ingredient_id, lot_code, received_day, expires_day,
        qty_received, qty_remaining, unit_cost, spoiled_qty
      )
      SELECT
        v.business_id, v.ingredient_id, v.lot_code, v.received_day, v.expires_day,
        v.qty_received, v.qty_remaining, v.unit_cost, 0
      FROM UNNEST(
        $1::int[], $2::bigint[], $3::text[], $4::int[], $5::int[],
        $6::numeric[], $7::numeric[], $8::numeric[]
      ) AS v(business_id, ingredient_id, lot_code, received_day, expires_day, qty_received, qty_remaining, unit_cost)
      ON CONFLICT (lot_code) DO NOTHING
      `,
      [
        pendingNewLots.map((l) => l.business_id),
        pendingNewLots.map((l) => l.ingredient_id),
        pendingNewLots.map((l) => l.lot_code),
        pendingNewLots.map((l) => l.received_day),
        pendingNewLots.map((l) => l.expires_day),
        pendingNewLots.map((l) => l.qty_received),
        pendingNewLots.map((l) => l.qty_remaining),
        pendingNewLots.map((l) => l.unit_cost),
      ]
    );

    const poByBiz = new Map<number, { count: number; cost: number }>();
    for (const lot of pendingNewLots) {
      const cur = poByBiz.get(lot.business_id) ?? { count: 0, cost: 0 };
      cur.count += 1;
      cur.cost = round4(cur.cost + lot.qty_received * lot.unit_cost);
      poByBiz.set(lot.business_id, cur);
    }

    const poBizIds: number[] = [];
    const poSupIds: number[] = [];
    const poCodes: string[] = [];
    const poSimDays: number[] = [];
    const poExpDays: number[] = [];
    const poRecDays: number[] = [];
    const poItems: number[] = [];
    const poCosts: number[] = [];
    const poOnTime: boolean[] = [];
    const poFillRates: number[] = [];

    for (const [bizId, agg] of poByBiz.entries()) {
      const sups = suppliersByBiz.get(bizId);
      if (!sups || sups.length === 0) continue;
      const sup = sups[(simDay + bizId) % sups.length];
      const onTime = rand() < Number(sup.reliability_pct) / 100;
      const delay = onTime ? 0 : rand() < 0.7 ? 1 : 2;
      const expectedDay = simDay + sup.lead_time_days;
      const receivedDay = expectedDay + delay;
      const fillRate = round2(onTime ? 97 + rand() * 3 : 90 + rand() * 7);

      poBizIds.push(bizId);
      poSupIds.push(sup.id);
      poCodes.push(`PO-${sup.supplier_code}-D${String(simDay).padStart(3, "0")}`);
      poSimDays.push(simDay);
      poExpDays.push(expectedDay);
      poRecDays.push(receivedDay);
      poItems.push(agg.count);
      poCosts.push(agg.cost);
      poOnTime.push(onTime);
      poFillRates.push(fillRate);
    }

    if (poCodes.length > 0) {
      await client.query(
        `
        INSERT INTO purchase_orders (
          business_id, supplier_id, po_code, sim_day, expected_day, received_day,
          items_count, total_cost, on_time, fill_rate_pct, status
        )
        SELECT * FROM UNNEST(
          $1::int[], $2::int[], $3::text[], $4::int[], $5::int[], $6::int[],
          $7::int[], $8::numeric[], $9::boolean[], $10::numeric[], $11::text[]
        )
        ON CONFLICT (po_code) DO NOTHING
        `,
        [
          poBizIds,
          poSupIds,
          poCodes,
          poSimDays,
          poExpDays,
          poRecDays,
          poItems,
          poCosts,
          poOnTime,
          poFillRates,
          poCodes.map(() => "received"),
        ]
      );
    }
  }

  const dirtyAffs = Array.from(affinityMap.values()).filter((a) => a.dirty);
  if (dirtyAffs.length > 0) {
    await client.query(
      `
      UPDATE customer_brand_affinity AS a
      SET
        affinity_score = v.affinity_score,
        satisfaction_ema = v.satisfaction_ema,
        total_orders = v.total_orders,
        last_visit_day = v.last_visit_day,
        churn_risk = v.churn_risk
      FROM UNNEST(
        $1::bigint[], $2::int[], $3::numeric[], $4::numeric[], $5::int[], $6::int[], $7::numeric[]
      ) AS v(customer_id, business_id, affinity_score, satisfaction_ema, total_orders, last_visit_day, churn_risk)
      WHERE a.customer_id = v.customer_id AND a.business_id = v.business_id
      `,
      [
        dirtyAffs.map((a) => a.customer_id),
        dirtyAffs.map((a) => a.business_id),
        dirtyAffs.map((a) => a.affinity_score),
        dirtyAffs.map((a) => a.satisfaction_ema),
        dirtyAffs.map((a) => a.total_orders),
        dirtyAffs.map((a) => a.last_visit_day),
        dirtyAffs.map((a) => a.churn_risk),
      ]
    );
  }

  if (pendingPnl.length > 0) {
    await client.query(
      `
      INSERT INTO daily_business_pnl (
        business_id, sim_day, sim_date, orders_count, gross_revenue, discounts,
        net_revenue, intercompany_revenue, cogs, waste_and_returns_cost,
        labor_cost, rent_and_overhead, marketing_cost, shipping_expense,
        bank_fees_and_interest, intercompany_expense, net_profit, ending_cash,
        accounting_drift
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::int[], $3::date[], $4::int[], $5::numeric[], $6::numeric[],
        $7::numeric[], $8::numeric[], $9::numeric[], $10::numeric[], $11::numeric[],
        $12::numeric[], $13::numeric[], $14::numeric[], $15::numeric[], $16::numeric[],
        $17::numeric[], $18::numeric[], $19::numeric[]
      )
      ON CONFLICT (business_id, sim_day) DO UPDATE SET
        orders_count = EXCLUDED.orders_count,
        gross_revenue = EXCLUDED.gross_revenue,
        discounts = EXCLUDED.discounts,
        net_revenue = EXCLUDED.net_revenue,
        cogs = EXCLUDED.cogs,
        waste_and_returns_cost = EXCLUDED.waste_and_returns_cost,
        labor_cost = EXCLUDED.labor_cost,
        rent_and_overhead = EXCLUDED.rent_and_overhead,
        marketing_cost = EXCLUDED.marketing_cost,
        shipping_expense = EXCLUDED.shipping_expense,
        bank_fees_and_interest = EXCLUDED.bank_fees_and_interest,
        intercompany_expense = EXCLUDED.intercompany_expense,
        net_profit = EXCLUDED.net_profit,
        ending_cash = EXCLUDED.ending_cash,
        accounting_drift = EXCLUDED.accounting_drift
      `,
      [
        pendingPnl.map((p) => p.business_id),
        pendingPnl.map((p) => p.sim_day),
        pendingPnl.map((p) => p.sim_date),
        pendingPnl.map((p) => p.orders_count),
        pendingPnl.map((p) => p.gross_revenue),
        pendingPnl.map((p) => p.discounts),
        pendingPnl.map((p) => p.net_revenue),
        pendingPnl.map((p) => p.intercompany_revenue),
        pendingPnl.map((p) => p.cogs),
        pendingPnl.map((p) => p.waste_and_returns_cost),
        pendingPnl.map((p) => p.labor_cost),
        pendingPnl.map((p) => p.rent_and_overhead),
        pendingPnl.map((p) => p.marketing_cost),
        pendingPnl.map((p) => p.shipping_expense),
        pendingPnl.map((p) => p.bank_fees_and_interest),
        pendingPnl.map((p) => p.intercompany_expense),
        pendingPnl.map((p) => p.net_profit),
        pendingPnl.map((p) => p.ending_cash),
        pendingPnl.map((p) => p.accounting_drift),
      ]
    );
  }

  if (pendingLedger.length > 0) {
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
        pendingLedger.map((l) => l.business_id),
        pendingLedger.map((l) => l.sim_day),
        pendingLedger.map((l) => l.account_code),
        pendingLedger.map((l) => l.account_name),
        pendingLedger.map((l) => l.debit),
        pendingLedger.map((l) => l.credit),
        pendingLedger.map((l) => l.is_intercompany),
        pendingLedger.map((l) => l.counterparty_business_id),
        pendingLedger.map((l) => l.elimination_category),
        pendingLedger.map((l) => l.memo),
      ]
    );
  }

  if (businessUpdates.length > 0) {
    await client.query(
      `
      UPDATE businesses AS b
      SET
        cash_balance = v.ending_cash,
        current_sim_day = $3
      FROM UNNEST($1::int[], $2::numeric[]) AS v(id, ending_cash)
      WHERE b.id = v.id
      `,
      [
        businessUpdates.map((u) => u.id),
        businessUpdates.map((u) => u.endingCash),
        simDay,
      ]
    );
  }

  return {
    simDay,
    simDate,
    brandsSimulated: fnbBusinesses.length,
    totalOrders: totalDayOrders,
    totalNetRevenue: totalDayNetRevenue,
    totalNetProfit: totalDayNetProfit,
    maxAbsDrift,
    deliveries,
    mdrLinks,
  };
}
