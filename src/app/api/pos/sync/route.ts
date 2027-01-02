import { NextResponse } from "next/server";
import type { PaymentMode, StockMoveType } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { generateBarcodeValue } from "@/lib/format";
import { executeInvoiceCreation } from "@/lib/invoice-service";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { executeReturnExchange } from "@/lib/return-exchange-service";
import { invalidateStoreCache } from "@/lib/server-cache";
import { publishStoreEvent } from "@/lib/store-bus";
import {
  serializeInvoice,
  serializeProduct,
  serializeReturnExchange,
  serializeStore,
} from "@/lib/serializers";

interface QueuedSyncOperation {
  clientOpId: string;
  type:
    | "INVOICE_CREATE"
    | "PRODUCT_CREATE"
    | "STOCK_ADJUST"
    | "CUSTOMER_CREATE"
    | "LEDGER_PAYMENT"
    | "RETURN_EXCHANGE";
  createdAt?: string;
  payload: Record<string, unknown>;
}

/**
 * Shared full-store snapshot builder so both GET and POST /api/pos/sync return identical
 * state plus complete ID lists for accurate two-way deletion mirroring.
 */
async function buildStoreSyncSnapshot(storeId: string) {
  const [
    store,
    products,
    customers,
    invoices,
    allInvoiceIds,
    returns,
    allReturnIds,
    expenses,
    allExpenseIds,
    purchases,
    allPurchaseIds,
    recentSyncs,
  ] = await Promise.all([
    prisma.store.findUnique({
      where: { id: storeId },
      include: { plan: true },
    }),
    prisma.product.findMany({
      where: { storeId, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    }),
    prisma.customer.findMany({
      where: { storeId },
      orderBy: [{ balanceDue: "desc" }, { updatedAt: "desc" }],
      include: {
        _count: { select: { invoices: true, ledgerEntries: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
      take: 250,
      include: {
        items: true,
        cashier: { select: { name: true } },
      },
    }),
    prisma.invoice.findMany({
      where: { storeId },
      select: { id: true },
    }),
    prisma.returnExchange
      .findMany({
        where: { storeId },
        orderBy: { createdAt: "desc" },
        take: 100,
      })
      .catch(() => []),
    prisma.returnExchange
      .findMany({
        where: { storeId },
        select: { id: true },
      })
      .catch(() => []),
    prisma.expense
      .findMany({
        where: { storeId },
        orderBy: { spentAt: "desc" },
        take: 250,
      })
      .catch(() => []),
    prisma.expense
      .findMany({
        where: { storeId },
        select: { id: true },
      })
      .catch(() => []),
    prisma.purchase
      .findMany({
        where: { storeId },
        orderBy: { purchasedAt: "desc" },
        take: 150,
        include: { items: true },
      })
      .catch(() => []),
    prisma.purchase
      .findMany({
        where: { storeId },
        select: { id: true },
      })
      .catch(() => []),
    prisma.offlineSyncLog
      .findMany({
        where: { storeId },
        orderBy: { syncedAt: "desc" },
        take: 25,
      })
      .catch(() => []),
  ]);

  if (!store) return null;

  return {
    serverTime: new Date().toISOString(),
    store: serializeStore(store),
    products: products.map(serializeProduct),
    customers: customers.map((c) => ({
      id: c.id,
      partyType: c.partyType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER",
      name: c.name,
      phone: c.phone,
      gstin: c.gstin,
      address: c.address,
      creditLimit: Number(c.creditLimit ?? 0),
      isFixed: Boolean(c.isFixed),
      notes: c.notes,
      totalBilled: Number(c.totalBilled),
      totalPaid: Number(c.totalPaid),
      balanceDue: Number(c.balanceDue),
      updatedAt: c.updatedAt.toISOString(),
      _count: c._count,
    })),
    invoices: invoices.map(serializeInvoice),
    invoiceIds: allInvoiceIds.map((r) => r.id),
    returns: returns.map(serializeReturnExchange),
    returnIds: allReturnIds.map((r) => r.id),
    expenses: expenses.map((ex) => ({
      id: ex.id,
      storeId: ex.storeId,
      category: ex.category,
      title: ex.title,
      amount: Number(ex.amount),
      paymentMode: ex.paymentMode,
      note: ex.note,
      spentAt: ex.spentAt.toISOString(),
    })),
    expenseIds: allExpenseIds.map((r) => r.id),
    purchases: purchases.map((pu) => ({
      id: pu.id,
      storeId: pu.storeId,
      purchaseNo: pu.purchaseNo,
      supplierName: pu.supplierName,
      supplierPhone: pu.supplierPhone,
      supplierGstin: pu.supplierGstin,
      subtotal: Number(pu.subtotal),
      taxAmount: Number(pu.taxAmount),
      grandTotal: Number(pu.grandTotal),
      paidAmount: Number(pu.paidAmount),
      dueAmount: Number(pu.dueAmount),
      paymentMode: pu.paymentMode,
      notes: pu.notes,
      purchasedAt: pu.purchasedAt.toISOString(),
      items: pu.items.map((it) => ({
        id: it.id,
        productId: it.productId,
        productName: it.productName,
        barcode: it.barcode,
        unit: it.unit,
        qty: Number(it.qty),
        costPrice: Number(it.costPrice),
        gstRate: Number(it.gstRate),
        taxAmount: Number(it.taxAmount),
        lineTotal: Number(it.lineTotal),
      })),
    })),
    purchaseIds: allPurchaseIds.map((r) => r.id),
    recentSyncs: recentSyncs.map((s) => ({
      clientOpId: s.clientOpId,
      opType: s.opType,
      status: s.status,
      resultId: s.resultId,
      errorMsg: s.errorMsg,
      syncedAt: s.syncedAt.toISOString(),
    })),
  };
}

/**
 * GET /api/pos/sync
 * Downloads a full store snapshot (store profile, active products, customers, invoices,
 * returns, expenses, purchases & complete ID sets) for local caching & deletion sync.
 */
export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const snapshot = await buildStoreSyncSnapshot(storeId);
  if (!snapshot) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, ...snapshot });
}

/**
 * POST /api/pos/sync
 * Idempotently replays queued offline POS operations when scheduled cron fires or internet returns.
 */
export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();

  const body = await request.json().catch(() => ({}));
  const operations = Array.isArray(body?.operations)
    ? (body.operations as QueuedSyncOperation[])
    : [];

  const syncedIds: string[] = [];
  const skippedDuplicates: string[] = [];
  const failed: Array<{ clientOpId: string; error: string }> = [];
  const tempProductIdMap = new Map<string, string>();
  const tempCustomerIdMap = new Map<string, string>();
  const tempInvoiceIdMap = new Map<string, string>();

  for (const op of operations) {
    const clientOpId = String(op?.clientOpId ?? "").trim();
    if (!clientOpId) continue;

    // Idempotency check so cron/retry never double-posts a bill or stock delta
    const existingLog = await prisma.offlineSyncLog
      .findUnique({ where: { clientOpId } })
      .catch(() => null);
    if (existingLog) {
      skippedDuplicates.push(clientOpId);
      syncedIds.push(clientOpId);
      continue;
    }

    try {
      let resultId: string | null = null;
      const payload = op.payload || {};

      if (op.type === "PRODUCT_CREATE") {
        const name = String(payload.name ?? "").trim();
        const barcode =
          String(payload.barcode ?? "").trim() || generateBarcodeValue("890");
        const sellingPrice = Math.max(0, Number(payload.sellingPrice ?? 0) || 0);
        const mrp = Math.max(
          sellingPrice,
          Number(payload.mrp ?? sellingPrice) || 0
        );
        const sku =
          String(payload.sku ?? "").trim().toUpperCase() ||
          `SKU-${barcode.slice(-6)}`;
        const stockQty = Math.max(
          0,
          Number(Number(payload.stockQty ?? 0).toFixed(3)) || 0
        );

        const existingProd = await prisma.product.findFirst({
          where: { storeId, OR: [{ barcode }, { sku }] },
        });

        const product = existingProd
          ? existingProd
          : await prisma.product.create({
              data: {
                storeId,
                name: name || `Product ${barcode}`,
                sku,
                barcode,
                category: String(payload.category ?? "General").trim() || "General",
                brand: String(payload.brand ?? "").trim() || null,
                packSize: String(payload.packSize ?? "").trim() || null,
                size: String(payload.size ?? "").trim() || null,
                unit: String(payload.unit ?? "pcs").trim() || "pcs",
                allowDecimalQty: Boolean(payload.allowDecimalQty),
                costPrice: Math.max(0, Number(payload.costPrice ?? 0) || 0),
                mrp,
                sellingPrice: sellingPrice > 0 ? sellingPrice : 1,
                gstRate: Math.max(0, Number(payload.gstRate ?? 5) || 0),
                stockQty,
                lowStockAt: Math.max(0, Number(payload.lowStockAt ?? 5) || 5),
                imageUrl:
                  typeof payload.imageUrl === "string" && payload.imageUrl.trim()
                    ? payload.imageUrl.trim().slice(0, 1000)
                    : null,
                isActive: true,
              },
            });

        resultId = product.id;
        const localId = String(payload.localId ?? "").trim();
        if (localId) tempProductIdMap.set(localId, product.id);
      } else if (op.type === "STOCK_ADJUST") {
        const rawPid = String(payload.productId ?? "").trim();
        const productId = tempProductIdMap.get(rawPid) ?? rawPid;
        const rawDelta = Number(payload.qtyDelta ?? 0);
        const type: StockMoveType = ["INWARD", "ADJUSTMENT", "RETURN"].includes(
          String(payload.type ?? "")
        )
          ? (payload.type as StockMoveType)
          : "ADJUSTMENT";

        const updated = await prisma.$transaction(async (tx) => {
          const current = await tx.product.findFirst({
            where: { id: productId, storeId },
          });
          if (!current) throw new Error("PRODUCT_NOT_FOUND");
          const prevQty = Number(current.stockQty);
          const nextQty = Math.max(
            0,
            Number((prevQty + rawDelta).toFixed(3))
          );
          const prod = await tx.product.update({
            where: { id: current.id },
            data: { stockQty: nextQty },
          });
          await tx.stockMovement.create({
            data: {
              storeId,
              productId: current.id,
              type,
              qtyDelta: Number((nextQty - prevQty).toFixed(3)),
              balanceAfter: nextQty,
              reference: String(payload.reference ?? "Offline Sync"),
              note:
                String(payload.note ?? "").trim() || "Synced from offline queue",
            },
          });
          return prod;
        });
        resultId = updated.id;
      } else if (op.type === "CUSTOMER_CREATE") {
        const name = String(payload.name ?? "").trim() || "Customer";
        const phone = String(payload.phone ?? "").trim();
        if (!phone) throw new Error("CUSTOMER_PHONE_REQUIRED");
        const openingDue = Math.max(0, Number(payload.openingDue ?? 0) || 0);
        const cust = await prisma.customer.upsert({
          where: { storeId_phone: { storeId, phone } },
          update: { name },
          create: {
            storeId,
            name,
            phone,
            address: String(payload.address ?? "").trim() || null,
            totalBilled: openingDue,
            balanceDue: openingDue,
          },
        });
        resultId = cust.id;
        const localId = String(payload.localId ?? "").trim();
        if (localId) tempCustomerIdMap.set(localId, cust.id);
      } else if (op.type === "LEDGER_PAYMENT") {
        const rawCid = String(payload.customerId ?? "").trim();
        const customerId = tempCustomerIdMap.get(rawCid) ?? rawCid;
        const amount = Math.max(0, Number(payload.amount ?? 0) || 0);
        const mode: PaymentMode = ["CASH", "UPI", "CARD"].includes(
          String(payload.paymentMode ?? "")
        )
          ? (payload.paymentMode as PaymentMode)
          : "CASH";
        if (amount <= 0) throw new Error("INVALID_PAYMENT_AMOUNT");

        await prisma.$transaction(async (tx) => {
          const customer = await tx.customer.findFirst({
            where: { id: customerId, storeId },
          });
          if (!customer) throw new Error("CUSTOMER_NOT_FOUND");
          const currentDue = Number(customer.balanceDue);
          const nextBal = Number(Math.max(0, currentDue - amount).toFixed(2));
          await tx.customer.update({
            where: { id: customer.id },
            data: {
              totalPaid: { increment: amount },
              balanceDue: nextBal,
            },
          });
          await tx.ledgerEntry.create({
            data: {
              storeId,
              customerId: customer.id,
              type: "CREDIT",
              amount,
              paymentMode: mode,
              balanceAfter: nextBal,
              note:
                String(payload.note ?? "").trim() ||
                "Collected offline (auto-synced)",
            },
          });
        });
        resultId = customerId;
      } else if (op.type === "INVOICE_CREATE") {
        const rawItems = Array.isArray(payload.items) ? payload.items : [];
        const mappedItems = rawItems.map((it) => {
          const row = it as Record<string, unknown>;
          const rawPid = String(row.productId ?? "");
          return {
            ...row,
            productId: tempProductIdMap.get(rawPid) ?? rawPid,
          };
        });
        const offlineNotePrefix = payload.offlineInvoiceNo
          ? `[Offline #${payload.offlineInvoiceNo}] `
          : "";
        const mergedNotes =
          `${offlineNotePrefix}${String(payload.notes ?? "").trim()}`.trim() ||
          null;

        const created = await executeInvoiceCreation({
          storeId,
          userId: session.userId,
          skipAutoMessaging: true,
          body: {
            ...payload,
            notes: mergedNotes,
            items: mappedItems,
          },
        });
        resultId = created.invoice.id;
        const offInvId = String(payload.localId ?? "").trim();
        if (offInvId) tempInvoiceIdMap.set(offInvId, created.invoice.id);
        const offInvNo = String(payload.offlineInvoiceNo ?? "").trim();
        if (offInvNo) tempInvoiceIdMap.set(offInvNo, created.invoice.id);
      } else if (op.type === "RETURN_EXCHANGE") {
        const rawInvId = String(payload.originalInvoiceId ?? "").trim();
        const rawInvNo = String(payload.originalInvoiceNo ?? "").trim();
        const mappedInvId =
          tempInvoiceIdMap.get(rawInvId) ??
          tempInvoiceIdMap.get(rawInvNo) ??
          (rawInvId || null);
        const mappedRet = Array.isArray(payload.returnedItems)
          ? payload.returnedItems.map((r) => {
              const row = r as Record<string, unknown>;
              const pid = String(row.productId ?? "");
              return { ...row, productId: tempProductIdMap.get(pid) ?? pid };
            })
          : [];
        const mappedEx = Array.isArray(payload.exchangedItems)
          ? payload.exchangedItems.map((e) => {
              const row = e as Record<string, unknown>;
              const pid = String(row.productId ?? "");
              return { ...row, productId: tempProductIdMap.get(pid) ?? pid };
            })
          : [];
        const res = await executeReturnExchange({
          storeId,
          cashierName: session.name,
          body: {
            ...payload,
            originalInvoiceId: mappedInvId,
            returnedItems: mappedRet,
            exchangedItems: mappedEx,
          },
        });
        resultId = res.returnRecord.id;
      } else {
        throw new Error(`UNSUPPORTED_OP:${op.type}`);
      }

      await prisma.offlineSyncLog.create({
        data: {
          storeId,
          clientOpId,
          opType: op.type,
          status: "SYNCED",
          resultId,
        },
      });
      syncedIds.push(clientOpId);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Sync failed";
      failed.push({ clientOpId, error: msg });
    }
  }

  // Return fresh snapshot so client cache matches server immediately after sync
  if (syncedIds.length > 0) {
    invalidateStoreCache(storeId);
    publishStoreEvent({
      storeId,
      type: "sync",
      action: "SYNCED",
      title: `${syncedIds.length} offline change(s) synced`,
    });
  }
  const snapshot = await buildStoreSyncSnapshot(storeId);
  if (!snapshot) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  return NextResponse.json({
    ok: failed.length === 0,
    syncedIds,
    skippedDuplicates,
    failed,
    ...snapshot,
  });
}
