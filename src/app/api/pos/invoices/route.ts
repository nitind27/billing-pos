import { NextResponse } from "next/server";
import type { PaymentMode, PaymentStatus } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";
import { executeInvoiceCreation } from "@/lib/invoice-service";
import { publishStoreEvent } from "@/lib/store-bus";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const status = searchParams.get("status")?.trim() ?? "";
  const paymentMode = searchParams.get("paymentMode")?.trim() ?? "";
  const paymentStatus = searchParams.get("paymentStatus")?.trim() ?? "";

  const invoices = await prisma.invoice.findMany({
    where: {
      storeId,
      ...(status && status !== "ALL"
        ? { status: status as "PAID" | "CANCELLED" }
        : {}),
      ...(paymentMode && paymentMode !== "ALL"
        ? { paymentMode: paymentMode as PaymentMode }
        : {}),
      ...(paymentStatus && paymentStatus !== "ALL"
        ? { paymentStatus: paymentStatus as PaymentStatus }
        : {}),
      ...(q
        ? {
            OR: [
              { invoiceNo: { contains: q } },
              { customerName: { contains: q } },
              { customerPhone: { contains: q } },
              { tableName: { contains: q } },
              { kotNo: { contains: q } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 250,
    include: {
      items: true,
      cashier: { select: { name: true } },
      store: true,
    },
  });

  return NextResponse.json(
    {
      invoices: invoices.map(serializeInvoice),
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const res = await executeInvoiceCreation({
      storeId,
      userId: session.userId,
      body,
    });
    publishStoreEvent({
      storeId,
      type: "bill",
      action: "CREATED",
      title: `Bill ${res.invoice.invoiceNo}`,
      summary: `${res.invoice.customerName} • ₹${Number(res.invoice.grandTotal).toFixed(0)} (${res.invoice.paymentMode})`,
      entityId: res.invoice.id,
    });
    return NextResponse.json(res, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "EMPTY_ITEMS") {
      return NextResponse.json(
        { error: "Add at least one item to generate a bill." },
        { status: 400 }
      );
    }
    if (error instanceof Error && error.message === "SUBSCRIPTION_INACTIVE") {
      return NextResponse.json(
        {
          error:
            "Your store subscription is expired or suspended. Contact Super Admin to renew.",
        },
        { status: 403 }
      );
    }
    if (error instanceof Error && error.message === "CREDIT_DISABLED_FOR_STORE") {
      return NextResponse.json(
        {
          error:
            "Credit / Udhaar billing is disabled for this store by Super Admin.",
        },
        { status: 403 }
      );
    }
    if (error instanceof Error && error.message.startsWith("PLAN_BILL_LIMIT:")) {
      const detail = error.message.slice("PLAN_BILL_LIMIT:".length);
      return NextResponse.json(
        {
          error: `Monthly bill quota reached (${detail}). Contact Super Admin to upgrade plan.`,
        },
        { status: 403 }
      );
    }
    if (
      error instanceof Error &&
      error.message === "CUSTOMER_PHONE_REQUIRED_FOR_CREDIT"
    ) {
      return NextResponse.json(
        {
          error:
            "Customer mobile number is required for Credit / Partial Payment bills.",
        },
        { status: 400 }
      );
    }
    if (
      error instanceof Error &&
      error.message.startsWith("INSUFFICIENT_STOCK:")
    ) {
      const detail = error.message.slice("INSUFFICIENT_STOCK:".length);
      return NextResponse.json(
        { error: `Insufficient stock for ${detail}. Cannot bill more than available stock.` },
        { status: 400 }
      );
    }
    console.error("Create invoice error:", error);
    return NextResponse.json(
      { error: "Failed to generate bill." },
      { status: 500 }
    );
  }
}
