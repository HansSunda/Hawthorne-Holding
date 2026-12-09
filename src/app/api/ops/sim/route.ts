import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { advanceHoldingSimulation } from "@/lib/sim/runner";
import { resetHoldingDataset } from "@/lib/sim/resetHolding";
import { logSystemEvent } from "@/lib/systemLog";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const preferredRegion = "sin1";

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
      sql`SELECT current_sim_day, sim_date::text AS sim_date, is_running, speed_multiplier::float8 AS speed_multiplier, tick_interval_minutes::float8 AS tick_interval_minutes, last_real_tick_at::text AS last_real_tick_at FROM sim_global_clock WHERE id = 1 LIMIT 1`,
      sql`
        SELECT
          id, slug, brand_name, sector, sub_sector, tagline, status,
          current_sim_day, opening_cash::float8 AS opening_cash,
          cash_balance::float8 AS cash_balance, credit_limit::float8 AS credit_limit,
          is_auto_running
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
  const started = Date.now();
  const auth = await requireRole("manager");
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = (await req.json()) as {
      action?:
        | "advance"
        | "update_params"
        | "set_company_auto"
        | "set_all_auto"
        | "set_speed"
        | "reset_simulation";
      days?: number;
      seed?: number;
      targetSlugs?: string[];
      respectAutoToggles?: boolean;
      businessId?: number;
      slug?: string;
      enabled?: boolean;
      speed_multiplier?: number;
      price_multiplier?: number;
      promo_discount_pct?: number;
      staff_per_shift?: number;
      daily_marketing_budget?: number;
      decisionTitle?: string;
    };

    if (body.action === "reset_simulation") {
      if (auth.user.role !== "admin") {
        return NextResponse.json(
          { error: "Admin role required to reset the dataset." },
          { status: 403 }
        );
      }
      const seedVal =
        typeof body.seed === "number" && Number.isFinite(body.seed) && body.seed > 0
          ? Math.floor(body.seed)
          : 20260101;
      const result = await resetHoldingDataset({ seed: seedVal });
      void logSystemEvent({
        category: "simulation",
        action: "reset_simulation",
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        statusCode: 200,
        durationMs: Date.now() - started,
        severity: "warn",
        details: { seed: seedVal },
      });
      return NextResponse.json(result);
    }

    if (body.action === "advance") {
      const parsedDays = Number(body.days ?? 1);
      const days = Math.max(
        1,
        Math.min(14, Number.isFinite(parsedDays) ? Math.floor(parsedDays) : 1)
      );
      let activeSlugs: string[] | undefined =
        Array.isArray(body.targetSlugs) && body.targetSlugs.length > 0
          ? body.targetSlugs.filter((s) => typeof s === "string" && s.length > 0)
          : undefined;

      if (!activeSlugs && body.respectAutoToggles) {
        const sql = getSql();
        const activeRows = await sql`
          SELECT slug FROM businesses WHERE is_auto_running = true ORDER BY id ASC
        `;
        const slugs = (activeRows as Array<{ slug: string }>).map((r) => r.slug);
        if (slugs.length > 0) {
          activeSlugs = slugs;
        }
      }

      const result = await advanceHoldingSimulation(days, { activeSlugs });
      void logSystemEvent({
        category: "simulation",
        action: "advance_days",
        actorEmail: auth.user.email,
        actorRole: auth.user.role,
        statusCode: 200,
        durationMs: Date.now() - started,
        severity: "info",
        details: { days, targetCount: result.brandsSimulated },
      });
      return NextResponse.json({ ok: true, result });
    }

    if (body.action === "set_company_auto") {
      const sql = getSql();
      const enabled = Boolean(body.enabled);
      if (body.businessId) {
        await sql`
          UPDATE businesses SET is_auto_running = ${enabled} WHERE id = ${Number(body.businessId)}
        `;
      } else if (body.slug) {
        await sql`
          UPDATE businesses SET is_auto_running = ${enabled} WHERE slug = ${String(body.slug)}
        `;
      } else {
        return NextResponse.json(
          { error: "Missing businessId or slug." },
          { status: 400 }
        );
      }

      const activeRows = await sql`
        SELECT slug FROM businesses WHERE is_auto_running = true ORDER BY id ASC
      `;
      const runningSlugs = (activeRows as Array<{ slug: string }>).map((r) => r.slug);
      const anyRunning = runningSlugs.length > 0;

      const clockRows = await sql`
        UPDATE sim_global_clock
        SET
          is_running = ${anyRunning},
          last_real_tick_at = CASE
            WHEN ${anyRunning} AND is_running = false THEN now()
            WHEN ${anyRunning} AND last_real_tick_at IS NULL THEN now()
            ELSE last_real_tick_at
          END,
          updated_at = now()
        WHERE id = 1
        RETURNING current_sim_day, sim_date::text AS sim_date, is_running,
          speed_multiplier::float8 AS speed_multiplier,
          tick_interval_minutes::float8 AS tick_interval_minutes,
          last_real_tick_at::text AS last_real_tick_at
      `;

      return NextResponse.json({
        ok: true,
        clock: clockRows[0] ?? null,
        runningSlugs,
      });
    }

    if (body.action === "set_all_auto") {
      const sql = getSql();
      const enabled = Boolean(body.enabled);
      await sql`UPDATE businesses SET is_auto_running = ${enabled}`;
      const clockRows = await sql`
        UPDATE sim_global_clock
        SET
          is_running = ${enabled},
          last_real_tick_at = CASE WHEN ${enabled} THEN now() ELSE last_real_tick_at END,
          updated_at = now()
        WHERE id = 1
        RETURNING current_sim_day, sim_date::text AS sim_date, is_running,
          speed_multiplier::float8 AS speed_multiplier,
          tick_interval_minutes::float8 AS tick_interval_minutes,
          last_real_tick_at::text AS last_real_tick_at
      `;
      const activeRows = enabled
        ? await sql`SELECT slug FROM businesses ORDER BY id ASC`
        : [];
      const runningSlugs = (activeRows as Array<{ slug: string }>).map((r) => r.slug);

      return NextResponse.json({
        ok: true,
        clock: clockRows[0] ?? null,
        runningSlugs,
      });
    }

    if (body.action === "set_speed") {
      const sql = getSql();
      const raw = Number(body.speed_multiplier ?? 1);
      const speed = raw === 4 || raw === 12 ? raw : 1;
      const clockRows = await sql`
        UPDATE sim_global_clock
        SET speed_multiplier = ${speed}, updated_at = now()
        WHERE id = 1
        RETURNING current_sim_day, sim_date::text AS sim_date, is_running,
          speed_multiplier::float8 AS speed_multiplier,
          tick_interval_minutes::float8 AS tick_interval_minutes,
          last_real_tick_at::text AS last_real_tick_at
      `;
      return NextResponse.json({ ok: true, clock: clockRows[0] ?? null });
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
    const pgCode = (error as { code?: string })?.code;
    if (pgCode === "55P03") {
      return NextResponse.json(
        { error: "Simulation clock is busy with an active tick. Please retry in a few seconds." },
        { status: 409 }
      );
    }
    const message =
      error instanceof Error ? error.message : "Operation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
