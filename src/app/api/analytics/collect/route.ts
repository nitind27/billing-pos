import { NextResponse } from "next/server";
import { collectAnalyticsEvent } from "@/lib/analytics-server";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const result = await collectAnalyticsEvent(request, {
      eventType: typeof body.eventType === "string" ? body.eventType : undefined,
      path: typeof body.path === "string" ? body.path : undefined,
      pageTitle: typeof body.pageTitle === "string" ? body.pageTitle : undefined,
      searchQuery:
        typeof body.searchQuery === "string" ? body.searchQuery : undefined,
      searchSource:
        typeof body.searchSource === "string" ? body.searchSource : undefined,
      visitorId: typeof body.visitorId === "string" ? body.visitorId : undefined,
      referrer: typeof body.referrer === "string" ? body.referrer : undefined,
      timezone: typeof body.timezone === "string" ? body.timezone : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Analytics collect error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
