import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";

export const dynamic = "force-dynamic";

export interface DecisionEvaluation {
  id: number;
  business_id: number;
  slug: string;
  brand_name: string;
  sector: string;
  sim_day: number;
  decision_type: string;
  title: string;
  description: string;
  parameter_before: Record<string, unknown>;
  parameter_after: Record<string, unknown>;
  actor_email: string | null;
  created_at: string;
  before_days: number;
  after_days: number;
  before_avg_rev: number;
  after_avg_rev: number;
  before_avg_profit: number;
  after_avg_profit: number;
  before_avg_orders: number;
  after_avg_orders: number;
  before_avg_waste: number;
  after_avg_waste: number;
  spillovers: Array<{
    slug: string;
    brand_name: string;
    before_avg_rev: number;
    after_avg_rev: number;
    delta_pct: number;
  }>;
}

export async function GET() {
  try {
    const sql = getSql();
    const decisionsRows = await sql`
      SELECT
        d.id::int AS id,
        d.business_id,
        b.slug,
        b.brand_name,
        b.sector,
        d.sim_day,
        d.decision_type,
        d.title,
        d.description,
        d.parameter_before,
        d.parameter_after,
        d.actor_email,
        d.created_at::text AS created_at
      FROM management_decisions d
      JOIN businesses b ON b.id = d.business_id
      ORDER BY d.sim_day DESC, d.id DESC
    `;

    const pnlRows = await sql`
      SELECT
        p.business_id,
        b.slug,
        b.brand_name,
        b.sector,
        p.sim_day,
        p.orders_count,
        p.net_revenue::float8 AS net_revenue,
        p.net_profit::float8 AS net_profit,
        COALESCE(p.waste_and_returns_cost, 0)::float8 AS waste_and_returns_cost
      FROM daily_business_pnl p
      JOIN businesses b ON b.id = p.business_id
    `;

    type PnlEntry = {
      business_id: number;
      slug: string;
      brand_name: string;
      sector: string;
      sim_day: number;
      orders_count: number;
      net_revenue: number;
      net_profit: number;
      waste_and_returns_cost: number;
    };

    const allPnl = pnlRows as PnlEntry[];
    const evaluations: DecisionEvaluation[] = [];

    for (const d of decisionsRows as Array<{
      id: number;
      business_id: number;
      slug: string;
      brand_name: string;
      sector: string;
      sim_day: number;
      decision_type: string;
      title: string;
      description: string;
      parameter_before: Record<string, unknown>;
      parameter_after: Record<string, unknown>;
      actor_email: string | null;
      created_at: string;
    }>) {
      const targetBefore = allPnl.filter(
        (p) =>
          p.business_id === d.business_id &&
          p.sim_day > Math.max(0, d.sim_day - 7) &&
          p.sim_day <= d.sim_day
      );
      const targetAfter = allPnl.filter(
        (p) =>
          p.business_id === d.business_id &&
          p.sim_day > d.sim_day &&
          p.sim_day <= d.sim_day + 7
      );

      const avg = (arr: number[]) =>
        arr.length > 0
          ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) / 100
          : 0;

      // Cross-brand spillover in same sector
      const peerSlugs = Array.from(
        new Set(
          allPnl
            .filter((p) => p.sector === d.sector && p.business_id !== d.business_id)
            .map((p) => p.slug)
        )
      );

      const spillovers = peerSlugs.map((peerSlug) => {
        const pBefore = allPnl.filter(
          (p) =>
            p.slug === peerSlug &&
            p.sim_day > Math.max(0, d.sim_day - 7) &&
            p.sim_day <= d.sim_day
        );
        const pAfter = allPnl.filter(
          (p) =>
            p.slug === peerSlug &&
            p.sim_day > d.sim_day &&
            p.sim_day <= d.sim_day + 7
        );
        const bRev = avg(pBefore.map((x) => x.net_revenue));
        const aRev = avg(pAfter.map((x) => x.net_revenue));
        const deltaPct =
          bRev > 0 ? Math.round(((aRev - bRev) / bRev) * 10000) / 100 : 0;
        const brandName =
          pBefore[0]?.brand_name ?? pAfter[0]?.brand_name ?? peerSlug;
        return {
          slug: peerSlug,
          brand_name: brandName,
          before_avg_rev: bRev,
          after_avg_rev: aRev,
          delta_pct: deltaPct,
        };
      });

      evaluations.push({
        ...d,
        before_days: targetBefore.length,
        after_days: targetAfter.length,
        before_avg_rev: avg(targetBefore.map((x) => x.net_revenue)),
        after_avg_rev: avg(targetAfter.map((x) => x.net_revenue)),
        before_avg_profit: avg(targetBefore.map((x) => x.net_profit)),
        after_avg_profit: avg(targetAfter.map((x) => x.net_profit)),
        before_avg_orders: avg(targetBefore.map((x) => x.orders_count)),
        after_avg_orders: avg(targetAfter.map((x) => x.orders_count)),
        before_avg_waste: avg(targetBefore.map((x) => x.waste_and_returns_cost)),
        after_avg_waste: avg(targetAfter.map((x) => x.waste_and_returns_cost)),
        spillovers,
      });
    }

    return NextResponse.json({ decisions: evaluations });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load decisions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole("manager");
  if (auth.errorResponse || !auth.user) {
    return auth.errorResponse ?? NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const actor = auth.user;

  try {
    const body = (await req.json()) as {
      businessId?: number;
      decisionType?: string;
      title?: string;
      description?: string;
      rationale?: string;
      // Operating params (Holding + Brand Marketing/Hours tabs)
      price_multiplier?: number;
      promo_discount_pct?: number;
      staff_per_shift?: number;
      hourly_wage?: number;
      daily_marketing_budget?: number;
      daily_rent_overhead?: number;
      delivery_fee_charged?: number;
      mdr_rate?: number;
      // Pricing & Catalog
      productId?: number;
      newPrice?: number;
      isActive?: boolean;
      sku?: string;
      name?: string;
      category?: string;
      basePrice?: number;
      unitCost?: number;
      recipes?: Array<{ ingredientId: number; qtyPerUnit: number }>;
      colorName?: string;
      initialVariantQty?: number;
      // Inventory & Supply
      ingredientId?: number;
      reorderPoint?: number;
      parLevel?: number;
      variantId?: number;
      addQty?: number;
      // Markdown campaigns (Clothing / Retail)
      campaignId?: number;
      discountPct?: number;
      durationDays?: number;
    };

    const businessId = Number(body.businessId);
    const decisionType = (body.decisionType ?? "operating_lever_adjustment").trim();
    const rationale = (body.rationale ?? body.description ?? "").trim();

    if (!businessId) {
      return NextResponse.json(
        { error: "businessId is required." },
        { status: 400 }
      );
    }

    const sql = getSql();

    const clockRows = await sql`
      SELECT c.current_sim_day, b.sector, b.brand_name
      FROM sim_global_clock c
      JOIN businesses b ON b.id = ${businessId}
      WHERE c.id = 1
      LIMIT 1
    `;
    const ctxRow = clockRows[0] as
      | { current_sim_day: number; sector: string; brand_name: string }
      | undefined;

    if (!ctxRow) {
      return NextResponse.json(
        { error: "Target business not found." },
        { status: 404 }
      );
    }

    const simDay = Number(ctxRow.current_sim_day);

    async function insertDecisionLog(
      type: string,
      logTitle: string,
      logDesc: string,
      paramBefore: Record<string, unknown>,
      paramAfter: Record<string, unknown>
    ) {
      const inserted = await sql`
        INSERT INTO management_decisions (
          business_id, sim_day, decision_type, title, description,
          parameter_before, parameter_after, actor_user_id, actor_email
        )
        VALUES (
          ${businessId},
          ${simDay},
          ${type},
          ${logTitle},
          ${logDesc},
          ${JSON.stringify(paramBefore)}::jsonb,
          ${JSON.stringify(paramAfter)}::jsonb,
          ${actor.id}::uuid,
          ${actor.email}
        )
        RETURNING id::int AS id
      `;
      return (inserted[0] as { id: number }).id;
    }

    if (decisionType === "change_price") {
      const productId = Number(body.productId);
      const newPrice = Number(body.newPrice);
      if (!productId || !Number.isFinite(newPrice) || newPrice <= 0) {
        return NextResponse.json(
          { error: "Valid productId and positive newPrice are required." },
          { status: 400 }
        );
      }
      const prodRows = await sql`
        SELECT id::int AS id, sku, name, base_price::float8 AS base_price
        FROM products
        WHERE id = ${productId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const prod = prodRows[0] as
        | { id: number; sku: string; name: string; base_price: number }
        | undefined;
      if (!prod) {
        return NextResponse.json(
          { error: "Product not found for this business." },
          { status: 404 }
        );
      }
      const roundedPrice = Math.round(newPrice * 100) / 100;
      await sql`
        UPDATE products
        SET base_price = ${roundedPrice}
        WHERE id = ${productId} AND business_id = ${businessId}
      `;
      const logTitle =
        (body.title ?? "").trim() ||
        `Reprice ${prod.name}: $${prod.base_price.toFixed(2)} -> $${roundedPrice.toFixed(2)}`;
      const decisionId = await insertDecisionLog(
        "change_price",
        logTitle,
        rationale || `Adjusted ${prod.sku} base rate to $${roundedPrice.toFixed(2)}.`,
        { sku: prod.sku, product: prod.name, base_price: prod.base_price },
        { sku: prod.sku, product: prod.name, base_price: roundedPrice }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "toggle_product") {
      const productId = Number(body.productId);
      if (!productId) {
        return NextResponse.json(
          { error: "productId is required." },
          { status: 400 }
        );
      }
      const prodRows = await sql`
        SELECT id::int AS id, sku, name, is_active
        FROM products
        WHERE id = ${productId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const prod = prodRows[0] as
        | { id: number; sku: string; name: string; is_active: boolean }
        | undefined;
      if (!prod) {
        return NextResponse.json(
          { error: "Product not found for this business." },
          { status: 404 }
        );
      }
      const nextActive =
        typeof body.isActive === "boolean" ? body.isActive : !prod.is_active;
      await sql`
        UPDATE products
        SET is_active = ${nextActive}
        WHERE id = ${productId} AND business_id = ${businessId}
      `;
      const logTitle =
        (body.title ?? "").trim() ||
        `${nextActive ? "Activate" : "Discontinue"} ${prod.name} (${prod.sku})`;
      const decisionId = await insertDecisionLog(
        "toggle_product",
        logTitle,
        rationale || `Catalog status changed from ${prod.is_active ? "ACTIVE" : "PAUSED"} to ${nextActive ? "ACTIVE" : "PAUSED"}.`,
        { sku: prod.sku, is_active: prod.is_active },
        { sku: prod.sku, is_active: nextActive }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "introduce_product") {
      const sku = (body.sku ?? "").trim().toUpperCase();
      const name = (body.name ?? "").trim();
      const category = (body.category ?? "Signature").trim();
      const basePrice = Number(body.basePrice);

      if (!sku || !name || !Number.isFinite(basePrice) || basePrice <= 0) {
        return NextResponse.json(
          { error: "Unique SKU, item name, and positive basePrice are required." },
          { status: 400 }
        );
      }

      const dupRows = await sql`
        SELECT id::int AS id FROM products WHERE sku = ${sku} LIMIT 1
      `;
      if (dupRows.length > 0) {
        return NextResponse.json(
          { error: `SKU '${sku}' already exists. Please use a unique SKU code.` },
          { status: 400 }
        );
      }

      const recipes = Array.isArray(body.recipes)
        ? body.recipes.filter(
            (r) => Number(r.ingredientId) > 0 && Number(r.qtyPerUnit) > 0
          )
        : [];

      let computedUnitCost =
        Number.isFinite(Number(body.unitCost)) && Number(body.unitCost) >= 0
          ? Math.round(Number(body.unitCost) * 100) / 100
          : Math.round(basePrice * 0.35 * 100) / 100;

      if (recipes.length > 0) {
        const ingIds = recipes.map((r) => Number(r.ingredientId));
        const ingRows = await sql`
          SELECT id::int AS id, unit_cost::float8 AS unit_cost
          FROM ingredients
          WHERE business_id = ${businessId} AND id = ANY(${ingIds}::int[])
        `;
        const costMap = new Map<number, number>();
        for (const r of ingRows as Array<{ id: number; unit_cost: number }>) {
          costMap.set(r.id, r.unit_cost);
        }
        let recipeCost = 0;
        for (const r of recipes) {
          recipeCost += (costMap.get(Number(r.ingredientId)) ?? 0) * Number(r.qtyPerUnit);
        }
        if (recipeCost > 0 && body.unitCost === undefined) {
          computedUnitCost = Math.round(recipeCost * 10000) / 10000;
        }
      }

      const roundedBasePrice = Math.round(basePrice * 100) / 100;
      const insertedProd = await sql`
        INSERT INTO products (business_id, sku, name, category, base_price, unit_cost, is_active)
        VALUES (${businessId}, ${sku}, ${name}, ${category}, ${roundedBasePrice}, ${computedUnitCost}, TRUE)
        RETURNING id::int AS id
      `;
      const newProductId = (insertedProd[0] as { id: number }).id;

      for (const r of recipes) {
        const ingExists = await sql`
          SELECT id::int AS id FROM ingredients
          WHERE id = ${Number(r.ingredientId)} AND business_id = ${businessId}
          LIMIT 1
        `;
        if (ingExists.length > 0) {
          await sql`
            INSERT INTO product_recipes (product_id, ingredient_id, qty_per_unit)
            VALUES (${newProductId}, ${Number(r.ingredientId)}, ${Number(r.qtyPerUnit)})
            ON CONFLICT (product_id, ingredient_id) DO UPDATE
            SET qty_per_unit = EXCLUDED.qty_per_unit
          `;
        }
      }

      if (ctxRow.sector === "clothing") {
        const sizes = ["S", "M", "L", "XL"];
        const colorName = (body.colorName ?? "House Neutral").trim();
        const initQty = Math.max(2, Math.min(200, Math.round(Number(body.initialVariantQty ?? 14))));
        for (const sz of sizes) {
          const vSku = `${sku}-${sz}`;
          const varRows = await sql`
            INSERT INTO product_variants (product_id, variant_sku, size_label, color_name)
            VALUES (${newProductId}, ${vSku}, ${sz}, ${colorName})
            ON CONFLICT (variant_sku) DO UPDATE SET color_name = EXCLUDED.color_name
            RETURNING id::int AS id
          `;
          const varId = (varRows[0] as { id: number }).id;
          await sql`
            INSERT INTO variant_inventory (variant_id, business_id, qty_on_hand, last_restock_day, days_on_hand)
            VALUES (${varId}, ${businessId}, ${initQty}, ${simDay}, 0)
            ON CONFLICT (variant_id) DO NOTHING
          `;
        }
      }

      const logTitle =
        (body.title ?? "").trim() || `Launch ${name} (${sku}) at $${roundedBasePrice.toFixed(2)}`;
      const decisionId = await insertDecisionLog(
        "introduce_product",
        logTitle,
        rationale || `Introduced ${category} SKU ${sku} with unit cost $${computedUnitCost.toFixed(2)}.`,
        { sku: null },
        { sku, name, category, base_price: roundedBasePrice, unit_cost: computedUnitCost }
      );
      return NextResponse.json({ ok: true, decisionId, productId: newProductId }, { status: 201 });
    }

    if (decisionType === "update_inventory_policy") {
      const ingredientId = Number(body.ingredientId);
      const reorderPoint = Number(body.reorderPoint);
      const parLevel = Number(body.parLevel);

      if (
        !ingredientId ||
        !Number.isFinite(reorderPoint) ||
        !Number.isFinite(parLevel) ||
        reorderPoint < 0 ||
        parLevel < reorderPoint
      ) {
        return NextResponse.json(
          { error: "Valid ingredientId, reorderPoint >= 0, and parLevel >= reorderPoint are required." },
          { status: 400 }
        );
      }

      const ingRows = await sql`
        SELECT id::int AS id, name, unit, reorder_point::float8 AS reorder_point, par_level::float8 AS par_level
        FROM ingredients
        WHERE id = ${ingredientId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const ing = ingRows[0] as
        | { id: number; name: string; unit: string; reorder_point: number; par_level: number }
        | undefined;
      if (!ing) {
        return NextResponse.json(
          { error: "Input material not found for this business." },
          { status: 404 }
        );
      }

      await sql`
        UPDATE ingredients
        SET reorder_point = ${reorderPoint}, par_level = ${parLevel}
        WHERE id = ${ingredientId} AND business_id = ${businessId}
      `;

      const logTitle =
        (body.title ?? "").trim() ||
        `Update ${ing.name} policy: ROP ${ing.reorder_point} -> ${reorderPoint}, Par ${ing.par_level} -> ${parLevel}`;
      const decisionId = await insertDecisionLog(
        "update_inventory_policy",
        logTitle,
        rationale || `Adjusted replenishment thresholds for ${ing.name} (${ing.unit}).`,
        { ingredient: ing.name, reorder_point: ing.reorder_point, par_level: ing.par_level },
        { ingredient: ing.name, reorder_point: reorderPoint, par_level: parLevel }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "restock_variant") {
      const variantId = Number(body.variantId);
      const addQty = Math.round(Number(body.addQty ?? 0));
      if (!variantId || !Number.isFinite(addQty) || addQty < 1 || addQty > 500) {
        return NextResponse.json(
          { error: "Valid variantId and addQty (1..500) are required." },
          { status: 400 }
        );
      }

      const varRows = await sql`
        SELECT pv.id::int AS id, pv.variant_sku, pv.size_label, p.name AS product_name, vi.qty_on_hand
        FROM product_variants pv
        JOIN products p ON p.id = pv.product_id
        JOIN variant_inventory vi ON vi.variant_id = pv.id
        WHERE pv.id = ${variantId} AND vi.business_id = ${businessId}
        LIMIT 1
      `;
      const variant = varRows[0] as
        | { id: number; variant_sku: string; size_label: string; product_name: string; qty_on_hand: number }
        | undefined;
      if (!variant) {
        return NextResponse.json(
          { error: "Variant inventory record not found." },
          { status: 404 }
        );
      }

      const nextQty = variant.qty_on_hand + addQty;
      await sql`
        UPDATE variant_inventory
        SET qty_on_hand = ${nextQty}, last_restock_day = ${simDay}, days_on_hand = 0
        WHERE variant_id = ${variantId} AND business_id = ${businessId}
      `;

      const logTitle =
        (body.title ?? "").trim() ||
        `Restock ${variant.variant_sku} (+${addQty} units -> ${nextQty} on hand)`;
      const decisionId = await insertDecisionLog(
        "restock_variant",
        logTitle,
        rationale || `Replenished ${variant.product_name} size ${variant.size_label}.`,
        { variant_sku: variant.variant_sku, qty_on_hand: variant.qty_on_hand },
        { variant_sku: variant.variant_sku, qty_on_hand: nextQty, added: addQty }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "create_markdown") {
      const productId = Number(body.productId);
      const campaignTitle = (body.title ?? "").trim() || "Seasonal Markdown Campaign";
      const discountPct = Math.max(5, Math.min(60, Number(body.discountPct ?? 15)));
      const durationDays = Math.max(1, Math.min(30, Math.round(Number(body.durationDays ?? 7))));

      if (!productId) {
        return NextResponse.json(
          { error: "productId is required to schedule a markdown campaign." },
          { status: 400 }
        );
      }

      const prodRows = await sql`
        SELECT id::int AS id, name, sku
        FROM products
        WHERE id = ${productId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const prod = prodRows[0] as { id: number; name: string; sku: string } | undefined;
      if (!prod) {
        return NextResponse.json(
          { error: "Product not found for this business." },
          { status: 404 }
        );
      }

      const startDay = simDay + 1;
      const endDay = startDay + durationDays - 1;
      await sql`
        INSERT INTO markdown_campaigns (
          business_id, product_id, title, discount_pct, start_day, end_day, is_active
        )
        VALUES (
          ${businessId}, ${productId}, ${campaignTitle}, ${discountPct}, ${startDay}, ${endDay}, TRUE
        )
      `;

      const decisionId = await insertDecisionLog(
        "create_markdown",
        `${campaignTitle}: ${discountPct}% off ${prod.name}`,
        rationale || `Scheduled ${durationDays}-day markdown window (D${startDay}–D${endDay}).`,
        { markdown: "NONE" },
        { product: prod.sku, discount_pct: discountPct, start_day: startDay, end_day: endDay }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "toggle_markdown") {
      const campaignId = Number(body.campaignId);
      if (!campaignId) {
        return NextResponse.json({ error: "campaignId is required." }, { status: 400 });
      }
      const campRows = await sql`
        SELECT id::int AS id, title, is_active
        FROM markdown_campaigns
        WHERE id = ${campaignId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const camp = campRows[0] as { id: number; title: string; is_active: boolean } | undefined;
      if (!camp) {
        return NextResponse.json({ error: "Markdown campaign not found." }, { status: 404 });
      }
      const nextActive = typeof body.isActive === "boolean" ? body.isActive : !camp.is_active;
      await sql`
        UPDATE markdown_campaigns
        SET is_active = ${nextActive}
        WHERE id = ${campaignId} AND business_id = ${businessId}
      `;
      const decisionId = await insertDecisionLog(
        "toggle_markdown",
        `${nextActive ? "Resume" : "Pause"} markdown: ${camp.title}`,
        rationale || `Campaign active flag switched to ${nextActive}.`,
        { title: camp.title, is_active: camp.is_active },
        { title: camp.title, is_active: nextActive }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    // Default / Backwards-compatible Holding + Marketing & Staffing/Operations levers
    const title = (body.title ?? "").trim();
    if (!title) {
      return NextResponse.json(
        { error: "title is required for operating parameter decisions." },
        { status: 400 }
      );
    }

    const beforeRows = await sql`
      SELECT
        p.price_multiplier::float8 AS price_multiplier,
        p.promo_discount_pct::float8 AS promo_discount_pct,
        p.staff_per_shift,
        p.hourly_wage::float8 AS hourly_wage,
        p.daily_marketing_budget::float8 AS daily_marketing_budget,
        p.daily_rent_overhead::float8 AS daily_rent_overhead,
        p.delivery_fee_charged::float8 AS delivery_fee_charged,
        p.mdr_rate::float8 AS mdr_rate
      FROM business_operating_params p
      WHERE p.business_id = ${businessId}
      LIMIT 1
    `;

    const before = beforeRows[0] as
      | {
          price_multiplier: number;
          promo_discount_pct: number;
          staff_per_shift: number;
          hourly_wage: number;
          daily_marketing_budget: number;
          daily_rent_overhead: number;
          delivery_fee_charged: number;
          mdr_rate: number;
        }
      | undefined;

    if (!before) {
      return NextResponse.json(
        { error: "Target business parameters not found." },
        { status: 404 }
      );
    }

    const nextPrice = Math.max(
      0.5,
      Math.min(2.0, Number(body.price_multiplier ?? before.price_multiplier))
    );
    const nextPromo = Math.max(
      0,
      Math.min(50, Number(body.promo_discount_pct ?? before.promo_discount_pct))
    );
    const nextStaff = Math.max(
      1,
      Math.min(30, Math.round(Number(body.staff_per_shift ?? before.staff_per_shift)))
    );
    const nextWage = Math.max(
      8,
      Math.min(75, Number(body.hourly_wage ?? before.hourly_wage))
    );
    const nextMkt = Math.max(
      0,
      Math.min(2500, Number(body.daily_marketing_budget ?? before.daily_marketing_budget))
    );
    const nextRent = Math.max(
      20,
      Math.min(2500, Number(body.daily_rent_overhead ?? before.daily_rent_overhead))
    );
    const nextDeliveryFee = Math.max(
      0,
      Math.min(50, Number(body.delivery_fee_charged ?? before.delivery_fee_charged))
    );
    const nextMdr = Math.max(
      0.005,
      Math.min(0.1, Number(body.mdr_rate ?? before.mdr_rate))
    );

    await sql`
      UPDATE business_operating_params
      SET
        price_multiplier = ${nextPrice},
        promo_discount_pct = ${nextPromo},
        staff_per_shift = ${nextStaff},
        hourly_wage = ${nextWage},
        daily_marketing_budget = ${nextMkt},
        daily_rent_overhead = ${nextRent},
        delivery_fee_charged = ${nextDeliveryFee},
        mdr_rate = ${nextMdr},
        updated_at = now()
      WHERE business_id = ${businessId}
    `;

    const paramBefore = {
      price_multiplier: before.price_multiplier,
      promo_discount_pct: before.promo_discount_pct,
      staff_per_shift: before.staff_per_shift,
      hourly_wage: before.hourly_wage,
      daily_marketing_budget: before.daily_marketing_budget,
      daily_rent_overhead: before.daily_rent_overhead,
      delivery_fee_charged: before.delivery_fee_charged,
      mdr_rate: before.mdr_rate,
    };
    const paramAfter = {
      price_multiplier: nextPrice,
      promo_discount_pct: nextPromo,
      staff_per_shift: nextStaff,
      hourly_wage: nextWage,
      daily_marketing_budget: nextMkt,
      daily_rent_overhead: nextRent,
      delivery_fee_charged: nextDeliveryFee,
      mdr_rate: nextMdr,
    };

    const decisionId = await insertDecisionLog(
      decisionType,
      title,
      rationale,
      paramBefore,
      paramAfter
    );

    return NextResponse.json({ ok: true, decisionId }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to log decision";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
