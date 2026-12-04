import { neon } from "@neondatabase/serverless";

export interface DatabaseHealth {
  database_name: string;
  db_user: string;
  pg_version: string;
  server_time: string;
  branch: string;
}

/**
 * Returns a Neon serverless SQL query client configured with the pooled DATABASE_URL
 * pulled into `.env.local` by `neon deploy`.
 */
export function getSql() {
  const connectionString =
    process.env.DATABASE_URL ?? process.env.POSTGRES_URL;

  if (!connectionString) {
    throw new Error(
      "Missing DATABASE_URL environment variable. Run `neon deploy` to pull Neon Postgres credentials."
    );
  }

  return neon(connectionString);
}

/**
 * Executes a lightweight read-only check against Lakebase Postgres on Neon
 * to verify live connectivity, branch identity, and server timestamp.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealth> {
  const sql = getSql();
  const rows = await sql`
    SELECT
      current_database() AS database_name,
      current_user AS db_user,
      version() AS pg_version,
      now()::text AS server_time
  `;

  const row = rows[0] as
    | {
        database_name: string;
        db_user: string;
        pg_version: string;
        server_time: string;
      }
    | undefined;

  if (!row) {
    throw new Error("Empty health query response from Neon Postgres.");
  }

  return {
    database_name: row.database_name,
    db_user: row.db_user,
    pg_version: row.pg_version,
    server_time: row.server_time,
    branch: process.env.NEON_BRANCH ?? "production",
  };
}
