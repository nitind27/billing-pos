import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import {
  getPlatformAccessBlockReason,
  normalizeClientPlatform,
} from "@/lib/categories";
import { serializeStore } from "@/lib/serializers";
import { serializeStation } from "@/lib/scanner-bus";

export async function GET(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const activeStoreId = await getEffectiveStoreId(session);
  let activeStore = null;
  let scannerStation = null;

  if (activeStoreId) {
    const [store, linkedStation] = await Promise.all([
      prisma.store.findUnique({
        where: { id: activeStoreId },
        include: { plan: true },
      }),
      prisma.scannerStation
        .findFirst({
          where: { storeId: activeStoreId, userId: session.userId },
          orderBy: { createdAt: "desc" },
        })
        .then(
          (row) =>
            row ??
            prisma.scannerStation.findFirst({
              where: { storeId: activeStoreId },
              orderBy: { createdAt: "asc" },
            })
        ),
    ]);
    if (store) {
      const hydratedFeatures = await hydrateStoreCategoryFeatures(
        store,
        session.userId
      );
      if (session.role !== "SUPER_ADMIN") {
        const clientPlatform = normalizeClientPlatform(
          request.headers.get("x-client-platform")
        );
        const blockedMsg = getPlatformAccessBlockReason(
          hydratedFeatures,
          clientPlatform
        );
        if (blockedMsg) {
          return NextResponse.json(
            { error: blockedMsg, platformBlocked: true },
            { status: 403 }
          );
        }
      }
      activeStore = {
        ...serializeStore(store),
        categoryFeatures: hydratedFeatures,
      };
    }
    if (linkedStation) {
      scannerStation = serializeStation(linkedStation);
    }
  }

  return NextResponse.json({
    user: session,
    activeStore,
    scannerStation,
  });
}
