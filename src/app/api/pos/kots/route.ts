import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeKitchenOrder } from "@/lib/serializers";
import type { KitchenOrderItemDTO } from "@/types/pos";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(
    storeId,
    (f) => Boolean(f.enableTablesKot || f.enableKdsKitchen || f.enableOnlineOrders)
  );
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "KOT / KDS / Online Orders module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status")?.trim();
  const channel = searchParams.get("channel")?.trim();

  const orders = await prisma.kitchenOrder.findMany({
    where: {
      storeId,
      ...(status && status !== "ALL" ? { status } : {}),
      ...(channel && channel !== "ALL" ? { channel } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  return NextResponse.json({ orders: orders.map(serializeKitchenOrder) });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(
    storeId,
    (f) => Boolean(f.enableTablesKot || f.enableKdsKitchen || f.enableOnlineOrders)
  );
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "KOT / KDS / Online Orders module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const rawItems = Array.isArray(body?.items)
      ? (body.items as KitchenOrderItemDTO[])
      : [];
    if (rawItems.length === 0) {
      return NextResponse.json({ error: "At least one item is required for KOT." }, { status: 400 });
    }

    const items: KitchenOrderItemDTO[] = rawItems.map((i) => ({
      productId: i.productId ?? null,
      productName: String(i.productName ?? "Item").trim(),
      unit: String(i.unit ?? "pcs").trim(),
      qty: Math.max(0.05, Number(i.qty) || 1),
      unitPrice: Math.max(0, Number(i.unitPrice) || 0),
      gstRate: Math.min(28, Math.max(0, Number(i.gstRate) || 0)),
      station: i.station || String(body?.station ?? "MAIN_KITCHEN"),
      modifiers: Array.isArray(i.modifiers) ? i.modifiers : [],
      note: i.note ? String(i.note) : undefined,
    }));

    const subtotal = Number(
      items.reduce((s, i) => s + i.qty * i.unitPrice, 0).toFixed(2)
    );
    const kotNo = `KOT-${String(Date.now()).slice(-6)}`;
    const tableId = typeof body?.tableId === "string" && body.tableId.trim() ? body.tableId.trim() : null;
    const tableName = typeof body?.tableName === "string" && body.tableName.trim() ? body.tableName.trim() : null;
    const orderType = String(body?.orderType ?? (tableId ? "DINE_IN" : "TAKEAWAY")).toUpperCase();
    const channel = String(body?.channel ?? "COUNTER").toUpperCase();
    const station = String(body?.station ?? "MAIN_KITCHEN").toUpperCase();

    const created = await prisma.$transaction(async (tx) => {
      const kot = await tx.kitchenOrder.create({
        data: {
          storeId,
          kotNo,
          tableId,
          tableName,
          orderType,
          channel,
          station,
          status: "PREPARING",
          customerName: String(body?.customerName ?? "").trim() || (tableName ? `Table ${tableName}` : "Guest"),
          customerPhone: String(body?.customerPhone ?? "").trim() || null,
          deliveryAddress: String(body?.deliveryAddress ?? "").trim() || null,
          itemsJson: JSON.stringify(items),
          subtotal,
          totalAmount: subtotal,
          notes: String(body?.notes ?? "").trim() || null,
          createdBy: session.name,
        },
      });

      if (tableId) {
        await tx.diningTable.updateMany({
          where: { id: tableId, storeId },
          data: {
            status: "OCCUPIED",
            currentKotId: kot.id,
            guestCount: Math.max(1, Number(body?.guestCount ?? 2) || 2),
          },
        });
      }

      return kot;
    });

    return NextResponse.json({ order: serializeKitchenOrder(created) }, { status: 201 });
  } catch (err) {
    console.error("KOT create error:", err);
    return NextResponse.json({ error: "Failed to fire KOT." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(
    storeId,
    (f) => Boolean(f.enableTablesKot || f.enableKdsKitchen || f.enableOnlineOrders)
  );
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "KOT / KDS / Online Orders module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const id = String(body?.id ?? "");
    if (!id) {
      return NextResponse.json({ error: "Missing order id." }, { status: 400 });
    }

    const existing = await prisma.kitchenOrder.findFirst({ where: { id, storeId } });
    if (!existing) {
      return NextResponse.json({ error: "KOT not found." }, { status: 404 });
    }

    const nextStatus =
      typeof body?.status === "string"
        ? body.status.toUpperCase()
        : existing.status;

    let nextItemsJson = existing.itemsJson;
    let nextTotal = Number(existing.totalAmount);

    if (Array.isArray(body?.appendItems) && body.appendItems.length > 0) {
      const current: KitchenOrderItemDTO[] = JSON.parse(existing.itemsJson);
      const added = (body.appendItems as KitchenOrderItemDTO[]).map((i) => ({
        productId: i.productId ?? null,
        productName: String(i.productName ?? "Item"),
        unit: String(i.unit ?? "pcs"),
        qty: Math.max(0.05, Number(i.qty) || 1),
        unitPrice: Math.max(0, Number(i.unitPrice) || 0),
        gstRate: Math.min(28, Math.max(0, Number(i.gstRate) || 0)),
        station: i.station || existing.station,
        modifiers: Array.isArray(i.modifiers) ? i.modifiers : [],
      }));
      const merged = [...current, ...added];
      nextItemsJson = JSON.stringify(merged);
      nextTotal = Number(merged.reduce((s, i) => s + i.qty * i.unitPrice, 0).toFixed(2));
    }

    const updated = await prisma.$transaction(async (tx) => {
      const order = await tx.kitchenOrder.update({
        where: { id },
        data: {
          status: nextStatus,
          itemsJson: nextItemsJson,
          subtotal: nextTotal,
          totalAmount: nextTotal,
          ...(nextStatus === "PREPARING" ? {} : {}),
        },
      });

      if (existing.tableId && nextStatus === "CANCELLED") {
        await tx.diningTable.updateMany({
          where: { id: existing.tableId, storeId },
          data: { status: "VACANT", currentKotId: null, guestCount: 0 },
        });
      }

      return order;
    });

    return NextResponse.json({ order: serializeKitchenOrder(updated) });
  } catch (err) {
    console.error("KOT update error:", err);
    return NextResponse.json({ error: "Failed to update KOT." }, { status: 500 });
  }
}
