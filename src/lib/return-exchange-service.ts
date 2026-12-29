import type { PaymentMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { serializeProduct, serializeReturnExchange } from "@/lib/serializers";
import type { ReturnLineItemDTO } from "@/types/pos";

export interface ReturnItemInput {
  productId?: string | null;
  productName?: string;
  barcode?: string | null;
  qty: number;
}

export interface ExchangeItemInput {
  productId: string;
  qty: number;
}

export async function executeReturnExchange(params: {
  storeId: string;
  cashierName: string;
  body: Record<string, unknown>;
}) {
  const { storeId, cashierName, body } = params;
  await ensureOfflineSyncTable();

  const originalInvoiceId = String(body?.originalInvoiceId ?? "").trim() || null;
  const originalInvoiceNo = String(body?.originalInvoiceNo ?? "").trim() || null;
  const rawReturned = Array.isArray(body?.returnedItems)
    ? (body.returnedItems as ReturnItemInput[])
    : [];
  const rawExchanged = Array.isArray(body?.exchangedItems)
    ? (body.exchangedItems as ExchangeItemInput[])
    : [];

  if (rawReturned.length === 0) {
    throw new Error("EMPTY_RETURN_ITEMS");
  }

  const settlementModeRaw = String(body?.settlementMode ?? "CASH")
    .trim()
    .toUpperCase();
  const settlementMode = ["CASH", "UPI", "CARD", "CREDIT", "NONE"].includes(
    settlementModeRaw
  )
    ? settlementModeRaw
    : "CASH";
  const reason = String(body?.reason ?? "").trim() || null;

  return prisma.$transaction(async (tx) => {
    const store = await tx.store.findUnique({ where: { id: storeId } });
    if (!store) throw new Error("STORE_NOT_FOUND");

    const invoice = await tx.invoice.findFirst({
      where: originalInvoiceId
        ? { id: originalInvoiceId, storeId }
        : originalInvoiceNo
        ? { invoiceNo: originalInvoiceNo, storeId }
        : { id: "__none__" },
      include: { items: true, customer: true },
    });

    if (!invoice) {
      throw new Error("INVOICE_NOT_FOUND");
    }
    if (invoice.status === "CANCELLED") {
      throw new Error("INVOICE_ALREADY_CANCELLED");
    }

    // Track previously returned quantities on this invoice so customers cannot return > billed qty
    const previousReturns = await tx.returnExchange.findMany({
      where: { storeId, originalInvoiceId: invoice.id },
    });
    const prevReturnedMap = new Map<string, number>();
    for (const prevRet of previousReturns) {
      try {
        const prevItems = JSON.parse(prevRet.returnedItemsJson) as ReturnLineItemDTO[];
        for (const pi of prevItems) {
          const key = pi.productId || pi.productName;
          prevReturnedMap.set(key, (prevReturnedMap.get(key) ?? 0) + Number(pi.qty));
        }
      } catch {
        // Ignore malformed legacy rows
      }
    }

    const updatedProductsMap = new Map<string, ReturnType<typeof serializeProduct>>();
    const returnedLines: ReturnLineItemDTO[] = [];
    let returnTotal = 0;

    // Refund exact billed price per unit (lineTotal / qty), proportionally adjusted ONLY for bill-level discount
    const totalLinesSum = invoice.items.reduce(
      (s, it) => s + Number(it.lineTotal),
      0
    );
    const billDiscAmt = Math.max(0, Number(invoice.discountAmount) || 0);
    const invNetRatio =
      billDiscAmt > 0 && totalLinesSum > 0
        ? Math.max(0, Math.min(1, (totalLinesSum - billDiscAmt) / totalLinesSum))
        : 1;

    for (const reqItem of rawReturned) {
      const reqQty = Number(reqItem.qty) || 0;
      if (reqQty <= 0) continue;

      const invLine = invoice.items.find(
        (it) =>
          (reqItem.productId && it.productId === reqItem.productId) ||
          (reqItem.barcode &&
            it.barcode?.toLowerCase() === reqItem.barcode.toLowerCase()) ||
          (reqItem.productName &&
            it.productName.toLowerCase() === reqItem.productName.toLowerCase())
      );

      if (!invLine) {
        throw new Error(
          `ITEM_NOT_IN_INVOICE:${reqItem.productName || reqItem.barcode || "Item"}`
        );
      }

      const trackKey = invLine.productId || invLine.productName;
      const alreadyReturned = prevReturnedMap.get(trackKey) ?? 0;
      const remainingReturnable = Number(
        Math.max(0, Number(invLine.qty) - alreadyReturned).toFixed(3)
      );

      if (reqQty > remainingReturnable + 0.001) {
        throw new Error(
          `RETURN_QTY_EXCEEDED:${invLine.productName} (Remaining returnable: ${remainingReturnable} ${invLine.unit})`
        );
      }
      prevReturnedMap.set(trackKey, alreadyReturned + reqQty);

      const perUnitRefund = Number(
        ((Number(invLine.lineTotal) / Math.max(0.001, Number(invLine.qty))) * invNetRatio).toFixed(2)
      );
      const lineCredit = Number((perUnitRefund * reqQty).toFixed(2));
      returnTotal += lineCredit;

      returnedLines.push({
        productId: invLine.productId,
        productName: invLine.productName,
        barcode: invLine.barcode,
        unit: invLine.unit,
        qty: reqQty,
        unitPrice: perUnitRefund,
        lineTotal: lineCredit,
      });

      if (invLine.productId) {
        const prod = await tx.product.findFirst({
          where: { id: invLine.productId, storeId },
        });
        if (prod) {
          const nextStock = Number((Number(prod.stockQty) + reqQty).toFixed(3));
          const updatedProd = await tx.product.update({
            where: { id: prod.id },
            data: { stockQty: nextStock },
          });
          updatedProductsMap.set(prod.id, serializeProduct(updatedProd));

          await tx.stockMovement.create({
            data: {
              storeId,
              productId: prod.id,
              type: "RETURN",
              qtyDelta: reqQty,
              balanceAfter: nextStock,
              reference: invoice.invoiceNo,
              note: reason
                ? `Return from #${invoice.invoiceNo} (${reason})`
                : `Returned from #${invoice.invoiceNo}`,
            },
          });
        }
      }
    }

    if (returnedLines.length === 0) {
      throw new Error("EMPTY_RETURN_ITEMS");
    }

    returnTotal = Number(Math.round(returnTotal).toFixed(2));

    // Handle optional replacement items (Exchange)
    const exchangedLines: ReturnLineItemDTO[] = [];
    let exchangeTotal = 0;

    for (const exItem of rawExchanged) {
      const pid = String(exItem.productId ?? "").trim();
      if (!pid) continue;
      const prod = await tx.product.findFirst({
        where: { id: pid, storeId, isActive: true },
      });
      if (!prod) {
        throw new Error(`PRODUCT_NOT_FOUND:${pid}`);
      }

      const rawQty = Number(exItem.qty) || 1;
      const qty = prod.allowDecimalQty
        ? Math.max(0.05, Number(rawQty.toFixed(3)))
        : Math.max(1, Math.floor(rawQty));

      const available = Number(prod.stockQty);
      if (available <= 0 || qty > available) {
        throw new Error(
          `INSUFFICIENT_STOCK:${prod.name} (${available} ${prod.unit} available)`
        );
      }

      const unitPrice = Number(prod.sellingPrice);
      const gstRate = store.gstEnabled ? Number(prod.gstRate) : 0;
      const rawLine = unitPrice * qty;
      const lineTotal =
        gstRate > 0 && !store.taxInclusive
          ? Number((rawLine * (1 + gstRate / 100)).toFixed(2))
          : Number(rawLine.toFixed(2));

      exchangeTotal += lineTotal;
      exchangedLines.push({
        productId: prod.id,
        productName: prod.name,
        barcode: prod.barcode,
        unit: prod.unit,
        qty,
        unitPrice,
        lineTotal,
      });

      const nextStock = Number((available - qty).toFixed(3));
      const updatedProd = await tx.product.update({
        where: { id: prod.id },
        data: { stockQty: nextStock },
      });
      updatedProductsMap.set(prod.id, serializeProduct(updatedProd));

      await tx.stockMovement.create({
        data: {
          storeId,
          productId: prod.id,
          type: "SALE",
          qtyDelta: -qty,
          balanceAfter: nextStock,
          reference: `EXC-${invoice.invoiceNo}`,
          note: `Exchange replacement against #${invoice.invoiceNo}`,
        },
      });
    }

    exchangeTotal = Number(Math.round(exchangeTotal).toFixed(2));
    const netAmount = Number((exchangeTotal - returnTotal).toFixed(2));
    const type = exchangedLines.length > 0 ? "EXCHANGE" : "RETURN";

    const existingCount = await tx.returnExchange.count({ where: { storeId } });
    const seqNo = existingCount + 1;
    const prefix = type === "EXCHANGE" ? "EXC" : "RET";
    const returnNo = `${prefix}-${String(seqNo).padStart(4, "0")}`;

    // Adjust customer ledger when Credit mode or customer owes due
    if (invoice.customerId) {
      const cust = await tx.customer.findUnique({
        where: { id: invoice.customerId },
      });
      if (cust) {
        const curDue = Number(cust.balanceDue);
        if (netAmount < 0 && (curDue > 0 || settlementMode === "CREDIT")) {
          const creditBack = Math.abs(netAmount);
          const nextBal = Number(Math.max(0, curDue - creditBack).toFixed(2));
          await tx.customer.update({
            where: { id: cust.id },
            data: {
              totalPaid: { increment: creditBack },
              balanceDue: nextBal,
            },
          });
          await tx.ledgerEntry.create({
            data: {
              storeId,
              customerId: cust.id,
              invoiceId: invoice.id,
              type: "CREDIT",
              amount: creditBack,
              paymentMode: (["CASH", "UPI", "CARD"].includes(settlementMode)
                ? settlementMode
                : "CASH") as PaymentMode,
              balanceAfter: nextBal,
              note: `${type} #${returnNo} against #${invoice.invoiceNo}`,
            },
          });
        } else if (netAmount > 0 && settlementMode === "CREDIT") {
          const nextBal = Number((curDue + netAmount).toFixed(2));
          await tx.customer.update({
            where: { id: cust.id },
            data: {
              totalBilled: { increment: netAmount },
              balanceDue: nextBal,
            },
          });
          await tx.ledgerEntry.create({
            data: {
              storeId,
              customerId: cust.id,
              invoiceId: invoice.id,
              type: "DEBIT",
              amount: netAmount,
              paymentMode: "CREDIT",
              balanceAfter: nextBal,
              note: `Exchange #${returnNo} difference against #${invoice.invoiceNo}`,
            },
          });
        }
      }
    }

    const created = await tx.returnExchange.create({
      data: {
        storeId,
        returnNo,
        type,
        originalInvoiceId: invoice.id,
        originalInvoiceNo: invoice.invoiceNo,
        customerId: invoice.customerId,
        customerName: invoice.customerName,
        customerPhone: invoice.customerPhone,
        returnedItemsJson: JSON.stringify(returnedLines),
        exchangedItemsJson: JSON.stringify(exchangedLines),
        returnTotal,
        exchangeTotal,
        netAmount,
        settlementMode: netAmount === 0 ? "NONE" : settlementMode,
        reason,
        cashierName,
      },
    });

    return {
      returnRecord: serializeReturnExchange(created),
      updatedProducts: Array.from(updatedProductsMap.values()),
    };
  });
}
