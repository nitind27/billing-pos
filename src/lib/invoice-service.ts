import { DiscountType, PaymentMode, PaymentStatus } from "@prisma/client";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { invalidateStoreCache } from "@/lib/server-cache";
import { serializeInvoice, serializeProduct } from "@/lib/serializers";
import { parseProductModifiersAndMeta } from "@/lib/hsn-gst";
import { isServiceUnit } from "@/lib/categories";
import {
  dispatchStoreMessage,
  formatInvoiceMessageText,
} from "@/lib/messaging";

const WEIGHT_MEASURE_UNITS = new Set([
  "kg",
  "g",
  "gm",
  "ltr",
  "ml",
  "ft",
  "mtr",
]);

export interface CheckoutItemInput {
  productId?: string | null;
  productName?: string;
  unit?: string;
  hsnCode?: string;
  unitPrice?: number;
  gstRate?: number;
  gstType?: "INCLUSIVE" | "EXCLUSIVE" | "EXEMPT";
  qty: number;
  stockQtyDeduction?: number;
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
  if (rawItems.length > 300) {
    throw new Error("TOO_MANY_ITEMS");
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
  const rawNotes = String(body?.notes ?? "").trim() || null;
  const rawDueDate =
    typeof body?.dueDate === "string" && body.dueDate.trim()
      ? body.dueDate.trim()
      : null;
  const parsedDueDate =
    rawDueDate && !Number.isNaN(new Date(`${rawDueDate}T18:00:00`).getTime())
      ? new Date(`${rawDueDate}T18:00:00`)
      : null;
  const dueDateLabel = parsedDueDate
    ? parsedDueDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : null;
  const notes =
    dueDateLabel && paymentMode === "CREDIT"
      ? [rawNotes, `Udhar Due Date: ${dueDateLabel}`].filter(Boolean).join(" · ")
      : rawNotes;
  const orderType = String(body?.orderType ?? "COUNTER").trim().toUpperCase() || "COUNTER";
  const tableId = typeof body?.tableId === "string" ? body.tableId.trim() : null;
  const tableName = String(body?.tableName ?? "").trim() || null;
  const kotId = typeof body?.kotId === "string" ? body.kotId.trim() : null;
  const kotNo = String(body?.kotNo ?? "").trim() || null;
  const serviceCharge = Math.max(0, Number(body?.serviceCharge ?? 0) || 0);
  const packagingCharge = Math.max(0, Number(body?.packagingCharge ?? 0) || 0);
  const couponCode = String(body?.couponCode ?? "").trim().toUpperCase() || null;
  const requestedRedeemPoints = Math.max(0, Math.floor(Number(body?.loyaltyRedeemed ?? 0) || 0));

  const result = await prisma.$transaction(async (tx) => {
    const store = await tx.store.findUnique({
      where: { id: storeId },
      include: { messagingConfig: true, plan: true },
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

    const effectiveFeatures = await hydrateStoreCategoryFeatures(store);
    if (!isEstimate && paymentMode === "CREDIT" && !effectiveFeatures.enableCreditLedger) {
      throw new Error("CREDIT_DISABLED_FOR_STORE");
    }

    if (!isEstimate && store.plan && store.plan.maxBillsPerMonth > 0) {
      const monthStart = new Date();
      monthStart.setDate(1);
      monthStart.setHours(0, 0, 0, 0);
      const monthBills = await tx.invoice.count({
        where: {
          storeId,
          docType: "TAX_INVOICE",
          status: { not: "CANCELLED" },
          createdAt: { gte: monthStart },
        },
      });
      if (monthBills >= store.plan.maxBillsPerMonth) {
        throw new Error(
          `PLAN_BILL_LIMIT:${monthBills}/${store.plan.maxBillsPerMonth} (${store.plan.name})`
        );
      }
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
      const isServiceProduct = product ? isServiceUnit(product.unit) : false;
      const isMeasureUnit = product
        ? WEIGHT_MEASURE_UNITS.has(product.unit.trim().toLowerCase())
        : false;
      const allowDec = product
        ? product.allowDecimalQty || isMeasureUnit || isServiceProduct
        : true;
      const qty = allowDec
        ? Math.max(0.001, Number(rawQty.toFixed(3)))
        : Math.max(1, Math.floor(rawQty));

      const productMeta = product
        ? parseProductModifiersAndMeta(product.modifiersJson).meta
        : {};
      const piecesPerPack =
        productMeta.piecesPerPack && productMeta.piecesPerPack > 1
          ? productMeta.piecesPerPack
          : 0;
      const requestedStockDeduction = Number(item.stockQtyDeduction ?? 0);
      const stockDeduction =
        requestedStockDeduction > 0
          ? Number(requestedStockDeduction.toFixed(3))
          : qty;
      const isLooseFraction =
        piecesPerPack > 0 &&
        Math.abs(stockDeduction - qty) > 0.0001;

      if (product && !isEstimate && !isServiceProduct) {
        const availableStock = Number(product.stockQty);
        if (!skipAutoMessaging && (availableStock <= 0 || stockDeduction > availableStock)) {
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
        typeof item.unitPrice === "number" && item.unitPrice >= 0
          ? Number(item.unitPrice)
          : product
          ? Number(product.sellingPrice)
          : 0;
      const baseMrp = product
        ? isLooseFraction
          ? Number((Number(product.mrp) / piecesPerPack).toFixed(2))
          : Number(product.mrp)
        : unitPrice;
      const mrp = Math.max(unitPrice, baseMrp);
      const costPrice = product
        ? isLooseFraction
          ? Number((Number(product.costPrice) / piecesPerPack).toFixed(2))
          : Number(product.costPrice)
        : 0;
      const effGstType = item.gstType ?? productMeta.gstType;
      const requestedGst =
        item.gstRate !== undefined && item.gstRate !== null
          ? Math.min(28, Math.max(0, Number(item.gstRate) || 0))
          : null;
      const gstRate =
        effGstType === "EXEMPT"
          ? 0
          : requestedGst !== null
          ? requestedGst
          : store.gstEnabled && product
          ? Number(product.gstRate)
          : 0;

      const grossLine = unitPrice * qty;
      const discountedLine = grossLine * (1 - discountPct / 100);

      let lineTax = 0;
      let lineTotal = discountedLine;

      if (gstRate > 0) {
        const useInclusive =
          effGstType === "INCLUSIVE" ||
          (effGstType !== "EXCLUSIVE" && store.taxInclusive);
        if (useInclusive) {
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
        unit: item.unit?.trim() || product?.unit || "pcs",
        packSize: product?.packSize ?? null,
        hsnCode: product?.hsnCode ?? (item.hsnCode?.trim() || store.defaultHsn || null),
        qty,
        stockDeduction,
        costPrice,
        mrp,
        unitPrice,
        discountPct,
        gstRate,
        taxAmount: Number(lineTax.toFixed(2)),
        lineTotal: Number(lineTotal.toFixed(2)),
      };
    });

    let couponDiscount = 0;
    if (couponCode) {
      const coupon = await tx.coupon.findFirst({
        where: { storeId, code: couponCode, isActive: true },
      });
      if (coupon && rawSubtotal >= Number(coupon.minOrderAmount)) {
        const rawCoup =
          coupon.discountType === "PERCENT"
            ? (rawSubtotal * Number(coupon.discountValue)) / 100
            : Number(coupon.discountValue);
        const maxD = Number(coupon.maxDiscount);
        couponDiscount = maxD > 0 ? Math.min(rawCoup, maxD) : rawCoup;
        await tx.coupon.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
      }
    }

    let loyaltyRedeemed = 0;
    if (!isEstimate && customerPhone && requestedRedeemPoints > 0) {
      const custCheck = await tx.customer.findUnique({
        where: { storeId_phone: { storeId, phone: customerPhone } },
      });
      if (custCheck && custCheck.loyaltyPoints > 0) {
        loyaltyRedeemed = Math.min(requestedRedeemPoints, custCheck.loyaltyPoints, Math.floor(rawSubtotal));
      }
    }

    const baseDiscountAmount =
      discountType === "PERCENT"
        ? Math.min(
            rawSubtotal,
            (rawSubtotal * Math.min(100, discountValue)) / 100
          )
        : Math.min(rawSubtotal, discountValue);

    const billDiscountAmount = Math.min(
      rawSubtotal,
      baseDiscountAmount + couponDiscount + loyaltyRedeemed
    );

    const discountRatio =
      rawSubtotal > 0 ? (rawSubtotal - billDiscountAmount) / rawSubtotal : 1;
    const adjustedTax = Number((totalLineTax * discountRatio).toFixed(2));

    const preRoundTotal =
      computedItems.reduce((sum, i) => sum + i.lineTotal, 0) -
      billDiscountAmount +
      serviceCharge +
      packagingCharge;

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
      const soldQuantities = new Map<string, number>();
      for (const item of computedItems) {
        if (!item.product) continue;
        soldQuantities.set(
          item.product.id,
          (soldQuantities.get(item.product.id) ?? 0) + item.stockDeduction
        );
        if (isServiceUnit(item.product.unit)) {
          continue;
        }
        const currentQty = Number(item.product.stockQty);
        const nextStock = Math.max(
          0,
          Number((currentQty - item.stockDeduction).toFixed(3))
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
            qtyDelta: -item.stockDeduction,
            balanceAfter: nextStock,
            reference: invoiceNo,
            note: `Sold to ${customerName}`,
          },
        });
      }

      // Petpooja Recipe Auto-Deduction: deduct raw material ingredients per sold finished dish
      const soldIds = [...soldQuantities.keys()];
      if (soldIds.length > 0) {
        const recipeRows = await tx.recipeIngredient.findMany({
          where: { storeId, finishedProductId: { in: soldIds } },
        });
        const rawConsume = new Map<string, number>();
        for (const r of recipeRows) {
          const soldQty = soldQuantities.get(r.finishedProductId) ?? 0;
          if (soldQty > 0) {
            rawConsume.set(
              r.rawProductId,
              (rawConsume.get(r.rawProductId) ?? 0) + Number(r.rawQtyPerUnit) * soldQty
            );
          }
        }
        for (const [rawId, consumeQty] of rawConsume.entries()) {
          const rawProd = await tx.product.findFirst({
            where: { id: rawId, storeId, isActive: true },
          });
          if (!rawProd) continue;
          const nextRawStock = Math.max(
            0,
            Number((Number(rawProd.stockQty) - consumeQty).toFixed(3))
          );
          const updatedRaw = await tx.product.update({
            where: { id: rawProd.id },
            data: { stockQty: nextRawStock },
          });
          updatedProducts.push(updatedRaw);
          await tx.stockMovement.create({
            data: {
              storeId,
              productId: rawProd.id,
              type: "SALE",
              qtyDelta: -Number(consumeQty.toFixed(3)),
              balanceAfter: nextRawStock,
              reference: invoiceNo,
              note: `Recipe deduction for #${invoiceNo}`,
            },
          });
        }
      }
    }

    const loyaltyEarned = !isEstimate && customerPhone ? Math.floor(grandTotal / 100) : 0;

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
                visitCount: { increment: 1 },
                loyaltyPoints: {
                  increment: loyaltyEarned - loyaltyRedeemed,
                },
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
          visitCount: isEstimate ? 0 : 1,
          loyaltyPoints: isEstimate ? 0 : loyaltyEarned,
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
        orderType,
        tableName,
        kotNo,
        serviceCharge,
        packagingCharge,
        couponCode,
        loyaltyEarned,
        loyaltyRedeemed,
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

    if (!isEstimate && (kotId || tableId || tableName)) {
      if (kotId) {
        await tx.kitchenOrder.updateMany({
          where: { id: kotId, storeId },
          data: { status: "SERVED", invoiceId: createdInvoice.id },
        });
      } else if (kotNo) {
        await tx.kitchenOrder.updateMany({
          where: { kotNo, storeId, invoiceId: null },
          data: { status: "SERVED", invoiceId: createdInvoice.id },
        });
      }

      const storeTables = await tx.diningTable.findMany({
        where: { storeId },
        select: { id: true, tableName: true, currentKotId: true },
      });
      const linkedTables = storeTables.filter(
        (t) =>
          (kotId && t.currentKotId === kotId) ||
          (tableId && t.id === tableId) ||
          (tableName &&
            (t.tableName.trim().toLowerCase() === tableName.trim().toLowerCase() ||
              tableName
                .split("+")
                .map((s) => s.trim().toLowerCase())
                .includes(t.tableName.trim().toLowerCase())))
      );

      if (linkedTables.length > 0) {
        const openStoreKots = await tx.kitchenOrder.findMany({
          where: {
            storeId,
            invoiceId: null,
            status: { in: ["PREPARING", "READY", "SERVED"] },
            ...(kotId ? { id: { not: kotId } } : {}),
          },
          orderBy: { createdAt: "asc" },
          select: { id: true, tableId: true, tableName: true, notes: true },
        });
        for (const matchedTable of linkedTables) {
          const tLower = matchedTable.tableName.trim().toLowerCase();
          const remainingKots = openStoreKots.filter(
            (k) =>
              k.tableId === matchedTable.id ||
              (k.tableName && k.tableName.trim().toLowerCase() === tLower)
          );
          if (remainingKots.length > 0) {
            await tx.diningTable.updateMany({
              where: { id: matchedTable.id, storeId },
              data: { status: "OCCUPIED", currentKotId: remainingKots[0].id },
            });
          } else {
            await tx.diningTable.updateMany({
              where: { id: matchedTable.id, storeId },
              data: { status: "VACANT", currentKotId: null, guestCount: 0 },
            });
          }
        }
      }
    }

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

    if (!isEstimate && dueAmount > 0 && parsedDueDate) {
      await tx.storeReminder.create({
        data: {
          storeId,
          title: `Udhar Due: ${customerName} (₹${dueAmount.toFixed(2)})`,
          message: `Payment promise due on ${dueDateLabel} for Bill #${invoiceNo} (Total ₹${grandTotal}, Paid ₹${paidAmount}, Balance Due ₹${dueAmount.toFixed(2)}).`,
          type: "PAYMENT_DUE",
          dueAt: parsedDueDate,
          targetPhone: customerPhone,
          targetName: customerName,
          status: "PENDING",
          createdBy: "POS_CREDIT",
        },
      });
    }

    return { createdInvoice, updatedProducts, store };
  });

  invalidateStoreCache(storeId);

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
