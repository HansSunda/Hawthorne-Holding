import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const health = await checkDatabaseHealth();
    return NextResponse.json({
      ok: true,
      service: "postgres",
      ...health,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Database connection failed";
    return NextResponse.json(
      {
        ok: false,
        service: "postgres",
        error: message,
      },
      { status: 500 }
    );
  }
}
