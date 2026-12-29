import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { findApplicableRelease } from "@/lib/desktop-releases-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeReminder, serializeStore } from "@/lib/serializers";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const currentVersion = sp.get("currentVersion")?.trim() || "1.0.0";
  const storeIdParam = sp.get("storeId")?.trim() || "";
  const licenseKey = sp.get("licenseKey")?.trim() || "";

  const update = await findApplicableRelease({
    currentVersion,
    storeId: storeIdParam || null,
    licenseKey: licenseKey || null,
  });

  // Also check live store permissions & admin notices when authenticated
  const session = await getSession();
  const resolvedStoreId =
    storeIdParam || session?.storeId || "";

  let liveStore: ReturnType<typeof serializeStore> | null = null;
  let notices: ReturnType<typeof serializeReminder>[] = [];

  if (
    session &&
    resolvedStoreId &&
    (session.role === "SUPER_ADMIN" || session.storeId === resolvedStoreId)
  ) {
    await ensureOfflineSyncTable();
    const [store, reminders] = await Promise.all([
      prisma.store.findUnique({
        where: { id: resolvedStoreId },
        include: { plan: true },
      }),
      prisma.storeReminder.findMany({
        where: {
          OR: [{ storeId: resolvedStoreId }, { storeId: null }],
          status: "PENDING",
        },
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
    ]);

    if (store) {
      liveStore = serializeStore(store);
      notices = reminders.map((r) => serializeReminder(r, store.name));
    }
  }

  return NextResponse.json({
    ok: true,
    serverTime: new Date().toISOString(),
    currentVersion,
    hasUpdate: Boolean(update),
    update,
    liveStore,
    notices,
  });
}
