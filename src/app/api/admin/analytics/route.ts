import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import {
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
