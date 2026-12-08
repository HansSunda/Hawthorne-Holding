import type { PoolClient } from "pg";
import {
  createPrng,
  getDayMacroSignals,
  round2,
  round4,
  type DeliveryOrderLink,
  type EngineSelectOptions,
  type SubsidiaryMdrLink,
} from "@/lib/sim/fnbEngine";

export interface ClothingDaySummary {
  brandsSimulated: number;
  totalOrders: number;
  totalReturns: number;
  totalNetRevenue: number;
  totalNetProfit: number;
  maxAbsDrift: number;
  deliveries: DeliveryOrderLink[];
  mdrLinks: SubsidiaryMdrLink[];
}

interface ClothingBiz {
  id: number;
  slug: string;
  brand_name: string;
  seed: number;
  cash_balance: number;
  credit_limit: number;
  price_multiplier: number;
  promo_discount_pct: number;
  staff_per_shift: number;
  hourly_wage: number;
  daily_marketing_budget: number;
  daily_rent_overhead: number;
  delivery_fee_charged: number;
  mdr_rate: number;
  open_hour: number;
  close_hour: number;
}

interface VariantStock {
  variant_id: number;
  product_id: number;
  business_id: number;
  size_label: "S" | "M" | "L" | "XL";
  base_price: number;
  unit_cost: number;
  qty_on_hand: number;
  last_restock_day: number;
  days_on_hand: number;
  dirty?: boolean;
}

const CLOTHING_INTERNAL_SHIPPING_COST = 6.5;

export async function simulateClothingDay(
  client: PoolClient,
  simDay: number,
  simDate: string,
  options?: EngineSelectOptions
): Promise<ClothingDaySummary> {
  const rand = createPrng(20261200, simDay);

  const bizRes = await client.query<{
    id: number;
    slug: string;
    brand_name: string;
    sector: string;
    seed: number;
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
    open_hour: number | null;
    close_hour: number | null;
  }>(`
    SELECT
      b.id, b.slug, b.brand_name, b.sector, b.seed,
      b.cash_balance::text, b.credit_limit::text,
      p.price_multiplier::text, p.promo_discount_pct::text,
      p.staff_per_shift, p.hourly_wage::text,
      p.daily_marketing_budget::text, p.daily_rent_overhead::text,
      p.delivery_fee_charged::text, p.mdr_rate::text,
      p.open_hour, p.close_hour
    FROM businesses b
    LEFT JOIN business_operating_params p ON p.business_id = b.id
    ORDER BY b.id ASC
  `);

  const cairnId = bizRes.rows.find((b) => b.slug === "cairn-courier")?.id ?? null;
  const bankId = bizRes.rows.find((b) => b.slug === "sterling-vale")?.id ?? null;

  const cairnActive = options?.cairnActive ?? true;
  const bankActive = options?.bankActive ?? true;
  const propActive = options?.propActive ?? true;

  const clothingBrands: ClothingBiz[] = bizRes.rows
    .filter(
      (b) =>
        b.sector === "clothing" &&
        (!options?.activeSlugs || options.activeSlugs.has(b.slug))
    )
    .map((b) => ({
      id: b.id,
      slug: b.slug,
      brand_name: b.brand_name,
      seed: b.seed,
      cash_balance: Number(b.cash_balance),
      credit_limit: Number(b.credit_limit),
      price_multiplier: Number(b.price_multiplier ?? 1),
      promo_discount_pct: Number(b.promo_discount_pct ?? 0),
      staff_per_shift: b.staff_per_shift ?? 3,
      hourly_wage: Number(b.hourly_wage ?? 20),
      daily_marketing_budget: Number(b.daily_marketing_budget ?? 70),
      daily_rent_overhead: Number(b.daily_rent_overhead ?? 245),
      delivery_fee_charged: Number(b.delivery_fee_charged ?? 6.5),
      mdr_rate: Number(b.mdr_rate ?? 0.018),
      open_hour: Math.max(7, Math.min(13, b.open_hour ?? 10)),
      close_hour: Math.max(15, Math.min(23, b.close_hour ?? 20)),
    }));

  if (clothingBrands.length === 0) {
    return {
      brandsSimulated: 0,
      totalOrders: 0,
      totalReturns: 0,
      totalNetRevenue: 0,
      totalNetProfit: 0,
      maxAbsDrift: 0,
      deliveries: [],
      mdrLinks: [],
    };
  }

  const brandIds = clothingBrands.map((b) => b.id);

  // Optional internal retail boutique lease obligations owed to Hawthorne Properties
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
      [brandIds, simDay]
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

  const varRes = await client.query<{
    variant_id: string;
    product_id: string;
    business_id: number;
    size_label: "S" | "M" | "L" | "XL";
    base_price: string;
    unit_cost: string;
    qty_on_hand: number;
    last_restock_day: number;
    days_on_hand: number;
  }>(
    `
    SELECT
      pv.id::text AS variant_id,
      p.id::text AS product_id,
      p.business_id,
      pv.size_label,
      p.base_price::text,
      p.unit_cost::text,
      vi.qty_on_hand,
      vi.last_restock_day,
      vi.days_on_hand
    FROM product_variants pv
    JOIN products p ON p.id = pv.product_id
    JOIN variant_inventory vi ON vi.variant_id = pv.id
    WHERE p.business_id = ANY($1::int[]) AND pv.is_active = true AND p.is_active = true
    ORDER BY pv.id ASC
    `,
    [brandIds]
  );

  const custRes = await client.query<{
    id: string;
    price_sensitivity: string;
    delivery_preference: string;
    apparel_size_pref: "S" | "M" | "L" | "XL";
  }>(
    `SELECT id::text, price_sensitivity::text, delivery_preference::text, apparel_size_pref FROM market_customers`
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
    [brandIds]
  );

  // Active scheduled SKU markdown campaigns for simDay
  const mdRes = await client.query<{
    product_id: string | null;
    business_id: number;
    discount_pct: string;
  }>(
    `SELECT product_id::text, business_id, discount_pct::text
     FROM markdown_campaigns
     WHERE business_id = ANY($1::int[])
       AND is_active = true
       AND $2 >= start_day
       AND $2 <= end_day`,
    [brandIds, simDay]
  );

  const supRes = await client.query<{
    id: number;
    business_id: number;
    supplier_code: string;
    lead_time_days: number;
    reliability_pct: string;
  }>(
    `SELECT id, business_id, supplier_code, lead_time_days, reliability_pct::text FROM suppliers WHERE business_id = ANY($1::int[]) AND is_active = true ORDER BY business_id, id`,
    [brandIds]
  );
  const suppliersByBiz = new Map<number, typeof supRes.rows>();
  for (const s of supRes.rows) {
    const arr = suppliersByBiz.get(s.business_id) ?? [];
    arr.push(s);
    suppliersByBiz.set(s.business_id, arr);
  }
  const productMarkdownMap = new Map<number, number>();
  const brandHasMarkdown = new Map<number, number>();
  for (const m of mdRes.rows) {
    const pct = Number(m.discount_pct ?? 0);
    if (m.product_id) {
      const pid = Number(m.product_id);
      productMarkdownMap.set(pid, Math.max(productMarkdownMap.get(pid) ?? 0, pct));
    }
    brandHasMarkdown.set(
      m.business_id,
      Math.max(brandHasMarkdown.get(m.business_id) ?? 0, pct)
    );
  }

  const variantsByBiz = new Map<number, VariantStock[]>();
  const variantById = new Map<number, VariantStock>();
  for (const r of varRes.rows) {
    const v: VariantStock = {
      variant_id: Number(r.variant_id),
      product_id: Number(r.product_id),
      business_id: r.business_id,
      size_label: r.size_label,
      base_price: Number(r.base_price),
      unit_cost: Number(r.unit_cost),
      qty_on_hand: r.qty_on_hand,
      last_restock_day: r.last_restock_day,
      days_on_hand: r.days_on_hand,
    };
    const arr = variantsByBiz.get(r.business_id) ?? [];
    arr.push(v);
    variantsByBiz.set(r.business_id, arr);
    variantById.set(v.variant_id, v);
  }

  const customers = custRes.rows.map((r) => ({
    id: Number(r.id),
    price_sensitivity: Number(r.price_sensitivity),
    delivery_preference: Number(r.delivery_preference),
    apparel_size_pref: r.apparel_size_pref,
  }));

  const affinityMap = new Map<
    string,
    {
      customer_id: number;
      business_id: number;
      affinity_score: number;
      satisfaction_ema: number;
      total_orders: number;
      last_visit_day: number | null;
      churn_risk: number;
      dirty?: boolean;
    }
  >();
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

  interface PendingOrder {
    business_id: number;
    customer_id: number;
    sim_day: number;
    order_hour: number;
    channel: string;
    payment_method: string;
    subtotal: number;
    discount: number;
    shipping_fee: number;
    mdr_fee: number;
    total_paid: number;
    cogs_total: number;
    satisfaction_score: number;
    returnCandidate?: {
      reason: "size_mismatch" | "fit_preference" | "defect" | "changed_mind";
      refundAmount: number;
      variantId: number;
      unitCost: number;
      restockable: boolean;
    };
    items: Array<{
      product_id: number;
      variant_id: number;
      quantity: number;
      unit_price: number;
      unit_cost: number;
      line_total: number;
    }>;
  }

  const pendingOrders: PendingOrder[] = [];
  const pendingMovements: Array<{
    business_id: number;
    variant_id: number;
    sim_day: number;
    movement_type: "restock" | "sale" | "return_restock" | "write_off";
    qty_delta: number;
    unit_cost: number;
    note: string;
  }> = [];
  const pendingRestockPos = new Map<number, { items: number; cost: number }>();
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

  const macro = getDayMacroSignals(simDay, simDate);
  const isDropDay = simDay % 7 === 6 || simDay % 7 === 0;
  const totalApparelTraffic = Math.round(
    (isDropDay ? 56 : 36) *
      (0.9 + rand() * 0.2) *
      (macro.isPaydayWindow ? 1.15 : 1.0) *
      (macro.weather === "rainy" ? 0.94 : 1.0)
  );

  // Distribute apparel shoppers across the 2 clothing brands
  const ordersByBrand = new Map<number, typeof customers>();
  for (let i = 0; i < totalApparelTraffic; i++) {
    const cust = customers[Math.floor(rand() * customers.length)];
    const weights = clothingBrands.map((b) => {
      const aff = affinityMap.get(`${cust.id}:${b.id}`)?.affinity_score ?? 0.5;
      const dropLift = b.slug === "wren-stitch" && isDropDay ? 1.85 : 1.0;
      const activeMd = brandHasMarkdown.get(b.id) ?? 0;
      const effectivePromo = Math.max(b.promo_discount_pct, activeMd * 0.6);
      const promoLift =
        1 + (effectivePromo / 100) * (0.9 + cust.price_sensitivity * 1.5);
      const hoursFactor = Math.max(
        0.7,
        Math.min(1.25, (b.close_hour - b.open_hour) / 10)
      );
      const pricePenalty = Math.max(
        0.4,
        1 - (b.price_multiplier - 1) * (0.6 + cust.price_sensitivity)
      );
      return Math.max(0.1, aff * dropLift * promoLift * pricePenalty * hoursFactor);
    });
    const sumW = weights.reduce((a, b) => a + b, 0);
    let roll = rand() * sumW;
    let chosen = clothingBrands[0];
    for (let idx = 0; idx < clothingBrands.length; idx++) {
      roll -= weights[idx];
      if (roll <= 0) {
        chosen = clothingBrands[idx];
        break;
      }
    }
    const arr = ordersByBrand.get(chosen.id) ?? [];
    arr.push(cust);
    ordersByBrand.set(chosen.id, arr);
  }

  let totalClothingOrders = 0;
  let totalClothingReturns = 0;
  let totalClothingNetRev = 0;
  let totalClothingNetProfit = 0;
  let maxAbsDrift = 0;

  for (const biz of clothingBrands) {
    const shoppers = ordersByBrand.get(biz.id) ?? [];
    const variants = variantsByBiz.get(biz.id) ?? [];

    let grossRevenue = 0;
    let discounts = 0;
    let cogsTotal = 0;
    let returnCashRefunds = 0;
    let nonRestockableWriteoff = 0;
    let inventoryPurchasesCash = 0;
    let bankFees = 0;
    let deliveryCount = 0;
    let bizOrders = 0;

    for (const cust of shoppers) {
      const matchingSize = variants.filter(
        (v) => v.size_label === cust.apparel_size_pref && v.qty_on_hand > 0
      );
      const fallbackPool = variants.filter((v) => v.qty_on_hand > 0);
      const candidatePool =
        matchingSize.length > 0 ? matchingSize : fallbackPool;

      const aff = affinityMap.get(`${cust.id}:${biz.id}`);

      if (candidatePool.length === 0) {
        // Complete stockout hurts affinity
        if (aff) {
          aff.affinity_score = round4(Math.max(0.08, aff.affinity_score - 0.04));
          aff.churn_risk = round4(Math.min(0.95, aff.churn_risk + 0.03));
          aff.dirty = true;
        }
        continue;
      }

      const chosenVar =
        candidatePool[Math.floor(rand() * candidatePool.length)];
      chosenVar.qty_on_hand -= 1;
      chosenVar.dirty = true;

      bizOrders++;
      const openSpan = Math.max(2, biz.close_hour - biz.open_hour);
      const orderHour = Math.min(23, Math.floor(biz.open_hour + rand() * openSpan));
      const unitPrice = round4(chosenVar.base_price * biz.price_multiplier);
      const unitCost = round4(chosenVar.unit_cost);
      const skuMdPct = productMarkdownMap.get(chosenVar.product_id) ?? 0;
      const effectiveDiscountPct = Math.max(biz.promo_discount_pct, skuMdPct);
      const discount = round4(unitPrice * (effectiveDiscountPct / 100));
      const isDelivery = cairnActive
        ? rand() < (macro.weather === "rainy" ? 0.84 : 0.7)
        : false;
      const channel = isDelivery ? "delivery" : "in_store";
      const paymentMethod = rand() < 0.72 ? "card" : "digital_wallet";
      const shippingFee = isDelivery ? round4(biz.delivery_fee_charged) : 0;
      const grossLine = round4(unitPrice + shippingFee);
      const totalPaid = round4(grossLine - discount);
      const mdrFee = bankActive ? round4(totalPaid * biz.mdr_rate) : 0;

      if (isDelivery) deliveryCount++;

      // Return simulation (~6.5% Linen & Loom, ~11% Wren & Stitch)
      const baseReturnRate = biz.slug === "wren-stitch" ? 0.11 : 0.065;
      const sizeMismatchPenalty =
        chosenVar.size_label !== cust.apparel_size_pref ? 0.1 : 0;
      const isReturned = rand() < baseReturnRate + sizeMismatchPenalty;

      let returnCandidate: PendingOrder["returnCandidate"] | undefined;
      if (isReturned) {
        totalClothingReturns++;
        const refundAmount = round4(unitPrice - discount);
        const restockable = rand() < 0.78;
        returnCashRefunds = round4(returnCashRefunds + refundAmount);
        if (restockable) {
          chosenVar.qty_on_hand += 1;
        } else {
          nonRestockableWriteoff = round4(nonRestockableWriteoff + unitCost);
        }
        const reasons = [
          "size_mismatch",
          "fit_preference",
          "defect",
          "changed_mind",
        ] as const;
        returnCandidate = {
          reason:
            chosenVar.size_label !== cust.apparel_size_pref
              ? "size_mismatch"
              : reasons[Math.floor(rand() * reasons.length)],
          refundAmount,
          variantId: chosenVar.variant_id,
          unitCost: restockable ? 0 : unitCost,
          restockable,
        };
        pendingMovements.push({
          business_id: biz.id,
          variant_id: chosenVar.variant_id,
          sim_day: simDay,
          movement_type: restockable ? "return_restock" : "write_off",
          qty_delta: restockable ? 1 : -1,
          unit_cost: unitCost,
          note: `Return ${returnCandidate.reason}`,
        });
      }

      pendingMovements.push({
        business_id: biz.id,
        variant_id: chosenVar.variant_id,
        sim_day: simDay,
        movement_type: "sale",
        qty_delta: -1,
        unit_cost: unitCost,
        note: `Apparel ${channel} sale`,
      });

      const satisfactionScore = round2(
        isReturned
          ? 2.8 + rand() * 0.8
          : matchingSize.length > 0
          ? 4.35 + rand() * 0.55
          : 3.5 + rand() * 0.6
      );

      grossRevenue = round4(grossRevenue + grossLine);
      discounts = round4(discounts + discount);
      if (!isReturned) {
        cogsTotal = round4(cogsTotal + unitCost);
      }
      bankFees = round4(bankFees + mdrFee);

      pendingOrders.push({
        business_id: biz.id,
        customer_id: cust.id,
        sim_day: simDay,
        order_hour: orderHour,
        channel,
        payment_method: paymentMethod,
        subtotal: unitPrice,
        discount,
        shipping_fee: shippingFee,
        mdr_fee: mdrFee,
        total_paid: totalPaid,
        cogs_total: unitCost,
        satisfaction_score: satisfactionScore,
        returnCandidate,
        items: [
          {
            product_id: chosenVar.product_id,
            variant_id: chosenVar.variant_id,
            quantity: 1,
            unit_price: unitPrice,
            unit_cost: unitCost,
            line_total: unitPrice,
          },
        ],
      });

      if (aff) {
        aff.satisfaction_ema = round4(
          aff.satisfaction_ema * 0.8 + satisfactionScore * 0.2
        );
        aff.affinity_score = round4(
          Math.max(
            0.1,
            Math.min(
              0.99,
              aff.affinity_score + (isReturned ? -0.025 : 0.015)
            )
          )
        );
        aff.total_orders += 1;
        aff.last_visit_day = simDay;
        aff.dirty = true;
      }
    }

    // Restock depleted apparel variants & track days_on_hand
    for (const v of variants) {
      v.days_on_hand += 1;
      v.dirty = true;
      if (v.qty_on_hand <= 6) {
        const parTarget =
          v.size_label === "M" || v.size_label === "L" ? 22 : 14;
        const buyQty = Math.max(0, parTarget - v.qty_on_hand);
        if (buyQty > 0) {
          v.qty_on_hand += buyQty;
          v.last_restock_day = simDay;
          v.days_on_hand = 0;
          inventoryPurchasesCash = round4(
            inventoryPurchasesCash + buyQty * v.unit_cost
          );
          pendingMovements.push({
            business_id: biz.id,
            variant_id: v.variant_id,
            sim_day: simDay,
            movement_type: "restock",
            qty_delta: buyQty,
            unit_cost: v.unit_cost,
            note: `Auto-replenish to par ${parTarget}`,
          });
          const curPo = pendingRestockPos.get(biz.id) ?? { items: 0, cost: 0 };
          curPo.items += buyQty;
          curPo.cost = round4(curPo.cost + buyQty * v.unit_cost);
          pendingRestockPos.set(biz.id, curPo);
        }
      }
    }

    const netRevenue = round4(grossRevenue - discounts);
    const wasteAndReturnsCost = round4(
      returnCashRefunds + nonRestockableWriteoff
    );
    const openSpanHours = Math.max(4, Math.min(16, biz.close_hour - biz.open_hour));
    const shiftHours = Math.max(4, Math.round(openSpanHours * 0.9));
    const laborCost = round4(biz.staff_per_shift * shiftHours * biz.hourly_wage);
    const icLeaseInfo = icRetailRentByBiz.get(biz.id);
    const icRetailRent = icLeaseInfo?.amount ?? 0;
    const externalRentOverhead = Math.max(0, round4(biz.daily_rent_overhead - icRetailRent));
    const rentAndOverhead = round4(externalRentOverhead + icRetailRent);
    const marketingCost = round4(biz.daily_marketing_budget);
    const shippingExpense = round4(
      deliveryCount * CLOTHING_INTERNAL_SHIPPING_COST
    );
    const intercompanyExpense = round4(shippingExpense + bankFees + icRetailRent);

    const netProfit = round4(
      netRevenue -
        cogsTotal -
        wasteAndReturnsCost -
        laborCost -
        rentAndOverhead -
        marketingCost -
        shippingExpense -
        bankFees
    );

    const cashNetChange = round4(
      netRevenue -
        inventoryPurchasesCash -
        returnCashRefunds -
        laborCost -
        rentAndOverhead -
        marketingCost -
        shippingExpense -
        bankFees
    );

    const inventoryAssetDelta = round4(
      inventoryPurchasesCash - cogsTotal - nonRestockableWriteoff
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
      pushLine("1200", "Apparel Inventory Asset", inventoryAssetDelta, 0);
    } else {
      pushLine("1200", "Apparel Inventory Asset", 0, Math.abs(inventoryAssetDelta));
    }

    pushLine("4000", "Gross Apparel Revenue", 0, grossRevenue);
    pushLine("4010", "Sales Discounts", discounts, 0);
    pushLine("5000", "Cost of Goods Sold", cogsTotal, 0);
    pushLine("5055", "Customer Returns & Write-Offs", wasteAndReturnsCost, 0);
    pushLine("6100", "Store Labor Expense", laborCost, 0);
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

    const debitsSum = round4(ledgerLines.reduce((a, l) => a + l.debit, 0));
    const creditsSum = round4(ledgerLines.reduce((a, l) => a + l.credit, 0));
    const ledgerImbalance = round4(debitsSum - creditsSum);
    const accountingDrift = round4(
      cashNetChange + inventoryAssetDelta - netProfit
    );

    if (Math.abs(ledgerImbalance) > 0.0001 || Math.abs(accountingDrift) > 0.0001) {
      throw new Error(
        `Clothing accounting invariant failed for ${biz.slug} day ${simDay}: drift=${accountingDrift}, imbalance=${ledgerImbalance}`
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
      orders_count: bizOrders,
      gross_revenue: grossRevenue,
      discounts,
      net_revenue: netRevenue,
      intercompany_revenue: 0,
      cogs: cogsTotal,
      waste_and_returns_cost: wasteAndReturnsCost,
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

    totalClothingOrders += bizOrders;
    totalClothingNetRev = round4(totalClothingNetRev + netRevenue);
    totalClothingNetProfit = round4(totalClothingNetProfit + netProfit);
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
        pendingOrders.map(() => 0),
        pendingOrders.map((o) => o.shipping_fee),
        pendingOrders.map((o) => o.mdr_fee),
        pendingOrders.map((o) => o.total_paid),
        pendingOrders.map((o) => o.cogs_total),
        pendingOrders.map(() => false),
        pendingOrders.map(() => null),
        pendingOrders.map((o) => o.satisfaction_score),
      ]
    );

    const itemOrderIds: number[] = [];
    const itemProdIds: number[] = [];
    const itemVariantIds: number[] = [];
    const itemQtys: number[] = [];
    const itemPrices: number[] = [];
    const itemCosts: number[] = [];
    const itemTotals: number[] = [];

    const retOrderIds: number[] = [];
    const retBizIds: number[] = [];
    const retVarIds: number[] = [];
    const retDays: number[] = [];
    const retReasons: string[] = [];
    const retRefunds: number[] = [];
    const retRestock: boolean[] = [];
    const retWriteoffs: number[] = [];

    insertedOrders.rows.forEach((row, idx) => {
      const oid = Number(row.id);
      const po = pendingOrders[idx];
      if (po.channel === "delivery") {
        deliveries.push({
          orderId: oid,
          businessId: po.business_id,
          customerId: po.customer_id,
          orderHour: po.order_hour,
          sector: "clothing",
          shippingCost: CLOTHING_INTERNAL_SHIPPING_COST,
        });
      }
      for (const it of po.items) {
        itemOrderIds.push(oid);
        itemProdIds.push(it.product_id);
        itemVariantIds.push(it.variant_id);
        itemQtys.push(it.quantity);
        itemPrices.push(it.unit_price);
        itemCosts.push(it.unit_cost);
        itemTotals.push(it.line_total);
      }
      if (po.returnCandidate) {
        retOrderIds.push(oid);
        retBizIds.push(po.business_id);
        retVarIds.push(po.returnCandidate.variantId);
        retDays.push(po.sim_day);
        retReasons.push(po.returnCandidate.reason);
        retRefunds.push(po.returnCandidate.refundAmount);
        retRestock.push(po.returnCandidate.restockable);
        retWriteoffs.push(po.returnCandidate.unitCost);
      }
    });

    if (itemOrderIds.length > 0) {
      await client.query(
        `
        INSERT INTO order_items (
          order_id, product_id, variant_id, quantity, unit_price, unit_cost, line_total
        )
        SELECT * FROM UNNEST(
          $1::bigint[], $2::bigint[], $3::bigint[], $4::int[], $5::numeric[], $6::numeric[], $7::numeric[]
        )
        `,
        [
          itemOrderIds,
          itemProdIds,
          itemVariantIds,
          itemQtys,
          itemPrices,
          itemCosts,
          itemTotals,
        ]
      );
    }

    if (retOrderIds.length > 0) {
      await client.query(
        `
        INSERT INTO order_returns (
          order_id, business_id, variant_id, sim_day, reason,
          refund_amount, restockable, write_off_cost
        )
        SELECT * FROM UNNEST(
          $1::bigint[], $2::int[], $3::bigint[], $4::int[], $5::text[],
          $6::numeric[], $7::boolean[], $8::numeric[]
        )
        `,
        [
          retOrderIds,
          retBizIds,
          retVarIds,
          retDays,
          retReasons,
          retRefunds,
          retRestock,
          retWriteoffs,
        ]
      );
    }
  }

  const dirtyVars = Array.from(variantById.values()).filter((v) => v.dirty);
  if (dirtyVars.length > 0) {
    await client.query(
      `
      UPDATE variant_inventory AS vi
      SET
        qty_on_hand = v.qty_on_hand,
        last_restock_day = v.last_restock_day,
        days_on_hand = v.days_on_hand
      FROM UNNEST($1::bigint[], $2::int[], $3::int[], $4::int[]) AS v(variant_id, qty_on_hand, last_restock_day, days_on_hand)
      WHERE vi.variant_id = v.variant_id
      `,
      [
        dirtyVars.map((v) => v.variant_id),
        dirtyVars.map((v) => v.qty_on_hand),
        dirtyVars.map((v) => v.last_restock_day),
        dirtyVars.map((v) => v.days_on_hand),
      ]
    );
  }

  if (pendingMovements.length > 0) {
    await client.query(
      `
      INSERT INTO variant_stock_movements (
        business_id, variant_id, sim_day, movement_type, qty_delta, unit_cost, note
      )
      SELECT * FROM UNNEST(
        $1::int[], $2::bigint[], $3::int[], $4::text[], $5::int[], $6::numeric[], $7::text[]
      )
      `,
      [
        pendingMovements.map((m) => m.business_id),
        pendingMovements.map((m) => m.variant_id),
        pendingMovements.map((m) => m.sim_day),
        pendingMovements.map((m) => m.movement_type),
        pendingMovements.map((m) => m.qty_delta),
        pendingMovements.map((m) => m.unit_cost),
        pendingMovements.map((m) => m.note),
      ]
    );
  }

  if (pendingRestockPos.size > 0) {
    for (const [bizId, agg] of pendingRestockPos.entries()) {
      const sups = suppliersByBiz.get(bizId);
      if (!sups || sups.length === 0) continue;
      const sup = sups[(simDay + bizId) % sups.length];
      const onTime = rand() < Number(sup.reliability_pct) / 100;
      const delay = onTime ? 0 : 1;
      await client.query(
        `
        INSERT INTO purchase_orders (
          business_id, supplier_id, po_code, sim_day, expected_day, received_day,
          items_count, total_cost, on_time, fill_rate_pct, status
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'received')
        ON CONFLICT (po_code) DO NOTHING
        `,
        [
          bizId,
          sup.id,
          `PO-${sup.supplier_code}-D${String(simDay).padStart(3, "0")}`,
          simDay,
          simDay + sup.lead_time_days,
          simDay + sup.lead_time_days + delay,
          agg.items,
          agg.cost,
          onTime,
          round2(onTime ? 97 + rand() * 3 : 91 + rand() * 6),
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
        last_visit_day = v.last_visit_day
      FROM UNNEST(
        $1::bigint[], $2::int[], $3::numeric[], $4::numeric[], $5::int[], $6::int[]
      ) AS v(customer_id, business_id, affinity_score, satisfaction_ema, total_orders, last_visit_day)
      WHERE a.customer_id = v.customer_id AND a.business_id = v.business_id
      `,
      [
        dirtyAffs.map((a) => a.customer_id),
        dirtyAffs.map((a) => a.business_id),
        dirtyAffs.map((a) => a.affinity_score),
        dirtyAffs.map((a) => a.satisfaction_ema),
        dirtyAffs.map((a) => a.total_orders),
        dirtyAffs.map((a) => a.last_visit_day),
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
    brandsSimulated: clothingBrands.length,
    totalOrders: totalClothingOrders,
    totalReturns: totalClothingReturns,
    totalNetRevenue: totalClothingNetRev,
    totalNetProfit: totalClothingNetProfit,
    maxAbsDrift,
    deliveries,
    mdrLinks,
  };
}
