import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadAdminDiagnostics } from "@/lib/adminDiagnostics";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    if (user.role !== "admin" && user.role !== "analyst") {
      return NextResponse.json(
        { error: "Access restricted to Admin and Analyst roles." },
        { status: 403 }
      );
    }

    const payload = await loadAdminDiagnostics(user.role);
    return NextResponse.json(payload);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load diagnostics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
