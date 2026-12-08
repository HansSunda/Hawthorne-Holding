import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getSql } from "@/lib/db";
import { logSystemEvent } from "@/lib/systemLog";

export const dynamic = "force-dynamic";

type ValidatorFn = (raw: unknown) => { ok: true; value: string } | { ok: false; error: string };

const WHITELISTED_CONFIG: Record<string, ValidatorFn> = {
  default_locale: (raw) => {
    const v = String(raw ?? "").trim().toLowerCase();
    if (v !== "en" && v !== "id") {
      return { ok: false, error: "default_locale must be 'en' or 'id'." };
    }
    return { ok: true, value: v };
  },
  default_advance_chunk_days: (raw) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1 || n > 30) {
      return { ok: false, error: "default_advance_chunk_days must be between 1 and 30." };
    }
    return { ok: true, value: String(Math.round(n)) };
  },
  auto_tick_interval_minutes: (raw) => {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0.5 || n > 60) {
      return { ok: false, error: "auto_tick_interval_minutes must be between 0.5 and 60." };
    }
    return { ok: true, value: String(Math.round(n * 10) / 10) };
  },
  activity_log_verbosity: (raw) => {
    const v = String(raw ?? "").trim().toLowerCase();
    if (v !== "errors" && v !== "standard" && v !== "verbose") {
      return {
        ok: false,
        error: "activity_log_verbosity must be 'errors', 'standard', or 'verbose'.",
      };
    }
    return { ok: true, value: v };
  },
  sql_lab_enabled: (raw) => {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s !== "true" && s !== "false") {
      return { ok: false, error: "sql_lab_enabled must be 'true' or 'false'." };
    }
    return { ok: true, value: s };
  },
  csv_exports_enabled: (raw) => {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s !== "true" && s !== "false") {
      return { ok: false, error: "csv_exports_enabled must be 'true' or 'false'." };
    }
    return { ok: true, value: s };
  },
  maintenance_banner_message: (raw) => {
    const s = String(raw ?? "").trim();
    if (s.length > 160) {
      return { ok: false, error: "maintenance_banner_message max length is 160 chars." };
    }
    return { ok: true, value: s };
  },
};

export async function GET() {
  const auth = await requireRole("admin");
  if (auth.errorResponse) return auth.errorResponse;

  const sql = getSql();
  const rows = await sql`
    SELECT
      config_key,
      config_value,
      value_type,
      category,
      description,
      updated_by_email,
      updated_at::text AS updated_at
    FROM system_configuration
    ORDER BY category ASC, config_key ASC
  `;
  return NextResponse.json({ configuration: rows });
}

export async function PATCH(req: NextRequest) {
  const started = Date.now();
  const auth = await requireRole("admin");
  if (auth.errorResponse || !auth.user) {
    return auth.errorResponse ?? NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const actor = auth.user;

  try {
    const body = (await req.json()) as {
      updates?: Record<string, string | number | boolean>;
    };
    const updates = body.updates ?? {};
    const entries = Object.entries(updates);

    if (entries.length === 0) {
      return NextResponse.json(
        { error: "No configuration updates provided." },
        { status: 400 }
      );
    }

    const validated: Array<{ key: string; value: string }> = [];
    for (const [key, raw] of entries) {
      const validator = WHITELISTED_CONFIG[key];
      if (!validator) {
        return NextResponse.json(
          { error: `Unsupported configuration key: ${key}` },
          { status: 400 }
        );
      }
      const res = validator(raw);
      if (!res.ok) {
        return NextResponse.json({ error: res.error }, { status: 400 });
      }
      validated.push({ key, value: res.value });
    }

    const sql = getSql();
    for (const item of validated) {
      await sql`
        UPDATE system_configuration
        SET
          config_value = ${item.value},
          updated_by_email = ${actor.email},
          updated_at = now()
        WHERE config_key = ${item.key}
      `;
    }

    const updatedRows = await sql`
      SELECT
        config_key,
        config_value,
        value_type,
        category,
        description,
        updated_by_email,
        updated_at::text AS updated_at
      FROM system_configuration
      ORDER BY category ASC, config_key ASC
    `;

    void logSystemEvent({
      category: "configuration",
      action: "update_system_configuration",
      actorEmail: actor.email,
      actorRole: actor.role,
      statusCode: 200,
      durationMs: Date.now() - started,
      severity: "info",
      details: { updatedKeys: validated.map((v) => v.key) },
    });

    return NextResponse.json({
      ok: true,
      configuration: updatedRows,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update configuration";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
