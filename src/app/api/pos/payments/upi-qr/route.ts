import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildUpiLink } from "@/lib/format";
import {
  type PaymentQrDTO,
  publishMobileEvent,
  publishPaymentEvent,
  publishStationEvent,
} from "@/lib/scanner-bus";

function getQrExpirySeconds(): number {
  const raw = Number(process.env.UPI_QR_EXPIRY_SECONDS || 300);
  if (Number.isFinite(raw) && raw >= 60 && raw <= 1800) {
    return Math.round(raw);
  }
  return 300;
}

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

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const amount = Number(body?.amount ?? 0);
    const stationId = String(body?.stationId ?? "").trim() || null;

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Bill amount must be greater than ₹0." },
        { status: 400 }
      );
    }

    const store = await prisma.store.findUnique({
      where: { id: storeId },
      select: {
        id: true,
        name: true,
        upiId: true,
        upiName: true,
        invoicePrefix: true,
        showUpiQrOnScanner: true,
      },
    });

    if (!store) {
      return NextResponse.json({ error: "Store not found." }, { status: 404 });
    }

    if (!store.showUpiQrOnScanner) {
      return NextResponse.json({
        ok: true,
        sendToScanner: false,
        payment: null,
        message: "Mobile app UPI QR is disabled in Store Settings.",
      });
    }

    const upiId = (store.upiId || "").trim();
    if (!upiId) {
      return NextResponse.json(
        {
          error:
            "Please add your Store UPI ID in Settings → Store & Plan first.",
        },
        { status: 400 }
      );
    }

    const upiName = (store.upiName || store.name).trim();
    const station = stationId
      ? await prisma.scannerStation.findFirst({
          where: { id: stationId, storeId },
        })
      : null;

    const expirySeconds = getQrExpirySeconds();
    const expiresAt = new Date(Date.now() + expirySeconds * 1000);

    if (station) {
      await prisma.upiPaymentOrder.updateMany({
        where: { stationId: station.id, status: "ACTIVE" },
        data: { status: "CANCELLED" },
      });
    }

    const orderId = `${store.invoicePrefix || "UPI"}_${Date.now()}_${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const upiUri = buildUpiLink({
      upiId,
      upiName,
      amount,
      invoiceNo: orderId,
    });

    const dataUrl = await QRCode.toDataURL(upiUri, {
      width: 360,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    });
    const qrBase64 = dataUrl.replace(/^data:image\/png;base64,/, "");

    const saved = await prisma.upiPaymentOrder.create({
      data: {
        storeId: store.id,
        stationId: station?.id ?? null,
        orderId,
        amount: Number(amount.toFixed(2)),
        currency: "INR",
        status: "ACTIVE",
        qrBase64,
        upiUri,
        upiId,
        upiName,
        expiresAt,
      },
    });

    const paymentDto: PaymentQrDTO = {
      orderId: saved.orderId,
      amount: Number(saved.amount),
      currency: saved.currency,
      status: "ACTIVE",
      qrBase64: saved.qrBase64,
      upiUri: saved.upiUri,
      upiId: saved.upiId,
      upiName: saved.upiName,
      storeName: store.name,
      stationLabel: station?.label || "Counter",
      expiresAt: saved.expiresAt.toISOString(),
      paidAt: null,
      createdAt: saved.createdAt.toISOString(),
    };

    if (station) {
      publishMobileEvent(station.id, {
        type: "payment_qr",
        payment: paymentDto,
      });
      publishStationEvent(station.id, {
        type: "payment_qr",
        payment: paymentDto,
      });
    }

    return NextResponse.json({
      ok: true,
      sendToScanner: true,
      payment: paymentDto,
    });
  } catch (error) {
    console.error("Create UPI QR error:", error);
    return NextResponse.json(
      { error: "Failed to generate UPI QR." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const storeId = await resolveAuthStoreId(request);
  if (!storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const orderId = String(body?.orderId ?? "").trim();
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

    const paidAt = row.paidAt ?? new Date();
    const updated =
      row.status === "PAID"
        ? row
        : await prisma.upiPaymentOrder.update({
            where: { id: row.id },
            data: { status: "PAID", paidAt },
            include: { store: { select: { name: true } } },
          });

    publishPaymentEvent(updated.stationId, {
      type: "payment_status",
      orderId: updated.orderId,
      status: "PAID",
      paidAt: paidAt.toISOString(),
    });

    const payment: PaymentQrDTO = {
      orderId: updated.orderId,
      amount: Number(updated.amount),
      currency: updated.currency,
      status: "PAID",
      qrBase64: updated.qrBase64,
      upiUri: updated.upiUri,
      upiId: updated.upiId,
      upiName: updated.upiName,
      storeName: updated.store.name,
      stationLabel: "Counter",
      expiresAt: updated.expiresAt.toISOString(),
      paidAt: paidAt.toISOString(),
      createdAt: updated.createdAt.toISOString(),
    };

    return NextResponse.json({ ok: true, payment });
  } catch (error) {
    console.error("Confirm UPI payment error:", error);
    return NextResponse.json(
      { error: "Failed to confirm payment." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const orderId = searchParams.get("orderId")?.trim() || "";
  const stationId = searchParams.get("stationId")?.trim() || "";

  if (!orderId && !stationId) {
    return NextResponse.json(
      { error: "orderId or stationId required." },
      { status: 400 }
    );
  }

  await prisma.upiPaymentOrder.updateMany({
    where: {
      storeId,
      status: "ACTIVE",
      ...(orderId ? { orderId } : {}),
      ...(stationId ? { stationId } : {}),
    },
    data: { status: "CANCELLED" },
  });

  if (stationId) {
    publishPaymentEvent(stationId, {
      type: "payment_clear",
      orderId: orderId || undefined,
    });
  }

  return NextResponse.json({ ok: true });
}
