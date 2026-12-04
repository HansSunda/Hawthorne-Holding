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
        p.net_profit::float8 AS net_profit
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
          p.sim_day > Math.max(0, d.sim_day - 5) &&
          p.sim_day <= d.sim_day
      );
      const targetAfter = allPnl.filter(
        (p) =>
          p.business_id === d.business_id &&
          p.sim_day > d.sim_day &&
          p.sim_day <= d.sim_day + 5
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
            p.sim_day > Math.max(0, d.sim_day - 5) &&
            p.sim_day <= d.sim_day
        );
        const pAfter = allPnl.filter(
          (p) =>
            p.slug === peerSlug &&
            p.sim_day > d.sim_day &&
            p.sim_day <= d.sim_day + 5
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
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      businessId?: number;
      decisionType?: string;
      title?: string;
      description?: string;
      price_multiplier?: number;
      promo_discount_pct?: number;
      staff_per_shift?: number;
      daily_marketing_budget?: number;
    };

    const businessId = Number(body.businessId);
    const title = (body.title ?? "").trim();
    const description = (body.description ?? "").trim();
    const decisionType = (body.decisionType ?? "operating_lever_adjustment").trim();

    if (!businessId || !title) {
      return NextResponse.json(
        { error: "businessId and title are required." },
        { status: 400 }
      );
    }

    const sql = getSql();
    const beforeRows = await sql`
      SELECT
        c.current_sim_day,
        p.price_multiplier::float8 AS price_multiplier,
        p.promo_discount_pct::float8 AS promo_discount_pct,
        p.staff_per_shift,
        p.daily_marketing_budget::float8 AS daily_marketing_budget
      FROM sim_global_clock c
      JOIN business_operating_params p ON p.business_id = ${businessId}
      WHERE c.id = 1
      LIMIT 1
    `;

    const before = beforeRows[0] as
      | {
          current_sim_day: number;
          price_multiplier: number;
          promo_discount_pct: number;
          staff_per_shift: number;
          daily_marketing_budget: number;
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
      Math.min(25, Math.round(Number(body.staff_per_shift ?? before.staff_per_shift)))
    );
    const nextMkt = Math.max(
      0,
      Math.min(500, Number(body.daily_marketing_budget ?? before.daily_marketing_budget))
    );

    await sql`
      UPDATE business_operating_params
      SET
        price_multiplier = ${nextPrice},
        promo_discount_pct = ${nextPromo},
        staff_per_shift = ${nextStaff},
        daily_marketing_budget = ${nextMkt},
        updated_at = now()
      WHERE business_id = ${businessId}
    `;

    const paramBefore = {
      price_multiplier: before.price_multiplier,
      promo_discount_pct: before.promo_discount_pct,
      staff_per_shift: before.staff_per_shift,
      daily_marketing_budget: before.daily_marketing_budget,
    };
    const paramAfter = {
      price_multiplier: nextPrice,
      promo_discount_pct: nextPromo,
      staff_per_shift: nextStaff,
      daily_marketing_budget: nextMkt,
    };

    const inserted = await sql`
      INSERT INTO management_decisions (
        business_id, sim_day, decision_type, title, description,
        parameter_before, parameter_after, actor_user_id, actor_email
      )
      VALUES (
        ${businessId},
        ${before.current_sim_day},
        ${decisionType},
        ${title},
        ${description},
        ${JSON.stringify(paramBefore)}::jsonb,
        ${JSON.stringify(paramAfter)}::jsonb,
        ${auth.user.id}::uuid,
        ${auth.user.email}
      )
      RETURNING id::int AS id
    `;

    return NextResponse.json(
      { ok: true, decisionId: (inserted[0] as { id: number }).id },
      { status: 201 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to log decision";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
