import { NextResponse } from "next/server";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const alerts = await computeStoreAlerts(storeId);
  return NextResponse.json(alerts);
}
