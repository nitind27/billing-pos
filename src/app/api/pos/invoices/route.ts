import { NextResponse } from "next/server";
import type { PaymentMode, PaymentStatus } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";
import { executeInvoiceCreation } from "@/lib/invoice-service";
import { invalidateStoreCache } from "@/lib/server-cache";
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
    invalidateStoreCache(storeId);
    publishStoreEvent({
      storeId,
      type: "bill",
      action: "CREATED",
      actorUserId: session.userId,
      actorRole: session.role,
      targetRoles: [],
      suppressToast: true,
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

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || (!storeId && session.role !== "SUPER_ADMIN")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawIds: unknown[] = Array.isArray(body?.ids) ? body.ids : [];
    const cleanIds = Array.from(
      new Set(
        rawIds
          .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
          .map((x) => x.trim())
      )
    );

    if (cleanIds.length === 0) {
      return NextResponse.json(
        { error: "Select at least one bill to delete." },
        { status: 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      const existingList = await tx.invoice.findMany({
        where: storeId
          ? { id: { in: cleanIds }, storeId }
          : { id: { in: cleanIds } },
        select: {
          id: true,
          storeId: true,
          customerId: true,
          status: true,
          docType: true,
          grandTotal: true,
          paidAmount: true,
          dueAmount: true,
        },
      });

      if (existingList.length === 0) {
        return { deletedIds: [] as string[], storeIds: [] as string[] };
      }

      // Aggregate customer billing/due deductions per customerId
      // Bill delete intentionally does NOT add products back to stock.
      const custDeltas = new Map<
        string,
        { billed: number; paid: number; due: number }
      >();
      for (const inv of existingList) {
        if (
          inv.customerId &&
          inv.status !== "CANCELLED" &&
          inv.docType === "TAX_INVOICE"
        ) {
          const prev = custDeltas.get(inv.customerId) ?? {
            billed: 0,
            paid: 0,
            due: 0,
          };
          custDeltas.set(inv.customerId, {
            billed: prev.billed + Number(inv.grandTotal),
            paid: prev.paid + Number(inv.paidAmount),
            due: prev.due + Math.max(0, Number(inv.dueAmount)),
          });
        }
      }

      for (const [custId, delta] of custDeltas.entries()) {
        const cust = await tx.customer.findUnique({ where: { id: custId } });
        if (cust) {
          await tx.customer.update({
            where: { id: cust.id },
            data: {
              totalBilled: Math.max(
                0,
                Number((Number(cust.totalBilled) - delta.billed).toFixed(2))
              ),
              totalPaid: Math.max(
                0,
                Number((Number(cust.totalPaid) - delta.paid).toFixed(2))
              ),
              balanceDue: Math.max(
                0,
                Number((Number(cust.balanceDue) - delta.due).toFixed(2))
              ),
            },
          });
        }
      }

      const foundIds = existingList.map((e) => e.id);
      await tx.ledgerEntry.deleteMany({
        where: { invoiceId: { in: foundIds } },
      });
      await tx.invoice.deleteMany({
        where: { id: { in: foundIds } },
      });

      return {
        deletedIds: foundIds,
        storeIds: Array.from(new Set(existingList.map((e) => e.storeId))),
      };
    });

    for (const sId of result.storeIds) {
      invalidateStoreCache(sId);
      publishStoreEvent({
        storeId: sId,
        type: "bill",
        action: "DELETED",
        actorUserId: session.userId,
        actorRole: session.role,
        targetRoles: [],
        suppressToast: true,
      });
    }

    return NextResponse.json({
      ok: true,
      deletedIds: result.deletedIds,
      deletedCount: result.deletedIds.length,
    });
  } catch (error) {
    console.error("Bulk delete invoices error:", error);
    return NextResponse.json(
      { error: "Failed to delete selected bills." },
      { status: 500 }
    );
  }
}
