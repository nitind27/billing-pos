import { NextResponse } from "next/server";
import { DiscountType, PaymentMode, PaymentStatus } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeInvoice, serializeProduct } from "@/lib/serializers";
import {
  dispatchStoreMessage,
  formatInvoiceMessageText,
} from "@/lib/messaging";

interface CheckoutItemInput {
  productId: string;
  qty: number;
  discountPct?: number;
}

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
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      items: true,
      cashier: { select: { name: true } },
      store: true,
    },
  });

  return NextResponse.json({
    invoices: invoices.map(serializeInvoice),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const rawItems = Array.isArray(body?.items)
      ? (body.items as CheckoutItemInput[])
      : [];

    if (rawItems.length === 0) {
      return NextResponse.json(
        { error: "Add at least one item to generate a bill." },
        { status: 400 }
      );
    }

    const customerName =
      String(body?.customerName ?? "").trim() || "Walk-in Customer";
    const customerPhone = String(body?.customerPhone ?? "").trim() || null;
    const discountType: DiscountType =
      body?.discountType === "PERCENT" ? "PERCENT" : "FLAT";
    const discountValue = Math.max(0, Number(body?.discountValue ?? 0) || 0);
    const paymentMode: PaymentMode = [
      "CASH",
      "UPI",
      "CARD",
      "SPLIT",
      "CREDIT",
    ].includes(body?.paymentMode)
      ? body.paymentMode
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

      const productIds = rawItems.map((i) => i.productId);
      const dbProducts = await tx.product.findMany({
        where: { id: { in: productIds }, storeId, isActive: true },
      });
      const productMap = new Map(dbProducts.map((p) => [p.id, p]));

      let rawSubtotal = 0;
      let totalLineTax = 0;

      const computedItems = rawItems.map((item) => {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new Error(`PRODUCT_NOT_FOUND:${item.productId}`);
        }
        const rawQty = Number(item.qty) || 1;
        const qty = product.allowDecimalQty
          ? Math.max(0.05, Number(rawQty.toFixed(3)))
          : Math.max(1, Math.floor(rawQty));
        const discountPct = Math.min(
          100,
          Math.max(0, Number(item.discountPct ?? 0) || 0)
        );
        const unitPrice = Number(product.sellingPrice);
        const mrp = Number(product.mrp);
        const gstRate = store.gstEnabled ? Number(product.gstRate) : 0;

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
          product,
          qty,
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
          body?.upfrontMethod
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

      if (dueAmount > 0 && !customerPhone) {
        throw new Error("CUSTOMER_PHONE_REQUIRED_FOR_CREDIT");
      }

      // Atomic invoice number generation
      const updatedStore = await tx.store.update({
        where: { id: storeId },
        data: { nextInvoiceNo: { increment: 1 } },
      });
      const seq = updatedStore.nextInvoiceNo - 1;
      const invoiceNo = `${store.invoicePrefix}-${String(seq).padStart(4, "0")}`;

      // Decrement inventory stock & log StockMovements
      const updatedProducts: typeof dbProducts = [];
      for (const item of computedItems) {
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

      // Upsert Customer and update Credit / Udhar-Jama Ledger if phone provided
      let customerId: string | null = null;
      if (customerPhone) {
        const existingCustomer = await tx.customer.findUnique({
          where: { storeId_phone: { storeId, phone: customerPhone } },
        });

        const prevBalance = existingCustomer
          ? Number(existingCustomer.balanceDue)
          : 0;
        const newBalance = Number((prevBalance + dueAmount).toFixed(2));

        const customer = await tx.customer.upsert({
          where: {
            storeId_phone: { storeId, phone: customerPhone },
          },
          update: {
            name:
              customerName !== "Walk-in Customer" ? customerName : undefined,
            totalBilled: { increment: grandTotal },
            totalPaid: { increment: paidAmount },
            balanceDue: newBalance,
          },
          create: {
            storeId,
            name: customerName,
            phone: customerPhone,
            totalBilled: grandTotal,
            totalPaid: paidAmount,
            balanceDue: newBalance,
          },
        });
        customerId = customer.id;

        if (dueAmount > 0 || paymentMode === "CREDIT") {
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
          cashierId: session.userId,
          customerId,
          customerName,
          customerPhone,
          subtotal: Number(rawSubtotal.toFixed(2)),
          discountType,
          discountValue,
          discountAmount: Number(billDiscountAmount.toFixed(2)),
          taxAmount: adjustedTax,
          roundOff,
          grandTotal,
          paymentMode,
          paymentStatus,
          paidAmount,
          dueAmount,
          cashPaid,
          upiPaid,
          cardPaid,
          status: "PAID",
          notes,
          items: {
            create: computedItems.map((i) => ({
              productId: i.product.id,
              productName: i.product.name,
              barcode: i.product.barcode,
              size: i.product.size,
              color: i.product.color,
              unit: i.product.unit,
              packSize: i.product.packSize,
              hsnCode: i.product.hsnCode,
              qty: i.qty,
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

      // Link ledger entries to created invoiceId
      if (customerId && (dueAmount > 0 || paymentMode === "CREDIT")) {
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

    // Optional auto-send WhatsApp / SMS receipt when store enabled auto-send
    const msgCfg = result.store.messagingConfig;
    if (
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

    return NextResponse.json(
      {
        invoice: serializeInvoice(result.createdInvoice),
        updatedProducts: result.updatedProducts.map(serializeProduct),
      },
      { status: 201 }
    );
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "SUBSCRIPTION_INACTIVE"
    ) {
      return NextResponse.json(
        {
          error:
            "Your store subscription is expired or suspended. Contact Super Admin to renew.",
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
    console.error("Create invoice error:", error);
    return NextResponse.json(
      { error: "Failed to generate bill." },
      { status: 500 }
    );
  }
}
