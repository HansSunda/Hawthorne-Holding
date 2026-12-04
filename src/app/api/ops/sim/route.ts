import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { advanceHoldingSimulation } from "@/lib/sim/runner";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getSql();
    const [
      clockRows,
      bizRows,
      paramRows,
      pnlRows,
      reconRows,
      shareRows,
      fleetRows,
      bankRatioRows,
    ] = await Promise.all([
      sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running FROM sim_global_clock WHERE id = 1 LIMIT 1`,
      sql`
        SELECT
          id, slug, brand_name, sector, sub_sector, tagline, status,
          current_sim_day, opening_cash::float8 AS opening_cash,
          cash_balance::float8 AS cash_balance, credit_limit::float8 AS credit_limit
        FROM businesses
        ORDER BY id ASC
      `,
      sql`
        SELECT
          business_id,
          price_multiplier::float8 AS price_multiplier,
          promo_discount_pct::float8 AS promo_discount_pct,
          staff_per_shift,
          hourly_wage::float8 AS hourly_wage,
          daily_marketing_budget::float8 AS daily_marketing_budget,
          daily_rent_overhead::float8 AS daily_rent_overhead,
          delivery_fee_charged::float8 AS delivery_fee_charged,
          mdr_rate::float8 AS mdr_rate
        FROM business_operating_params
        ORDER BY business_id ASC
      `,
      sql`
        SELECT
          p.business_id,
          b.slug,
          b.brand_name,
          b.sector,
          p.sim_day,
          p.sim_date::text AS sim_date,
          p.orders_count,
          p.gross_revenue::float8 AS gross_revenue,
          p.discounts::float8 AS discounts,
          p.net_revenue::float8 AS net_revenue,
          p.cogs::float8 AS cogs,
          p.waste_and_returns_cost::float8 AS waste_and_returns_cost,
          p.labor_cost::float8 AS labor_cost,
          p.rent_and_overhead::float8 AS rent_and_overhead,
          p.marketing_cost::float8 AS marketing_cost,
          p.shipping_expense::float8 AS shipping_expense,
          p.bank_fees_and_interest::float8 AS bank_fees_and_interest,
          p.net_profit::float8 AS net_profit,
          p.ending_cash::float8 AS ending_cash,
          p.accounting_drift::float8 AS accounting_drift
        FROM daily_business_pnl p
        JOIN businesses b ON b.id = p.business_id
        ORDER BY p.sim_day DESC, p.business_id ASC
        LIMIT 60
      `,
      sql`
        SELECT
          sim_day, slug, brand_name,
          net_profit::float8 AS net_profit,
          ending_cash::float8 AS ending_cash,
          accounting_drift::float8 AS accounting_drift,
          ledger_debit_total::float8 AS ledger_debit_total,
          ledger_credit_total::float8 AS ledger_credit_total,
          ledger_imbalance::float8 AS ledger_imbalance,
          audit_status
        FROM v_holding_accounting_reconciliation
        ORDER BY sim_day DESC, slug ASC
        LIMIT 60
      `,
      sql`
        SELECT
          sim_day, sector, slug, brand_name, orders_count,
          net_revenue::float8 AS net_revenue,
          sector_revenue_share_pct::float8 AS sector_revenue_share_pct
        FROM v_market_share_daily
        WHERE sim_day = (SELECT COALESCE(MAX(sim_day), 0) FROM daily_business_pnl)
        ORDER BY sector, net_revenue DESC
      `,
      sql`
        SELECT
          sim_day,
          active_drivers,
          max_deliveries_per_day,
          total_dispatched,
          on_time_rate_pct::float8 AS on_time_rate_pct
        FROM fleet_daily_capacity
        ORDER BY sim_day DESC
        LIMIT 1
      `,
      sql`
        SELECT
          sim_day,
          total_deposits::float8 AS total_deposits,
          total_loans::float8 AS total_loans,
          npl_balance::float8 AS npl_balance,
          nim_pct::float8 AS nim_pct,
          ldr_pct::float8 AS ldr_pct,
          npl_ratio_pct::float8 AS npl_ratio_pct,
          fee_income_share_pct::float8 AS fee_income_share_pct
        FROM bank_daily_ratios
        ORDER BY sim_day DESC
        LIMIT 1
      `,
    ]);

    return NextResponse.json({
      clock: clockRows[0] ?? null,
      businesses: bizRows,
      params: paramRows,
      latestPnl: pnlRows,
      reconciliation: reconRows,
      marketShare: shareRows,
      latestFleet: fleetRows[0] ?? null,
      latestBankRatios: bankRatioRows[0] ?? null,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load ops data";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireRole("manager");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      action?: "advance" | "update_params";
      days?: number;
      businessId?: number;
      price_multiplier?: number;
      promo_discount_pct?: number;
      staff_per_shift?: number;
      daily_marketing_budget?: number;
      decisionTitle?: string;
    };

    if (body.action === "advance") {
      const days = Math.max(1, Math.min(14, Number(body.days ?? 1)));
      const result = await advanceHoldingSimulation(days);
      return NextResponse.json({ ok: true, result });
    }

    if (body.action === "update_params") {
      const businessId = Number(body.businessId);
      if (!businessId) {
        return NextResponse.json(
          { error: "Missing businessId." },
          { status: 400 }
        );
      }

      const sql = getSql();
      const beforeRows = await sql`
        SELECT
          b.current_sim_day,
          p.price_multiplier::float8 AS price_multiplier,
          p.promo_discount_pct::float8 AS promo_discount_pct,
          p.staff_per_shift,
          p.daily_marketing_budget::float8 AS daily_marketing_budget
        FROM businesses b
        JOIN business_operating_params p ON p.business_id = b.id
        WHERE b.id = ${businessId}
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
          { error: "Business operating params not found." },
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

      const afterPayload = {
        price_multiplier: nextPrice,
        promo_discount_pct: nextPromo,
        staff_per_shift: nextStaff,
        daily_marketing_budget: nextMkt,
      };
      const beforePayload = {
        price_multiplier: before.price_multiplier,
        promo_discount_pct: before.promo_discount_pct,
        staff_per_shift: before.staff_per_shift,
        daily_marketing_budget: before.daily_marketing_budget,
      };

      const title =
        (body.decisionTitle ?? "").trim() ||
        `Update levers (price ×${nextPrice.toFixed(2)}, promo ${nextPromo}%, staff ${nextStaff})`;

      await sql`
        INSERT INTO management_decisions (
          business_id, sim_day, decision_type, title, description,
          parameter_before, parameter_after, actor_user_id, actor_email
        )
        VALUES (
          ${businessId},
          ${before.current_sim_day},
          'operating_lever_adjustment',
          ${title},
          'Adjusted from Operations Control',
          ${JSON.stringify(beforePayload)}::jsonb,
          ${JSON.stringify(afterPayload)}::jsonb,
          ${auth.user.id}::uuid,
          ${auth.user.email}
        )
      `;

      return NextResponse.json({ ok: true, params: afterPayload });
    }

    return NextResponse.json(
      { error: "Unsupported action." },
      { status: 400 }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Operation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
