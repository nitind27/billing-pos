import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  type PaymentQrDTO,
  publishStationEvent,
  serializeStation,
} from "@/lib/scanner-bus";

function extractScannerToken(request: Request): string {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return request.headers.get("x-scanner-token")?.trim() || "";
}

export async function GET(request: Request) {
  const token = extractScannerToken(request);
  if (!token) {
    return NextResponse.json({ error: "Missing scanner token." }, { status: 401 });
  }

  const station = await prisma.scannerStation.findUnique({
    where: { secretToken: token },
    include: {
      store: {
        select: {
          id: true,
          name: true,
          category: true,
          showUpiQrOnScanner: true,
          isActive: true,
        },
      },
    },
  });

  if (!station || !station.store.isActive) {
    return NextResponse.json(
      { error: "Scanner session expired or unpaired." },
      { status: 401 }
    );
  }

  const wasConnected =
    Boolean(station.lastPhoneSeenAt) &&
    Date.now() - station.lastPhoneSeenAt!.getTime() < 4 * 60 * 1000;

  const updated = await prisma.scannerStation.update({
    where: { id: station.id },
    data: { lastPhoneSeenAt: new Date() },
  });

  const dto = serializeStation(updated);
  if (!wasConnected) {
    publishStationEvent(updated.id, { type: "station", station: dto });
  }

  let activePayment: PaymentQrDTO | null = null;
  if (station.store.showUpiQrOnScanner) {
    const activeRow = await prisma.upiPaymentOrder.findFirst({
      where: {
        stationId: station.id,
        status: "ACTIVE",
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });
    if (activeRow) {
      activePayment = {
        orderId: activeRow.orderId,
        amount: Number(activeRow.amount),
        currency: activeRow.currency,
        status: "ACTIVE",
        qrBase64: activeRow.qrBase64,
        upiUri: activeRow.upiUri,
        upiId: activeRow.upiId,
        upiName: activeRow.upiName,
        storeName: station.store.name,
        stationLabel: updated.label,
        expiresAt: activeRow.expiresAt.toISOString(),
        paidAt: activeRow.paidAt ? activeRow.paidAt.toISOString() : null,
        createdAt: activeRow.createdAt.toISOString(),
      };
    }
  }

  return NextResponse.json({
    ok: true,
    stationId: updated.id,
    stationCode: updated.code,
    stationLabel: updated.label,
    activeScreen: dto.activeScreen,
    storeId: station.store.id,
    storeName: station.store.name,
    storeCategory: station.store.category,
    activePayment,
  });
}
