import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { logSystemEvent } from "@/lib/systemLog";
import {
  loadEvaluatedDecisions,
  type DecisionEvaluation,
  type SectorAuditMetrics,
} from "@/lib/decisionEval";

export type { DecisionEvaluation, SectorAuditMetrics };

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const evaluations = await loadEvaluatedDecisions();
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
      open_hour?: number;
      close_hour?: number;
      min_credit_score?: number;
      origination_fee_rate?: number;
      deposit_apy_spread?: number;
      sla_target_multiplier?: number;
      fuel_surcharge_per_km?: number;
      max_stops_per_driver?: number;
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
      // Real Estate Operating Params & Specific Controls
      rent_rate_multiplier?: number;
      sale_price_multiplier?: number;
      lease_incentive_pct?: number;
      daily_maintenance_budget?: number;
      daily_facility_budget?: number;
      daily_security_budget?: number;
      occupancy_strategy?: string;
      propertyId?: number;
      listingStatus?: string;
      projectId?: number;
      priorityLevel?: string;
      constructionBudget?: number;
      amount?: number;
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
      const id = (inserted[0] as { id: number }).id;
      void logSystemEvent({
        category: "decision",
        action: type,
        actorEmail: actor.email,
        actorRole: actor.role,
        statusCode: 200,
        severity: "info",
        details: { decisionId: id, businessId, simDay, title: logTitle },
      });
      return id;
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

    if (decisionType === "real_estate_listing_status") {
      const propertyId = Number(body.propertyId);
      const listingStatus = String(body.listingStatus ?? "").trim();
      const allowedStatuses = new Set([
        "leased",
        "for_lease",
        "for_sale",
        "under_development",
        "sold",
        "held",
      ]);
      if (!propertyId || !allowedStatuses.has(listingStatus)) {
        return NextResponse.json(
          { error: "Valid propertyId and listingStatus are required." },
          { status: 400 }
        );
      }
      const pRows = await sql`
        SELECT id, property_code, property_name, listing_status
        FROM properties
        WHERE id = ${propertyId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const prop = pRows[0] as
        | { id: number; property_code: string; property_name: string; listing_status: string }
        | undefined;
      if (!prop) {
        return NextResponse.json({ error: "Property not found." }, { status: 404 });
      }
      await sql`
        UPDATE properties
        SET listing_status = ${listingStatus}
        WHERE id = ${propertyId} AND business_id = ${businessId}
      `;
      const logTitle =
        (body.title ?? "").trim() ||
        `${prop.property_code} listing status: ${prop.listing_status} -> ${listingStatus}`;
      const decisionId = await insertDecisionLog(
        "real_estate_listing_status",
        logTitle,
        rationale || `Updated ${prop.property_name} market listing status to ${listingStatus}.`,
        { property_code: prop.property_code, listing_status: prop.listing_status },
        { property_code: prop.property_code, listing_status: listingStatus }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "real_estate_project_priority") {
      const projectId = Number(body.projectId);
      const priorityLevel = String(body.priorityLevel ?? "").trim();
      const allowedPri = new Set(["high", "normal", "low"]);
      if (!projectId || !allowedPri.has(priorityLevel)) {
        return NextResponse.json(
          { error: "Valid projectId and priorityLevel (high | normal | low) required." },
          { status: 400 }
        );
      }
      const dpRows = await sql`
        SELECT id, project_code, project_name, priority_level, construction_budget::float8 AS construction_budget
        FROM development_projects
        WHERE id = ${projectId} AND business_id = ${businessId}
        LIMIT 1
      `;
      const dp = dpRows[0] as
        | {
            id: number;
            project_code: string;
            project_name: string;
            priority_level: string;
            construction_budget: number;
          }
        | undefined;
      if (!dp) {
        return NextResponse.json({ error: "Development project not found." }, { status: 404 });
      }
      const nextBudget =
        body.constructionBudget !== undefined && Number(body.constructionBudget) >= 50000
          ? Math.round(Number(body.constructionBudget) * 100) / 100
          : dp.construction_budget;

      await sql`
        UPDATE development_projects
        SET priority_level = ${priorityLevel}, construction_budget = ${nextBudget}
        WHERE id = ${projectId} AND business_id = ${businessId}
      `;
      const logTitle =
        (body.title ?? "").trim() ||
        `${dp.project_code} dev priority: ${dp.priority_level} -> ${priorityLevel}`;
      const decisionId = await insertDecisionLog(
        "real_estate_project_priority",
        logTitle,
        rationale ||
          `Updated ${dp.project_name} priority to ${priorityLevel} and budget to $${nextBudget.toLocaleString()}.`,
        {
          project_code: dp.project_code,
          priority_level: dp.priority_level,
          construction_budget: dp.construction_budget,
        },
        {
          project_code: dp.project_code,
          priority_level: priorityLevel,
          construction_budget: nextBudget,
        }
      );
      return NextResponse.json({ ok: true, decisionId }, { status: 201 });
    }

    if (decisionType === "real_estate_equity_injection") {
      const amount = Math.round(Number(body.amount ?? 0) * 100) / 100;
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
        return NextResponse.json(
          { error: "Positive equity injection amount (up to $10,000,000) required." },
          { status: 400 }
        );
      }

      const bsRows = await sql`
        SELECT
          sim_day,
          cash_balance::float8 AS cash_balance,
          total_assets::float8 AS total_assets,
          paid_in_equity::float8 AS paid_in_equity,
          total_equity::float8 AS total_equity,
          financing_cash_flow::float8 AS financing_cash_flow
        FROM property_balance_sheet_daily
        WHERE business_id = ${businessId}
        ORDER BY sim_day DESC
        LIMIT 1
      `;
      const curBs = bsRows[0] as
        | {
            sim_day: number;
            cash_balance: number;
            total_assets: number;
            paid_in_equity: number;
            total_equity: number;
            financing_cash_flow: number;
          }
        | undefined;
      if (!curBs) {
        return NextResponse.json(
          { error: "Property balance sheet snapshot not found." },
          { status: 404 }
        );
      }

      const nextCash = Math.round((curBs.cash_balance + amount) * 10000) / 10000;
      const nextAssets = Math.round((curBs.total_assets + amount) * 10000) / 10000;
      const nextPaidIn = Math.round((curBs.paid_in_equity + amount) * 10000) / 10000;
      const nextEquity = Math.round((curBs.total_equity + amount) * 10000) / 10000;
      const nextFcf = Math.round((curBs.financing_cash_flow + amount) * 10000) / 10000;

      await sql`
        UPDATE property_balance_sheet_daily
        SET
          cash_balance = ${nextCash},
          total_assets = ${nextAssets},
          paid_in_equity = ${nextPaidIn},
          total_equity = ${nextEquity},
          financing_cash_flow = ${nextFcf},
          balance_sheet_imbalance = 0
        WHERE business_id = ${businessId} AND sim_day = ${curBs.sim_day}
      `;
      await sql`
        UPDATE businesses SET cash_balance = ${nextCash} WHERE id = ${businessId}
      `;
      await sql`
        UPDATE bank_accounts
        SET balance = ${nextCash}
        WHERE owner_business_id = ${businessId} AND account_scope = 'internal_subsidiary'
      `;
      await sql`
        UPDATE daily_business_pnl
        SET ending_cash = ${nextCash}
        WHERE business_id = ${businessId} AND sim_day = ${curBs.sim_day}
      `;
      await sql`
        INSERT INTO ledger_entries (
          business_id, sim_day, account_code, account_name, debit, credit,
          is_intercompany, memo
        )
        VALUES
          (${businessId}, ${simDay}, '1000', 'Cash', ${amount}, 0, false, ${`D${simDay} Paid-In Equity Injection`}),
          (${businessId}, ${simDay}, '3100', 'Paid-In Equity Capital', 0, ${amount}, false, ${`D${simDay} Paid-In Equity Injection`})
      `;

      const logTitle =
        (body.title ?? "").trim() ||
        `Paid-in Equity Capital Injection: +$${amount.toLocaleString()}`;
      const decisionId = await insertDecisionLog(
        "real_estate_equity_injection",
        logTitle,
        rationale || `Allocated $${amount.toLocaleString()} paid-in equity into Hawthorne Properties Group.`,
        { paid_in_equity: curBs.paid_in_equity, cash_balance: curBs.cash_balance },
        { paid_in_equity: nextPaidIn, cash_balance: nextCash }
      );
      return NextResponse.json({ ok: true, decisionId, nextCash }, { status: 201 });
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
        p.mdr_rate::float8 AS mdr_rate,
        COALESCE(p.open_hour, 7) AS open_hour,
        COALESCE(p.close_hour, 20) AS close_hour,
        COALESCE(p.min_credit_score, 585) AS min_credit_score,
        COALESCE(p.origination_fee_rate, 0.015)::float8 AS origination_fee_rate,
        COALESCE(p.deposit_apy_spread, 0)::float8 AS deposit_apy_spread,
        COALESCE(p.sla_target_multiplier, 1)::float8 AS sla_target_multiplier,
        COALESCE(p.fuel_surcharge_per_km, 0.48)::float8 AS fuel_surcharge_per_km,
        COALESCE(p.max_stops_per_driver, 24) AS max_stops_per_driver,
        COALESCE(p.rent_rate_multiplier, 1.0)::float8 AS rent_rate_multiplier,
        COALESCE(p.sale_price_multiplier, 1.0)::float8 AS sale_price_multiplier,
        COALESCE(p.lease_incentive_pct, 0)::float8 AS lease_incentive_pct,
        COALESCE(p.daily_maintenance_budget, 450)::float8 AS daily_maintenance_budget,
        COALESCE(p.daily_facility_budget, 320)::float8 AS daily_facility_budget,
        COALESCE(p.daily_security_budget, 220)::float8 AS daily_security_budget,
        COALESCE(p.occupancy_strategy, 'balanced') AS occupancy_strategy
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
          open_hour: number;
          close_hour: number;
          min_credit_score: number;
          origination_fee_rate: number;
          deposit_apy_spread: number;
          sla_target_multiplier: number;
          fuel_surcharge_per_km: number;
          max_stops_per_driver: number;
          rent_rate_multiplier: number;
          sale_price_multiplier: number;
          lease_incentive_pct: number;
          daily_maintenance_budget: number;
          daily_facility_budget: number;
          daily_security_budget: number;
          occupancy_strategy: string;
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
    const nextOpenHour = Math.max(
      5,
      Math.min(13, Math.round(Number(body.open_hour ?? before.open_hour)))
    );
    const nextCloseHour = Math.max(
      nextOpenHour + 4,
      Math.min(23, Math.round(Number(body.close_hour ?? before.close_hour)))
    );
    const nextMinCredit = Math.max(
      500,
      Math.min(760, Math.round(Number(body.min_credit_score ?? before.min_credit_score)))
    );
    const nextOrigFee = Math.max(
      0.002,
      Math.min(0.05, Number(body.origination_fee_rate ?? before.origination_fee_rate))
    );
    const nextDepositSpread = Math.max(
      -0.02,
      Math.min(0.03, Number(body.deposit_apy_spread ?? before.deposit_apy_spread))
    );
    const nextSlaMult = Math.max(
      0.7,
      Math.min(1.4, Number(body.sla_target_multiplier ?? before.sla_target_multiplier))
    );
    const nextFuelSurcharge = Math.max(
      0.15,
      Math.min(1.5, Number(body.fuel_surcharge_per_km ?? before.fuel_surcharge_per_km))
    );
    const nextMaxStops = Math.max(
      12,
      Math.min(40, Math.round(Number(body.max_stops_per_driver ?? before.max_stops_per_driver)))
    );
    const nextRentRateMult = Math.max(
      0.6,
      Math.min(1.6, Number(body.rent_rate_multiplier ?? before.rent_rate_multiplier))
    );
    const nextSalePriceMult = Math.max(
      0.7,
      Math.min(1.5, Number(body.sale_price_multiplier ?? before.sale_price_multiplier))
    );
    const nextLeaseIncentive = Math.max(
      0,
      Math.min(30, Number(body.lease_incentive_pct ?? before.lease_incentive_pct))
    );
    const nextMaintBudget = Math.max(
      0,
      Math.min(5000, Number(body.daily_maintenance_budget ?? before.daily_maintenance_budget))
    );
    const nextFacilityBudget = Math.max(
      0,
      Math.min(5000, Number(body.daily_facility_budget ?? before.daily_facility_budget))
    );
    const nextSecurityBudget = Math.max(
      0,
      Math.min(5000, Number(body.daily_security_budget ?? before.daily_security_budget))
    );
    const allowedOccStrat = new Set(["maximize_occupancy", "balanced", "yield_focus"]);
    const nextOccStrategy = allowedOccStrat.has(String(body.occupancy_strategy ?? ""))
      ? String(body.occupancy_strategy)
      : before.occupancy_strategy;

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
        open_hour = ${nextOpenHour},
        close_hour = ${nextCloseHour},
        min_credit_score = ${nextMinCredit},
        origination_fee_rate = ${nextOrigFee},
        deposit_apy_spread = ${nextDepositSpread},
        sla_target_multiplier = ${nextSlaMult},
        fuel_surcharge_per_km = ${nextFuelSurcharge},
        max_stops_per_driver = ${nextMaxStops},
        rent_rate_multiplier = ${nextRentRateMult},
        sale_price_multiplier = ${nextSalePriceMult},
        lease_incentive_pct = ${nextLeaseIncentive},
        daily_maintenance_budget = ${nextMaintBudget},
        daily_facility_budget = ${nextFacilityBudget},
        daily_security_budget = ${nextSecurityBudget},
        occupancy_strategy = ${nextOccStrategy},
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
      open_hour: before.open_hour,
      close_hour: before.close_hour,
      min_credit_score: before.min_credit_score,
      origination_fee_rate: before.origination_fee_rate,
      deposit_apy_spread: before.deposit_apy_spread,
      sla_target_multiplier: before.sla_target_multiplier,
      fuel_surcharge_per_km: before.fuel_surcharge_per_km,
      max_stops_per_driver: before.max_stops_per_driver,
      rent_rate_multiplier: before.rent_rate_multiplier,
      sale_price_multiplier: before.sale_price_multiplier,
      lease_incentive_pct: before.lease_incentive_pct,
      daily_maintenance_budget: before.daily_maintenance_budget,
      daily_facility_budget: before.daily_facility_budget,
      daily_security_budget: before.daily_security_budget,
      occupancy_strategy: before.occupancy_strategy,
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
      open_hour: nextOpenHour,
      close_hour: nextCloseHour,
      min_credit_score: nextMinCredit,
      origination_fee_rate: nextOrigFee,
      deposit_apy_spread: nextDepositSpread,
      sla_target_multiplier: nextSlaMult,
      fuel_surcharge_per_km: nextFuelSurcharge,
      max_stops_per_driver: nextMaxStops,
      rent_rate_multiplier: nextRentRateMult,
      sale_price_multiplier: nextSalePriceMult,
      lease_incentive_pct: nextLeaseIncentive,
      daily_maintenance_budget: nextMaintBudget,
      daily_facility_budget: nextFacilityBudget,
      daily_security_budget: nextSecurityBudget,
      occupancy_strategy: nextOccStrategy,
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
