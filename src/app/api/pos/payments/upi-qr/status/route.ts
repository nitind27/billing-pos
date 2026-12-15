import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { type PaymentQrDTO, publishPaymentEvent } from "@/lib/scanner-bus";

async function resolveAuthStoreId(request: Request): Promise<string | null> {
  const auth = request.headers.get("authorization") || "";
  const bearer = auth.toLowerCase().startsWith("bearer ")
    ? auth.slice(7).trim()
    : "";
  const token = bearer || request.headers.get("x-scanner-token")?.trim() || "";

  if (token) {
    const station = await prisma.scannerStation.findUnique({
      where: { secretToken: token },
      select: { storeId: true },
    });
    if (station) return station.storeId;
  }

  const session = await getSession();
  return getEffectiveStoreId(session);
}

export async function GET(request: Request) {
  const storeId = await resolveAuthStoreId(request);
  if (!storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const orderId = searchParams.get("orderId")?.trim() || "";
  if (!orderId) {
    return NextResponse.json(
      { error: "orderId is required." },
      { status: 400 }
    );
  }

  const row = await prisma.upiPaymentOrder.findFirst({
    where: { orderId, storeId },
    include: { store: { select: { name: true } } },
  });

  if (!row) {
    return NextResponse.json(
      { error: "Payment order not found." },
      { status: 404 }
    );
  }

  let current = row;
  if (row.status === "ACTIVE" && row.expiresAt.getTime() <= Date.now()) {
    current = await prisma.upiPaymentOrder.update({
      where: { id: row.id },
      data: { status: "EXPIRED" },
      include: { store: { select: { name: true } } },
    });
    publishPaymentEvent(row.stationId, {
      type: "payment_status",
      orderId: row.orderId,
      status: "EXPIRED",
    });
  }

  const payment: PaymentQrDTO = {
    orderId: current.orderId,
    amount: Number(current.amount),
    currency: current.currency,
    status: current.status as PaymentQrDTO["status"],
    qrBase64: current.qrBase64,
    upiUri: current.upiUri,
    upiId: current.upiId,
    upiName: current.upiName,
    storeName: current.store.name,
    stationLabel: "Counter",
    expiresAt: current.expiresAt.toISOString(),
    paidAt: current.paidAt ? current.paidAt.toISOString() : null,
    createdAt: current.createdAt.toISOString(),
  };

  return NextResponse.json({ ok: true, payment });
}
