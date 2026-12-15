import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  generatePairingCode,
  generateSecretToken,
  getReachableOrigins,
  publishStationEvent,
  serializeStation,
} from "@/lib/scanner-bus";

async function createUniqueStation(
  storeId: string,
  userId: string,
  label = "Counter 1"
) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.scannerStation.create({
        data: {
          storeId,
          userId,
          code: generatePairingCode(6),
          secretToken: generateSecretToken(),
          label,
          activeScreen: "BILLING",
          lastWebSeenAt: new Date(),
        },
      });
    } catch {
      // Retry on rare code collision
    }
  }
  return prisma.scannerStation.create({
    data: {
      storeId,
      userId,
      code: generatePairingCode(8),
      secretToken: generateSecretToken(),
      label,
      activeScreen: "BILLING",
      lastWebSeenAt: new Date(),
    },
  });
}

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const stationId = searchParams.get("stationId")?.trim() || "";
  const label = searchParams.get("label")?.trim() || "Counter 1";

  const [store, existingCount] = await Promise.all([
    prisma.store.findUnique({
      where: { id: storeId },
      select: { id: true, name: true, category: true },
    }),
    prisma.scannerStation.count({ where: { storeId } }),
  ]);

  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  let station = stationId
    ? await prisma.scannerStation.findFirst({
        where: { id: stationId, storeId },
      })
    : null;

  if (!station) {
    const defaultLabel =
      label !== "Counter 1"
        ? label
        : `Counter ${Math.max(1, existingCount + 1)}`;
    station = await createUniqueStation(storeId, session.userId, defaultLabel);
  } else {
    station = await prisma.scannerStation.update({
      where: { id: station.id },
      data: { lastWebSeenAt: new Date() },
    });
  }

  return NextResponse.json({
    station: serializeStation(station),
    storeName: store.name,
    storeCategory: store.category,
    suggestedOrigins: getReachableOrigins(request),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const stationId = String(body?.stationId ?? "").trim();
    const action = String(body?.action ?? "ROTATE").trim();
    const label = String(body?.label ?? "").trim() || "Counter 1";

    if (action === "NEW" || !stationId) {
      const count = await prisma.scannerStation.count({ where: { storeId } });
      const created = await createUniqueStation(
        storeId,
        session.userId,
        label === "Counter 1" ? `Counter ${count + 1}` : label
      );
      return NextResponse.json({
        station: serializeStation(created),
        suggestedOrigins: getReachableOrigins(request),
      });
    }

    const existing = await prisma.scannerStation.findFirst({
      where: { id: stationId, storeId },
    });
    if (!existing) {
      const created = await createUniqueStation(storeId, session.userId, label);
      return NextResponse.json({
        station: serializeStation(created),
        suggestedOrigins: getReachableOrigins(request),
      });
    }

    const updated = await prisma.scannerStation.update({
      where: { id: existing.id },
      data: {
        code: generatePairingCode(6),
        secretToken: generateSecretToken(),
        deviceName: null,
        lastPhoneSeenAt: null,
        lastWebSeenAt: new Date(),
      },
    });

    const dto = serializeStation(updated);
    publishStationEvent(updated.id, { type: "station", station: dto });

    return NextResponse.json({
      station: dto,
      suggestedOrigins: getReachableOrigins(request),
    });
  } catch (error) {
    console.error("Station update error:", error);
    return NextResponse.json(
      { error: "Failed to update scanner station." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const stationId = String(body?.stationId ?? "").trim();
    if (!stationId) {
      return NextResponse.json(
        { error: "stationId is required." },
        { status: 400 }
      );
    }

    const existing = await prisma.scannerStation.findFirst({
      where: { id: stationId, storeId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Station not found." }, { status: 404 });
    }

    const label =
      typeof body?.label === "string" && body.label.trim()
        ? body.label.trim().slice(0, 40)
        : existing.label;
    const activeScreen =
      body?.activeScreen === "BILLING" ||
      body?.activeScreen === "STOCK" ||
      body?.activeScreen === "OTHER"
        ? body.activeScreen
        : existing.activeScreen;

    const changed =
      label !== existing.label || activeScreen !== existing.activeScreen;

    const updated = await prisma.scannerStation.update({
      where: { id: existing.id },
      data: {
        label,
        activeScreen,
        lastWebSeenAt: new Date(),
      },
    });

    const dto = serializeStation(updated);
    if (changed) {
      publishStationEvent(updated.id, { type: "station", station: dto });
    }

    return NextResponse.json({ station: dto });
  } catch (error) {
    console.error("Patch scanner station error:", error);
    return NextResponse.json(
      { error: "Failed to update station." },
      { status: 500 }
    );
  }
}
