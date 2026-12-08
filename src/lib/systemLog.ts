import { getSql } from "@/lib/db";

export interface SystemEventInput {
  category: "auth" | "simulation" | "decision" | "sql_lab" | "configuration" | "system";
  action: string;
  actorEmail?: string | null;
  actorRole?: string | null;
  statusCode?: number;
  durationMs?: number;
  severity?: "info" | "warn" | "error";
  details?: Record<string, unknown>;
}

/**
 * Non-blocking runtime event logger backed by system_activity_log.
 * Never logs passwords, session tokens, or secret configuration values.
 */
export async function logSystemEvent(input: SystemEventInput): Promise<void> {
  try {
    const sql = getSql();
    const detailsJson = JSON.stringify(input.details ?? {});
    await sql`
      INSERT INTO system_activity_log (
        category, action, actor_email, actor_role, status_code, duration_ms, severity, details
      )
      VALUES (
        ${input.category},
        ${input.action},
        ${input.actorEmail ?? null},
        ${input.actorRole ?? null},
        ${input.statusCode ?? 200},
        ${Math.max(0, Math.round(input.durationMs ?? 0))},
        ${input.severity ?? "info"},
        ${detailsJson}::jsonb
      )
    `;
  } catch {
    // Observability logging must never break production requests
  }
}
