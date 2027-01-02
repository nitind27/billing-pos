import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
  deleteAnalyticsEvents,
  loadAnalyticsOverview,
  parseAnalyticsRange,
} from "@/lib/analytics-server";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const url = new URL(request.url);
    const range = parseAnalyticsRange(url.searchParams.get("range"));
    const overview = await loadAnalyticsOverview(range);
    return NextResponse.json(overview);
  } catch (err) {
    console.error("Admin analytics error:", err);
    return NextResponse.json(
      { error: "Failed to load page analysis." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const url = new URL(request.url);
    const body = (await request.json().catch(() => ({}))) as {
      id?: string;
      scope?: string;
      range?: string;
    };
    const id =
      typeof body.id === "string"
        ? body.id
        : url.searchParams.get("id");
    const rawScope =
      typeof body.scope === "string"
        ? body.scope
        : url.searchParams.get("scope");
    const scope: "all" | "range" = rawScope === "range" ? "range" : "all";
    const range = parseAnalyticsRange(
      typeof body.range === "string"
        ? body.range
        : url.searchParams.get("range")
    );
    const result = await deleteAnalyticsEvents({ id, scope, range });
    return NextResponse.json({ ok: true, deletedCount: result.deletedCount });
  } catch (err) {
    console.error("Delete admin analytics error:", err);
    return NextResponse.json(
      { error: "Failed to delete page analysis data." },
      { status: 500 }
    );
  }
}
