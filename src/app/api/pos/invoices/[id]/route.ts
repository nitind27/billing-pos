import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { executeInvoiceCreation } from "@/lib/invoice-service";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const invoice = await prisma.invoice.findFirst({
    where: { id, storeId },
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
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();

    if (body?.action === "CONVERT_ESTIMATE") {
      const existingEst = await prisma.invoice.findFirst({
        where: { id, storeId },
        include: { items: true },
      });
      if (!existingEst || existingEst.docType !== "ESTIMATE") {
        return NextResponse.json(
          { error: "Estimate / Quotation not found." },
          { status: 404 }
        );
      }
      const created = await executeInvoiceCreation({
        storeId,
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
      return NextResponse.json(created);
    }

    if (body?.status !== "CANCELLED") {
      return NextResponse.json({ error: "Unsupported update." }, { status: 400 });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.invoice.findFirst({
        where: { id, storeId },
        include: { items: true },
      });
      if (!existing) {
        throw new Error("NOT_FOUND");
      }
      if (existing.status === "CANCELLED") {
        return existing;
      }

      if (existing.docType !== "ESTIMATE") {
        for (const item of existing.items) {
        if (item.productId) {
          const prod = await tx.product.findFirst({
            where: { id: item.productId, storeId },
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
                storeId,
                productId: prod.id,
                type: "RETURN",
                qtyDelta: Number(item.qty),
                balanceAfter: nextStock,
                reference: existing.invoiceNo,
                note: "Invoice cancelled — stock restored",
              },
            });
          }
        }
      }
      }

      // Reverse customer due if invoice had balance due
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
              storeId,
              customerId: customer.id,
              invoiceId: existing.id,
              type: "CREDIT",
              amount: dueRev,
              paymentMode: "CASH",
              balanceAfter: nextBal,
              note: `Cancelled Invoice #${existing.invoiceNo} — due reversed`,
            },
          });
        }
      }

      return tx.invoice.update({
        where: { id },
        data: { status: "CANCELLED", dueAmount: 0 },
        include: {
          items: true,
          cashier: { select: { name: true } },
          store: true,
        },
      });
    });

    return NextResponse.json({ invoice: serializeInvoice(updated) });
  } catch (error) {
    console.error("Cancel invoice error:", error);
    return NextResponse.json(
      { error: "Failed to cancel invoice." },
      { status: 500 }
    );
  }
}
