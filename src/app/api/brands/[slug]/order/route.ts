import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const auth = await requireRole("customer");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { slug } = await context.params;
    const body = (await req.json()) as {
      productId?: number;
      variantId?: number | null;
      quantity?: number;
      channel?: "in_store" | "dine_in" | "pickup" | "delivery";
      paymentMethod?: "cash" | "card" | "digital_wallet";
    };

    const productId = Number(body.productId);
    const variantId = body.variantId ? Number(body.variantId) : null;
    const quantity = Math.max(1, Math.min(10, Math.round(Number(body.quantity ?? 1))));
    const channel = body.channel ?? "in_store";
    const paymentMethod = body.paymentMethod ?? "card";

    if (!productId) {
      return NextResponse.json(
        { error: "Please select a product." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const bizRows = await sql`
      SELECT
        b.id, b.slug, b.sector,
        p.price_multiplier::float8 AS price_multiplier,
        p.promo_discount_pct::float8 AS promo_discount_pct,
        p.delivery_fee_charged::float8 AS delivery_fee_charged,
        p.mdr_rate::float8 AS mdr_rate
      FROM businesses b
      JOIN business_operating_params p ON p.business_id = b.id
      WHERE b.slug = ${slug}
      LIMIT 1
    `;

    const biz = bizRows[0] as
      | {
          id: number;
          slug: string;
          sector: string;
          price_multiplier: number;
          promo_discount_pct: number;
          delivery_fee_charged: number;
          mdr_rate: number;
        }
      | undefined;

    if (!biz || !["coffee", "restaurant", "clothing"].includes(biz.sector)) {
      return NextResponse.json(
        { error: "Interactive storefront orders apply to coffee, restaurant, or clothing subsidiaries." },
        { status: 400 }
      );
    }

    const prodRows = await sql`
      SELECT id::text AS id, base_price::float8 AS base_price, unit_cost::float8 AS unit_cost
      FROM products
      WHERE id = ${productId} AND business_id = ${biz.id} AND is_active = true
      LIMIT 1
    `;
    const prod = prodRows[0] as
      | { id: string; base_price: number; unit_cost: number }
      | undefined;

    if (!prod) {
      return NextResponse.json(
        { error: "Selected product does not belong to this subsidiary." },
        { status: 404 }
      );
    }

    if (biz.sector === "clothing") {
      if (!variantId) {
        return NextResponse.json(
          { error: "Please select an apparel size variant." },
          { status: 400 }
        );
      }
      const stockRes = await sql`
        UPDATE variant_inventory
        SET qty_on_hand = qty_on_hand - ${quantity}
        WHERE variant_id = ${variantId}
          AND business_id = ${biz.id}
          AND qty_on_hand >= ${quantity}
        RETURNING qty_on_hand
      `;
      if (stockRes.length === 0) {
        return NextResponse.json(
          { error: "Insufficient stock for the selected size." },
          { status: 409 }
        );
      }
    }

    const clockRows = await sql`
      SELECT current_sim_day FROM sim_global_clock WHERE id = 1 LIMIT 1
    `;
    const simDay = (clockRows[0] as { current_sim_day: number } | undefined)
      ?.current_sim_day ?? 0;

    const unitPrice = round4(prod.base_price * biz.price_multiplier);
    const subtotal = round4(unitPrice * quantity);
    const discount = round4(subtotal * (biz.promo_discount_pct / 100));
    const shippingFee =
      channel === "delivery" ? round4(biz.delivery_fee_charged) : 0;
    const totalPaid = round4(subtotal - discount + shippingFee);
    const mdrFee = paymentMethod !== "cash" ? round4(totalPaid * biz.mdr_rate) : 0;
    const cogsTotal = round4(prod.unit_cost * quantity);

    const insertedOrder = await sql`
      INSERT INTO orders (
        business_id, customer_id, sim_day, order_hour, channel, payment_method,
        subtotal, discount, tax, shipping_fee, mdr_fee, total_paid, cogs_total,
        is_intercompany, counterparty_business_id, satisfaction_score, created_by_user_id
      )
      VALUES (
        ${biz.id}, NULL, ${simDay}, 12, ${channel}, ${paymentMethod},
        ${subtotal}, ${discount}, 0, ${shippingFee}, ${mdrFee}, ${totalPaid}, ${cogsTotal},
        false, NULL, 4.80, ${auth.user.id}::uuid
      )
      RETURNING id::text AS id
    `;

    const orderId = Number((insertedOrder[0] as { id: string }).id);

    await sql`
      INSERT INTO order_items (
        order_id, product_id, variant_id, quantity, unit_price, unit_cost, line_total
      )
      VALUES (
        ${orderId}, ${productId}, ${variantId}, ${quantity}, ${unitPrice}, ${prod.unit_cost}, ${subtotal}
      )
    `;

    if (channel === "delivery") {
      const cairnRows = await sql`
        SELECT id FROM businesses WHERE slug = 'cairn-courier' LIMIT 1
      `;
      const cairnId = (cairnRows[0] as { id: number } | undefined)?.id;
      if (cairnId) {
        const slaTarget = biz.sector === "clothing" ? 120 : 35;
        const internalFee = biz.sector === "clothing" ? 6.5 : 3.5;
        await sql`
          INSERT INTO shipments (
            courier_business_id, source_business_id, source_order_id, sim_day,
            dispatch_hour, is_intercompany, distance_km, shipping_fee, driver_cost,
            fuel_cost, sla_target_min, actual_min, is_late, status
          )
          VALUES (
            ${cairnId}, ${biz.id}, ${orderId}, ${simDay},
            12, true, 3.8, ${internalFee}, 1.5, 0.85, ${slaTarget}, ${Math.round(slaTarget * 0.72)}, false, 'delivered'
          )
        `;
      }
    }

    return NextResponse.json(
      { ok: true, orderId, totalPaid, simDay },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to submit order";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
