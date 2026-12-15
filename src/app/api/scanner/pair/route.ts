import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { publishStationEvent, serializeStation } from "@/lib/scanner-bus";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const code = String(body?.code ?? "").trim().toUpperCase();
    const token = String(body?.token ?? "").trim();
    const deviceName =
      String(body?.deviceName ?? "").trim().slice(0, 60) || "Mobile Scanner";

    if (!code && !token) {
      return NextResponse.json(
        { error: "Pairing code or token is required." },
        { status: 400 }
      );
    }

    const station = await prisma.scannerStation.findFirst({
      where: token ? { secretToken: token } : { code },
      include: {
        store: {
          select: { id: true, name: true, category: true, isActive: true },
        },
      },
    });

    if (!station) {
      return NextResponse.json(
        { error: "Invalid pairing code. Check the QR / code on your PC screen." },
        { status: 404 }
      );
    }

    if (!station.store.isActive) {
      return NextResponse.json(
        { error: "This store account is currently paused." },
        { status: 403 }
      );
    }

    const updated = await prisma.scannerStation.update({
      where: { id: station.id },
      data: {
        deviceName,
        lastPhoneSeenAt: new Date(),
      },
    });

    const dto = serializeStation(updated);
    publishStationEvent(updated.id, { type: "station", station: dto });

    return NextResponse.json({
      ok: true,
      stationId: updated.id,
      stationToken: updated.secretToken,
      stationCode: updated.code,
      stationLabel: updated.label,
      activeScreen: dto.activeScreen,
      storeId: station.store.id,
      storeName: station.store.name,
      storeCategory: station.store.category,
    });
  } catch (error) {
    console.error("Scanner pair error:", error);
    return NextResponse.json(
      { error: "Failed to pair scanner." },
      { status: 500 }
    );
  }
}
