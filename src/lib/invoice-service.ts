import { DiscountType, PaymentMode, PaymentStatus } from "@prisma/client";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeInvoice, serializeProduct } from "@/lib/serializers";
import {
  dispatchStoreMessage,
  formatInvoiceMessageText,
} from "@/lib/messaging";

export interface CheckoutItemInput {
  productId?: string | null;
  productName?: string;
  unit?: string;
  hsnCode?: string;
  unitPrice?: number;
  gstRate?: number;
  qty: number;
  discountPct?: number;
}

export async function executeInvoiceCreation(params: {
  storeId: string;
  userId: string;
  body: Record<string, unknown>;
  skipAutoMessaging?: boolean;
}) {
  await ensureOfflineSyncTable();
  const { storeId, userId, body, skipAutoMessaging = false } = params;
  const rawItems = Array.isArray(body?.items)
    ? (body.items as CheckoutItemInput[])
    : [];

  if (rawItems.length === 0) {
    throw new Error("EMPTY_ITEMS");
  }

  const docType = body?.docType === "ESTIMATE" ? "ESTIMATE" : "TAX_INVOICE";
  const isEstimate = docType === "ESTIMATE";
  const customerName =
    String(body?.customerName ?? "").trim() || "Walk-in Customer";
  const customerPhone = String(body?.customerPhone ?? "").trim() || null;
  const customerGstin =
    String(body?.customerGstin ?? "").trim().toUpperCase() || null;
  const discountType: DiscountType =
    body?.discountType === "PERCENT" ? "PERCENT" : "FLAT";
  const discountValue = Math.max(0, Number(body?.discountValue ?? 0) || 0);
  const paymentMode: PaymentMode = [
    "CASH",
    "UPI",
    "CARD",
    "SPLIT",
    "CREDIT",
  ].includes(String(body?.paymentMode ?? ""))
    ? (body.paymentMode as PaymentMode)
    : "CASH";
  const notes = String(body?.notes ?? "").trim() || null;

  const result = await prisma.$transaction(async (tx) => {
    const store = await tx.store.findUnique({
      where: { id: storeId },
      include: { messagingConfig: true },
    });
    if (!store) {
      throw new Error("STORE_NOT_FOUND");
    }
    if (
      store.subscriptionStatus === "EXPIRED" ||
      store.subscriptionStatus === "SUSPENDED"
    ) {
      throw new Error("SUBSCRIPTION_INACTIVE");
    }

    const productIds = rawItems
      .map((i) => (typeof i.productId === "string" ? i.productId.trim() : ""))
      .filter((id) => id && !id.startsWith("custom_") && !id.startsWith("voice_"));
    const dbProducts =
      productIds.length > 0
        ? await tx.product.findMany({
            where: { id: { in: productIds }, storeId, isActive: true },
          })
        : [];
    const productMap = new Map(dbProducts.map((p) => [p.id, p]));

    let rawSubtotal = 0;
    let totalLineTax = 0;

    const computedItems = rawItems.map((item) => {
      const pid = typeof item.productId === "string" ? item.productId.trim() : "";
      const product = pid ? productMap.get(pid) : undefined;
      const isLooseCustom =
        !product &&
        typeof item.productName === "string" &&
        item.productName.trim().length > 0 &&
        Number(item.unitPrice ?? 0) > 0;

      if (!product && !isLooseCustom) {
        throw new Error(`PRODUCT_NOT_FOUND:${pid || "unknown"}`);
      }

      const rawQty = Number(item.qty) || 1;
      const allowDec = product ? product.allowDecimalQty : true;
      const qty = allowDec
        ? Math.max(0.05, Number(rawQty.toFixed(3)))
        : Math.max(1, Math.floor(rawQty));

      if (product && !isEstimate) {
        const availableStock = Number(product.stockQty);
        if (!skipAutoMessaging && (availableStock <= 0 || qty > availableStock)) {
          throw new Error(
            `INSUFFICIENT_STOCK:${product.name} (${availableStock} ${product.unit} available)`
          );
        }
      }

      const discountPct = Math.min(
        100,
        Math.max(0, Number(item.discountPct ?? 0) || 0)
      );
      const unitPrice =
        typeof item.unitPrice === "number" && item.unitPrice > 0
          ? Number(item.unitPrice)
          : product
          ? Number(product.sellingPrice)
          : 0;
      const mrp = product ? Math.max(unitPrice, Number(product.mrp)) : unitPrice;
      const costPrice = product ? Number(product.costPrice) : 0;
      const requestedGst =
        item.gstRate !== undefined && item.gstRate !== null
          ? Math.min(28, Math.max(0, Number(item.gstRate) || 0))
          : null;
      const gstRate =
        requestedGst !== null
          ? requestedGst
          : store.gstEnabled && product
          ? Number(product.gstRate)
          : 0;

      const grossLine = unitPrice * qty;
      const discountedLine = grossLine * (1 - discountPct / 100);

      let lineTax = 0;
      let lineTotal = discountedLine;

      if (gstRate > 0) {
        if (store.taxInclusive) {
          lineTax = discountedLine - discountedLine / (1 + gstRate / 100);
          lineTotal = discountedLine;
        } else {
          lineTax = discountedLine * (gstRate / 100);
          lineTotal = discountedLine + lineTax;
        }
      }

      rawSubtotal += discountedLine;
      totalLineTax += lineTax;

      return {
        product: product ?? null,
        productName: product ? product.name : item.productName!.trim().slice(0, 120),
        barcode: product?.barcode ?? null,
        size: product?.size ?? null,
        color: product?.color ?? null,
        unit: product?.unit ?? (item.unit?.trim() || "pcs"),
        packSize: product?.packSize ?? null,
        hsnCode: product?.hsnCode ?? (item.hsnCode?.trim() || null),
        qty,
        costPrice,
        mrp,
        unitPrice,
        discountPct,
        gstRate,
        taxAmount: Number(lineTax.toFixed(2)),
        lineTotal: Number(lineTotal.toFixed(2)),
      };
    });

    const billDiscountAmount =
      discountType === "PERCENT"
        ? Math.min(
            rawSubtotal,
            (rawSubtotal * Math.min(100, discountValue)) / 100
          )
        : Math.min(rawSubtotal, discountValue);

    const discountRatio =
      rawSubtotal > 0 ? (rawSubtotal - billDiscountAmount) / rawSubtotal : 1;
    const adjustedTax = Number((totalLineTax * discountRatio).toFixed(2));

    const preRoundTotal =
      computedItems.reduce((sum, i) => sum + i.lineTotal, 0) -
      billDiscountAmount;

    const roundedTotal = Math.round(preRoundTotal);
    const roundOff = Number((roundedTotal - preRoundTotal).toFixed(2));
    const grandTotal = Math.max(0, roundedTotal);

    let cashPaid = 0;
    let upiPaid = 0;
    let cardPaid = 0;
    let paidAmount = grandTotal;
    let dueAmount = 0;
    let paymentStatus: PaymentStatus = "PAID";

    if (paymentMode === "CASH") {
      cashPaid = grandTotal;
    } else if (paymentMode === "UPI") {
      upiPaid = grandTotal;
    } else if (paymentMode === "CARD") {
      cardPaid = grandTotal;
    } else if (paymentMode === "SPLIT") {
      cashPaid = Math.max(0, Number(body?.cashPaid ?? 0) || 0);
      upiPaid = Math.max(0, Number(body?.upiPaid ?? 0) || 0);
      cardPaid = Math.max(0, Number(body?.cardPaid ?? 0) || 0);
      const sumSplit = Number((cashPaid + upiPaid + cardPaid).toFixed(2));
      paidAmount = Math.min(grandTotal, sumSplit);
      dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));
      paymentStatus =
        dueAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "DUE";
    } else if (paymentMode === "CREDIT") {
      const upfrontMethod = ["CASH", "UPI", "CARD"].includes(
        String(body?.upfrontMethod ?? "")
      )
        ? (body.upfrontMethod as "CASH" | "UPI" | "CARD")
        : "CASH";
      const requestedPaid = Math.min(
        grandTotal,
        Math.max(0, Number(body?.paidAmount ?? 0) || 0)
      );
      paidAmount = Number(requestedPaid.toFixed(2));
      dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));
      if (upfrontMethod === "CASH") cashPaid = paidAmount;
      else if (upfrontMethod === "UPI") upiPaid = paidAmount;
      else cardPaid = paidAmount;
      paymentStatus =
        dueAmount <= 0 ? "PAID" : paidAmount > 0 ? "PARTIAL" : "DUE";
    }

    if (!isEstimate && dueAmount > 0 && !customerPhone) {
      throw new Error("CUSTOMER_PHONE_REQUIRED_FOR_CREDIT");
    }

    const updatedStore = await tx.store.update({
      where: { id: storeId },
      data: { nextInvoiceNo: { increment: 1 } },
    });
    const seq = updatedStore.nextInvoiceNo - 1;
    const invoiceNo = isEstimate
      ? `EST-${String(seq).padStart(4, "0")}`
      : `${store.invoicePrefix}-${String(seq).padStart(4, "0")}`;

    const updatedProducts: typeof dbProducts = [];
    if (!isEstimate) {
      for (const item of computedItems) {
        if (!item.product) continue;
        const currentQty = Number(item.product.stockQty);
        const nextStock = Math.max(
          0,
          Number((currentQty - item.qty).toFixed(3))
        );
        const updatedProd = await tx.product.update({
          where: { id: item.product.id },
          data: { stockQty: nextStock },
        });
        updatedProducts.push(updatedProd);

        await tx.stockMovement.create({
          data: {
            storeId,
            productId: item.product.id,
            type: "SALE",
            qtyDelta: -item.qty,
            balanceAfter: nextStock,
            reference: invoiceNo,
            note: `Sold to ${customerName}`,
          },
        });
      }
    }

    let customerId: string | null = null;
    if (customerPhone) {
      const existingCustomer = await tx.customer.findUnique({
        where: { storeId_phone: { storeId, phone: customerPhone } },
      });

      const prevBalance = existingCustomer
        ? Number(existingCustomer.balanceDue)
        : 0;
      const newBalance = isEstimate
        ? prevBalance
        : Number((prevBalance + dueAmount).toFixed(2));

      const customer = await tx.customer.upsert({
        where: {
          storeId_phone: { storeId, phone: customerPhone },
        },
        update: {
          name: customerName !== "Walk-in Customer" ? customerName : undefined,
          ...(customerGstin ? { gstin: customerGstin } : {}),
          ...(!isEstimate
            ? {
                totalBilled: { increment: grandTotal },
                totalPaid: { increment: paidAmount },
                balanceDue: newBalance,
              }
            : {}),
        },
        create: {
          storeId,
          name: customerName,
          phone: customerPhone,
          gstin: customerGstin,
          totalBilled: isEstimate ? 0 : grandTotal,
          totalPaid: isEstimate ? 0 : paidAmount,
          balanceDue: isEstimate ? 0 : newBalance,
        },
      });
      customerId = customer.id;

      if (!isEstimate && (dueAmount > 0 || paymentMode === "CREDIT")) {
        const afterBillBalance = Number((prevBalance + grandTotal).toFixed(2));
        await tx.ledgerEntry.create({
          data: {
            storeId,
            customerId: customer.id,
            type: "DEBIT",
            amount: grandTotal,
            paymentMode,
            balanceAfter: afterBillBalance,
            note: `Invoice #${invoiceNo}`,
          },
        });

        if (paidAmount > 0) {
          await tx.ledgerEntry.create({
            data: {
              storeId,
              customerId: customer.id,
              type: "CREDIT",
              amount: paidAmount,
              paymentMode: cashPaid > 0 ? "CASH" : upiPaid > 0 ? "UPI" : "CARD",
              balanceAfter: newBalance,
              note: `Partial payment on #${invoiceNo}`,
            },
          });
        }
      }
    }

    const createdInvoice = await tx.invoice.create({
      data: {
        storeId,
        invoiceNo,
        cashierId: userId,
        customerId,
        customerName,
        customerPhone,
        customerGstin,
        docType,
        subtotal: Number(rawSubtotal.toFixed(2)),
        discountType,
        discountValue,
        discountAmount: Number(billDiscountAmount.toFixed(2)),
        taxAmount: adjustedTax,
        roundOff,
        grandTotal,
        paymentMode,
        paymentStatus: isEstimate ? "PAID" : paymentStatus,
        paidAmount: isEstimate ? 0 : paidAmount,
        dueAmount: isEstimate ? 0 : dueAmount,
        cashPaid: isEstimate ? 0 : cashPaid,
        upiPaid: isEstimate ? 0 : upiPaid,
        cardPaid: isEstimate ? 0 : cardPaid,
        status: "PAID",
        notes,
        items: {
          create: computedItems.map((i) => ({
            productId: i.product?.id ?? null,
            productName: i.productName,
            barcode: i.barcode,
            size: i.size,
            color: i.color,
            unit: i.unit,
            packSize: i.packSize,
            hsnCode: i.hsnCode,
            qty: i.qty,
            costPrice: i.costPrice,
            mrp: i.mrp,
            unitPrice: i.unitPrice,
            discountPct: i.discountPct,
            gstRate: i.gstRate,
            taxAmount: i.taxAmount,
            lineTotal: i.lineTotal,
          })),
        },
      },
      include: {
        items: true,
        cashier: { select: { name: true } },
        store: true,
      },
    });

    if (!isEstimate && customerId && (dueAmount > 0 || paymentMode === "CREDIT")) {
      await tx.ledgerEntry.updateMany({
        where: {
          storeId,
          customerId,
          invoiceId: null,
          note: { contains: invoiceNo },
        },
        data: { invoiceId: createdInvoice.id },
      });
    }

    return { createdInvoice, updatedProducts, store };
  });

  const msgCfg = result.store.messagingConfig;
  if (
    !isEstimate &&
    !skipAutoMessaging &&
    customerPhone &&
    msgCfg &&
    ((msgCfg.autoSendInvoiceWhatsapp && msgCfg.whatsappEnabled) ||
      (msgCfg.autoSendInvoiceSms && msgCfg.smsEnabled))
  ) {
    const msgText = formatInvoiceMessageText({
      storeName: result.store.name,
      storePhone: result.store.phone,
      upiId: result.store.upiId,
      invoiceNo: result.createdInvoice.invoiceNo,
      customerName: result.createdInvoice.customerName,
      grandTotal: Number(result.createdInvoice.grandTotal),
      paidAmount: Number(result.createdInvoice.paidAmount),
      dueAmount: Number(result.createdInvoice.dueAmount),
      itemCount: result.createdInvoice.items.length,
    });

    const jobs: Promise<unknown>[] = [];
    if (msgCfg.autoSendInvoiceWhatsapp && msgCfg.whatsappEnabled) {
      jobs.push(
        dispatchStoreMessage({
          storeId,
          channel: "WHATSAPP",
          recipientPhone: customerPhone,
          recipientName: customerName,
          purpose: "INVOICE",
          referenceNo: result.createdInvoice.invoiceNo,
          body: msgText,
        })
      );
    }
    if (msgCfg.autoSendInvoiceSms && msgCfg.smsEnabled) {
      jobs.push(
        dispatchStoreMessage({
          storeId,
          channel: "SMS",
          recipientPhone: customerPhone,
          recipientName: customerName,
          purpose: "INVOICE",
          referenceNo: result.createdInvoice.invoiceNo,
          body: msgText,
        })
      );
    }
    await Promise.allSettled(jobs);
  }

  return {
    invoice: serializeInvoice(result.createdInvoice),
    updatedProducts: result.updatedProducts.map(serializeProduct),
  };
}
