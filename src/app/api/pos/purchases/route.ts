import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession, isManagerOrOwner } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { invalidateStoreCache } from "@/lib/server-cache";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enablePurchases));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Purchases module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }

  const purchases = await prisma.purchase.findMany({
    where: { storeId },
    orderBy: { purchasedAt: "desc" },
    take: 80,
    include: { items: true },
  });

  return NextResponse.json({
    purchases: purchases.map((p) => ({
      id: p.id,
      storeId: p.storeId,
      purchaseNo: p.purchaseNo,
      supplierId: p.supplierId,
      supplierName: p.supplierName,
      supplierPhone: p.supplierPhone,
      supplierGstin: p.supplierGstin,
      subtotal: Number(p.subtotal),
      taxAmount: Number(p.taxAmount),
      grandTotal: Number(p.grandTotal),
      paidAmount: Number(p.paidAmount),
      dueAmount: Number(p.dueAmount),
      paymentMode: p.paymentMode,
      notes: p.notes,
      purchasedAt: p.purchasedAt.toISOString(),
      createdAt: p.createdAt.toISOString(),
      items: p.items.map((it) => ({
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
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enablePurchases));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Purchases module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }
  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only manager or owner can record supplier purchases." },
      { status: 403 }
    );
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const supplierName = String(body?.supplierName ?? "").trim();
    const supplierPhone = String(body?.supplierPhone ?? "").trim() || null;
    const supplierGstin =
      String(body?.supplierGstin ?? "").trim().toUpperCase() || null;
    const rawItems = Array.isArray(body?.items)
      ? (body.items as Array<{
          productId?: string;
          productName?: string;
          barcode?: string;
          unit?: string;
          qty: number;
          costPrice: number;
          gstRate?: number;
        }>)
      : [];

    if (!supplierName || rawItems.length === 0) {
      return NextResponse.json(
        { error: "Supplier name and at least one purchase item are required." },
        { status: 400 }
      );
    }

    const paymentMode = ["CASH", "UPI", "CARD", "CREDIT"].includes(
      String(body?.paymentMode ?? "")
    )
      ? String(body.paymentMode)
      : "CASH";

    const result = await prisma.$transaction(async (tx) => {
      let subtotal = 0;
      let taxAmount = 0;
      const lines = rawItems.map((it) => {
        const qty = Math.max(0.05, Number(it.qty) || 1);
        const costPrice = Math.max(0, Number(it.costPrice) || 0);
        const gstRate = Math.min(28, Math.max(0, Number(it.gstRate ?? 0) || 0));
        const base = qty * costPrice;
        const tax = (base * gstRate) / 100;
        subtotal += base;
        taxAmount += tax;
        return {
          productId: it.productId || null,
          productName: String(it.productName ?? "Item").trim(),
          barcode: it.barcode || null,
          unit: it.unit || "pcs",
          qty,
          costPrice,
          gstRate,
          taxAmount: Number(tax.toFixed(2)),
          lineTotal: Number((base + tax).toFixed(2)),
        };
      });

      const grandTotal = Number((subtotal + taxAmount).toFixed(2));
      const paidAmount =
        paymentMode === "CREDIT"
          ? Math.min(grandTotal, Math.max(0, Number(body?.paidAmount ?? 0) || 0))
          : grandTotal;
      const dueAmount = Number(Math.max(0, grandTotal - paidAmount).toFixed(2));

      const count = await tx.purchase.count({ where: { storeId } });
      const purchaseNo =
        String(body?.purchaseNo ?? "").trim() ||
        `PUR-${String(count + 1).padStart(4, "0")}`;

      let supplierId: string | null = null;
      if (supplierPhone) {
        const sup = await tx.customer.upsert({
          where: { storeId_phone: { storeId, phone: supplierPhone } },
          update: {
            partyType: "SUPPLIER",
            name: supplierName,
            ...(supplierGstin ? { gstin: supplierGstin } : {}),
            totalBilled: { increment: grandTotal },
            totalPaid: { increment: paidAmount },
            balanceDue: { increment: dueAmount },
          },
          create: {
            storeId,
            partyType: "SUPPLIER",
            name: supplierName,
            phone: supplierPhone,
            gstin: supplierGstin,
            isFixed: true,
            totalBilled: grandTotal,
            totalPaid: paidAmount,
            balanceDue: dueAmount,
          },
        });
        supplierId = sup.id;
      }

      for (const l of lines) {
        if (!l.productId) continue;
        const prod = await tx.product.findFirst({
          where: { id: l.productId, storeId },
        });
        if (!prod) continue;
        const nextStock = Number((Number(prod.stockQty) + l.qty).toFixed(3));
        await tx.product.update({
          where: { id: prod.id },
          data: {
            stockQty: nextStock,
            ...(l.costPrice > 0 ? { costPrice: l.costPrice } : {}),
          },
        });
        await tx.stockMovement.create({
          data: {
            storeId,
            productId: prod.id,
            type: "INWARD",
            qtyDelta: l.qty,
            balanceAfter: nextStock,
            reference: purchaseNo,
            note: `Purchase from ${supplierName}`,
          },
        });
      }

      const created = await tx.purchase.create({
        data: {
          storeId,
          purchaseNo,
          supplierId,
          supplierName,
          supplierPhone,
          supplierGstin,
          subtotal: Number(subtotal.toFixed(2)),
          taxAmount: Number(taxAmount.toFixed(2)),
          grandTotal,
          paidAmount,
          dueAmount,
          paymentMode,
          notes: String(body?.notes ?? "").trim() || null,
          items: { create: lines },
        },
        include: { items: true },
      });

      return created;
    });

    invalidateStoreCache(storeId);

    return NextResponse.json(
      {
        purchase: {
          ...result,
          subtotal: Number(result.subtotal),
          taxAmount: Number(result.taxAmount),
          grandTotal: Number(result.grandTotal),
          paidAmount: Number(result.paidAmount),
          dueAmount: Number(result.dueAmount),
          purchasedAt: result.purchasedAt.toISOString(),
          createdAt: result.createdAt.toISOString(),
          items: result.items.map((it) => ({
            ...it,
            qty: Number(it.qty),
            costPrice: Number(it.costPrice),
            gstRate: Number(it.gstRate),
            taxAmount: Number(it.taxAmount),
            lineTotal: Number(it.lineTotal),
          })),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create purchase error:", error);
    return NextResponse.json(
      { error: "Failed to save purchase bill." },
      { status: 500 }
    );
  }
}
