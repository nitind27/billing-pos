import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { executeInvoiceCreation } from "@/lib/invoice-service";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";
import { invalidateStoreCache } from "@/lib/server-cache";
import { publishStoreEvent } from "@/lib/store-bus";

async function reverseInvoiceStockAndDue(
  tx: Prisma.TransactionClient,
  existing: {
    id: string;
    storeId: string;
    invoiceNo: string;
    docType: string;
    customerId: string | null;
    dueAmount: Prisma.Decimal;
    items: Array<{ productId: string | null; qty: Prisma.Decimal }>;
  },
  reasonNote: string
) {
  if (existing.docType !== "ESTIMATE") {
    for (const item of existing.items) {
      if (item.productId) {
        const prod = await tx.product.findFirst({
          where: { id: item.productId, storeId: existing.storeId },
        });
        if (prod) {
          const nextStock = Number(
            (Number(prod.stockQty) + Number(item.qty)).toFixed(3)
          );
          await tx.product.update({
            where: { id: prod.id },
            data: { stockQty: nextStock },
          });
          await tx.stockMovement.create({
            data: {
              storeId: existing.storeId,
              productId: prod.id,
              type: "RETURN",
              qtyDelta: Number(item.qty),
              balanceAfter: nextStock,
              reference: existing.invoiceNo,
              note: reasonNote,
            },
          });
        }
      }
    }
  }

  if (existing.customerId && Number(existing.dueAmount) > 0) {
    const customer = await tx.customer.findUnique({
      where: { id: existing.customerId },
    });
    if (customer) {
      const dueRev = Number(existing.dueAmount);
      const nextBal = Math.max(
        0,
        Number((Number(customer.balanceDue) - dueRev).toFixed(2))
      );
      await tx.customer.update({
        where: { id: customer.id },
        data: { balanceDue: nextBal },
      });
      await tx.ledgerEntry.create({
        data: {
          storeId: existing.storeId,
          customerId: customer.id,
          invoiceId: existing.id,
          type: "CREDIT",
          amount: dueRev,
          paymentMode: "CASH",
          balanceAfter: nextBal,
          note: `${reasonNote} — #${existing.invoiceNo}`,
        },
      });
    }
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || (!storeId && session.role !== "SUPER_ADMIN")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const invoice = await prisma.invoice.findFirst({
    where: storeId ? { id, storeId } : { id },
    include: {
      items: true,
      cashier: { select: { name: true } },
      store: true,
    },
  });

  if (!invoice) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  }

  return NextResponse.json({ invoice: serializeInvoice(invoice) });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || (!storeId && session.role !== "SUPER_ADMIN")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();

    if (body?.action === "CONVERT_ESTIMATE") {
      const existingEst = await prisma.invoice.findFirst({
        where: storeId ? { id, storeId } : { id },
        include: { items: true },
      });
      if (!existingEst || existingEst.docType !== "ESTIMATE") {
        return NextResponse.json(
          { error: "Estimate / Quotation not found." },
          { status: 404 }
        );
      }
      const created = await executeInvoiceCreation({
        storeId: existingEst.storeId,
        userId: session.userId,
        body: {
          docType: "TAX_INVOICE",
          customerName: existingEst.customerName,
          customerPhone: existingEst.customerPhone,
          customerGstin: existingEst.customerGstin,
          discountType: existingEst.discountType,
          discountValue: Number(existingEst.discountValue),
          paymentMode: body?.paymentMode || existingEst.paymentMode || "CASH",
          notes: existingEst.notes || `Converted from ${existingEst.invoiceNo}`,
          items: existingEst.items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            unit: it.unit,
            hsnCode: it.hsnCode,
            unitPrice: Number(it.unitPrice),
            gstRate: Number(it.gstRate),
            qty: Number(it.qty),
            discountPct: Number(it.discountPct),
          })),
        },
      });
      await prisma.invoice.update({
        where: { id: existingEst.id },
        data: { status: "CANCELLED", notes: `Converted to ${created.invoice.invoiceNo}` },
      });
      publishStoreEvent({
        storeId: existingEst.storeId,
        type: "bill",
        action: "CREATED",
        actorUserId: session.userId,
        actorRole: session.role,
        targetRoles: [],
        suppressToast: true,
        entityId: created.invoice.id,
      });
      return NextResponse.json(created);
    }

    if (body?.status !== "CANCELLED") {
      return NextResponse.json({ error: "Unsupported update." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findFirst({
        where: storeId ? { id, storeId } : { id },
        include: { items: true },
      });
      if (!existing) {
        throw new Error("NOT_FOUND");
      }
      if (existing.status === "CANCELLED") {
        return tx.invoice.findUniqueOrThrow({
          where: { id: existing.id },
          include: {
            items: true,
            cashier: { select: { name: true } },
            store: true,
          },
        });
      }

      await reverseInvoiceStockAndDue(
        tx,
        existing,
        "Invoice cancelled — stock & due reversed"
      );

      return tx.invoice.update({
        where: { id: existing.id },
        data: { status: "CANCELLED", dueAmount: 0 },
        include: {
          items: true,
          cashier: { select: { name: true } },
          store: true,
        },
      });
    });

    invalidateStoreCache(updated.storeId);
    publishStoreEvent({
      storeId: updated.storeId,
      type: "bill",
      action: "UPDATED",
      actorUserId: session.userId,
      actorRole: session.role,
      targetRoles: [],
      suppressToast: true,
      entityId: updated.id,
    });

    return NextResponse.json({ invoice: serializeInvoice(updated) });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }
    console.error("Cancel invoice error:", error);
    return NextResponse.json(
      { error: "Failed to cancel invoice." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || (!storeId && session.role !== "SUPER_ADMIN")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const deleted = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findFirst({
        where: storeId ? { id, storeId } : { id },
        include: { items: true },
      });
      if (!existing) {
        throw new Error("NOT_FOUND");
      }

      // Bill delete intentionally does NOT add products back to stock
      // (unless items were returned separately via Return/Exchange or Bill Cancel).
      if (
        existing.customerId &&
        existing.status !== "CANCELLED" &&
        existing.docType === "TAX_INVOICE"
      ) {
        const cust = await tx.customer.findUnique({
          where: { id: existing.customerId },
        });
        if (cust) {
          const dueRev = Math.max(0, Number(existing.dueAmount));
          await tx.customer.update({
            where: { id: cust.id },
            data: {
              totalBilled: Math.max(
                0,
                Number((Number(cust.totalBilled) - Number(existing.grandTotal)).toFixed(2))
              ),
              totalPaid: Math.max(
                0,
                Number((Number(cust.totalPaid) - Number(existing.paidAmount)).toFixed(2))
              ),
              balanceDue: Math.max(
                0,
                Number((Number(cust.balanceDue) - dueRev).toFixed(2))
              ),
            },
          });
        }
      }

      await tx.ledgerEntry.deleteMany({ where: { invoiceId: existing.id } });
      await tx.invoice.delete({ where: { id: existing.id } });
      return existing;
    });

    invalidateStoreCache(deleted.storeId);
    publishStoreEvent({
      storeId: deleted.storeId,
      type: "bill",
      action: "DELETED",
      actorUserId: session.userId,
      actorRole: session.role,
      targetRoles: [],
      suppressToast: true,
      entityId: deleted.id,
    });

    return NextResponse.json({
      ok: true,
      deletedInvoiceId: deleted.id,
      storeId: deleted.storeId,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
    }
    console.error("Delete invoice error:", error);
    return NextResponse.json(
      { error: "Failed to delete invoice." },
      { status: 500 }
    );
  }
}
