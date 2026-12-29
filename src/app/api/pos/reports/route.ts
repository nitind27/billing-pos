import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { buildStoreReportsPayload } from "@/lib/reports-service";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const preset = searchParams.get("preset");
  const daysParam = searchParams.get("days");
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const payload = await buildStoreReportsPayload(storeId, {
    preset,
    days: daysParam ? Number(daysParam) : null,
    from,
    to,
  });

  return NextResponse.json(payload, {
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}
