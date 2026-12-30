import { getEffectiveStoreId, getSession, verifyAuthToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { type StoreStreamEvent, subscribeStoreEvents, wasRecentlyPublishedEntity } from "@/lib/store-bus";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const queryToken = url.searchParams.get("token")?.trim() || "";
  const queryStoreId = url.searchParams.get("storeId")?.trim() || "";

  let session = await getSession();
  if (!session && queryToken) {
    const verified = await verifyAuthToken(queryToken);
    if (verified && (verified.role as string) !== "CUSTOMER") {
      session = verified;
    }
  }

  let storeId = await getEffectiveStoreId(session);
  if (!storeId && session?.role === "SUPER_ADMIN" && queryStoreId) {
    storeId = queryStoreId;
  }

  if (!session || !storeId) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  const resolvedStoreId = storeId;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const sentIds = new Set<string>();

      const sendEvent = (eventName: string, data: unknown) => {
        if (closed) return;
        try {
          const payload = `event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`;
          controller.enqueue(encoder.encode(payload));
        } catch {
          closed = true;
        }
      };

      const viewerUserId = session.userId;
      const viewerRole = String(session.role || "").toUpperCase();
      const isChefViewer = viewerRole === "CHEF";

      const pushStoreEvent = (ev: StoreStreamEvent) => {
        if (sentIds.has(ev.id)) return;
        sentIds.add(ev.id);
        if (sentIds.size > 150) {
          const oldest = sentIds.values().next().value;
          if (typeof oldest === "string") sentIds.delete(oldest);
        }
        // Scrub prices for CHEF role and evaluate toast suppression per viewer
        const isSelf = Boolean(
          (ev.actorUserId && ev.actorUserId === viewerUserId) ||
            (ev.actorName &&
              session.name &&
              ev.actorName.trim().toLowerCase() === session.name.trim().toLowerCase())
        );
        const roleAllowed =
          !ev.targetRoles || ev.targetRoles.includes(viewerRole);
        const waiterNonReadyBlocked =
          viewerRole === "WAITER" && ev.type === "order" && ev.action !== "READY";
        const shouldSuppressToast = Boolean(
          ev.suppressToast || isSelf || !roleAllowed || waiterNonReadyBlocked
        );
        const out: StoreStreamEvent = isChefViewer
          ? {
              ...ev,
              title: ev.kitchenTitle || ev.title,
              summary: ev.kitchenSummary || undefined,
              suppressToast: shouldSuppressToast,
            }
          : {
              ...ev,
              suppressToast: shouldSuppressToast,
            };
        sendEvent("update", out);
      };

      // Seed baseline DB watermarks so multi-worker/external changes trigger < 1s
      let lastKotMs = 0;
      let lastKotCount = 0;
      let lastInvMs = 0;
      let lastInvCount = 0;
      let lastTblMs = 0;
      let lastTblCount = 0;
      try {
        const [kLatest, kCnt, iLatest, iCnt, tLatest, tCnt] = await Promise.all([
          prisma.kitchenOrder.findFirst({
            where: { storeId: resolvedStoreId },
            orderBy: { updatedAt: "desc" },
            select: { updatedAt: true },
          }),
          prisma.kitchenOrder.count({ where: { storeId: resolvedStoreId } }),
          prisma.invoice.findFirst({
            where: { storeId: resolvedStoreId },
            orderBy: { createdAt: "desc" },
            select: { createdAt: true },
          }),
          prisma.invoice.count({ where: { storeId: resolvedStoreId } }),
          prisma.diningTable.findFirst({
            where: { storeId: resolvedStoreId },
            orderBy: { updatedAt: "desc" },
            select: { updatedAt: true },
          }),
          prisma.diningTable.count({ where: { storeId: resolvedStoreId } }),
        ]);
        lastKotMs = kLatest?.updatedAt.getTime() ?? 0;
        lastKotCount = kCnt;
        lastInvMs = iLatest?.createdAt.getTime() ?? 0;
        lastInvCount = iCnt;
        lastTblMs = tLatest?.updatedAt.getTime() ?? 0;
        lastTblCount = tCnt;
      } catch {
        // Ignore transient init errors
      }

      sendEvent("ready", {
        storeId: resolvedStoreId,
        serverTs: Date.now(),
      });

      const unsubscribe = subscribeStoreEvents(resolvedStoreId, pushStoreEvent);

      // Cross-worker delta check every 1.1s so even multi-process PM2/Docker setups sync near-instantaneously
      const deltaTimer = setInterval(async () => {
        if (closed) return;
        try {
          const [kLatest, kCnt, iLatest, iCnt, tLatest, tCnt] = await Promise.all([
            prisma.kitchenOrder.findFirst({
              where: { storeId: resolvedStoreId },
              orderBy: { updatedAt: "desc" },
              select: {
                id: true,
                kotNo: true,
                channel: true,
                tableName: true,
                customerName: true,
                status: true,
                totalAmount: true,
                itemsJson: true,
                createdBy: true,
                updatedAt: true,
              },
            }),
            prisma.kitchenOrder.count({ where: { storeId: resolvedStoreId } }),
            prisma.invoice.findFirst({
              where: { storeId: resolvedStoreId },
              orderBy: { createdAt: "desc" },
              select: { id: true, invoiceNo: true, customerName: true, grandTotal: true, createdAt: true },
            }),
            prisma.invoice.count({ where: { storeId: resolvedStoreId } }),
            prisma.diningTable.findFirst({
              where: { storeId: resolvedStoreId },
              orderBy: { updatedAt: "desc" },
              select: { id: true, tableName: true, status: true, updatedAt: true },
            }),
            prisma.diningTable.count({ where: { storeId: resolvedStoreId } }),
          ]);

          const kMs = kLatest?.updatedAt.getTime() ?? 0;
          if (kMs > lastKotMs || kCnt !== lastKotCount) {
            const isNew = kCnt > lastKotCount;
            lastKotMs = kMs;
            lastKotCount = kCnt;
            if (kLatest && !wasRecentlyPublishedEntity(resolvedStoreId, kLatest.id)) {
              let actorId: string | undefined;
              let actorRole: string | undefined;
              if (kLatest.createdBy) {
                const actor = await prisma.user.findFirst({
                  where: { storeId: resolvedStoreId, name: kLatest.createdBy },
                  select: { id: true, role: true },
                });
                actorId = actor?.id;
                actorRole = actor?.role;
              }
              let parsedItems: Array<{ qty?: number; productName?: string }> = [];
              try {
                const arr = JSON.parse(kLatest.itemsJson);
                if (Array.isArray(arr)) parsedItems = arr;
              } catch {
                parsedItems = [];
              }
              const label = kLatest.tableName || kLatest.channel || "Order";
              const menuOnly = `${label} • ${parsedItems
                .slice(0, 6)
                .map((i) => `${Number(i.qty ?? 1)}× ${i.productName ?? "Item"}`)
                .join(", ")}`;
              const isReady = kLatest.status === "READY";
              const isDone = kLatest.status === "SERVED" || kLatest.status === "CANCELLED";
              const targetRoles = isDone
                ? []
                : isReady
                ? ["WAITER"]
                : actorRole === "WAITER"
                ? ["CASHIER", "CHEF", "STORE_OWNER", "MANAGER"]
                : ["CHEF"];
              pushStoreEvent({
                id: `db-kot-${kMs}-${kCnt}`,
                storeId: resolvedStoreId,
                type: "order",
                action: isNew ? "CREATED" : isReady ? "READY" : "UPDATED",
                title: isReady
                  ? `Order Ready: ${kLatest.kotNo}`
                  : isNew
                  ? `New Order: ${label} (${kLatest.kotNo})`
                  : `Order Updated: ${kLatest.kotNo}`,
                summary: `${kLatest.customerName} · ₹${Number(kLatest.totalAmount).toFixed(0)}`,
                kitchenTitle: isReady
                  ? `Order Ready: ${kLatest.kotNo}`
                  : `New Kitchen KOT (${kLatest.kotNo})`,
                kitchenSummary: menuOnly,
                actorUserId: isReady ? undefined : actorId,
                actorName: isReady ? undefined : (kLatest.createdBy ?? undefined),
                actorRole: isReady ? "CHEF" : actorRole,
                targetRoles,
                suppressToast: isDone,
                entityId: kLatest.id,
                ts: Date.now(),
              });
            }
          }

          const iMs = iLatest?.createdAt.getTime() ?? 0;
          if (iMs > lastInvMs || iCnt !== lastInvCount) {
            lastInvMs = iMs;
            lastInvCount = iCnt;
            if (!wasRecentlyPublishedEntity(resolvedStoreId, iLatest?.id)) {
              pushStoreEvent({
                id: `db-inv-${iMs}-${iCnt}`,
                storeId: resolvedStoreId,
                type: "bill",
                action: "CREATED",
                targetRoles: [],
                suppressToast: true,
                entityId: iLatest?.id,
                ts: Date.now(),
              });
            }
          }

          const tMs = tLatest?.updatedAt.getTime() ?? 0;
          if (tMs > lastTblMs || tCnt !== lastTblCount) {
            lastTblMs = tMs;
            lastTblCount = tCnt;
            if (!wasRecentlyPublishedEntity(resolvedStoreId, tLatest?.id)) {
              pushStoreEvent({
                id: `db-tbl-${tMs}-${tCnt}`,
                storeId: resolvedStoreId,
                type: "table",
                action: "UPDATED",
                targetRoles: [],
                suppressToast: true,
                entityId: tLatest?.id,
                ts: Date.now(),
              });
            }
          }
        } catch {
          // Ignore transient DB poll errors
        }
      }, 1100);

      const heartbeatTimer = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closed = true;
        }
      }, 15000);

      request.signal.addEventListener("abort", () => {
        closed = true;
        clearInterval(deltaTimer);
        clearInterval(heartbeatTimer);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Ignore already closed stream
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
