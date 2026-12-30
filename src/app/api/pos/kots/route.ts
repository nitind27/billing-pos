import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeKitchenOrder } from "@/lib/serializers";
import { publishStoreEvent } from "@/lib/store-bus";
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
    const kotNo = `KOT-${String(Date.now()).slice(-6)}-${Math.floor(Math.random() * 90 + 10)}`;
    const rawTableId = typeof body?.tableId === "string" && body.tableId.trim() ? body.tableId.trim() : null;
    const rawTableName = typeof body?.tableName === "string" && body.tableName.trim() ? body.tableName.trim() : null;
    let tableId = rawTableId;
    let tableName = rawTableName;
    if (tableId || tableName) {
      const storeTables = await prisma.diningTable.findMany({
        where: { storeId },
        select: { id: true, tableName: true },
      });
      const matched = storeTables.find(
        (t) =>
          (tableId && t.id === tableId) ||
          (tableName && t.tableName.trim().toLowerCase() === tableName.trim().toLowerCase())
      );
      if (matched) {
        tableId = matched.id;
        tableName = matched.tableName;
      }
    }
    const orderType = String(body?.orderType ?? (tableId || tableName ? "DINE_IN" : "TAKEAWAY")).toUpperCase();
    const channel = String(body?.channel ?? "COUNTER").toUpperCase();
    const station = String(body?.station ?? "MAIN_KITCHEN").toUpperCase();

    const guestCount = Math.max(1, Number(body?.guestCount ?? 2) || 2);
    const rawNote = String(body?.notes ?? "").trim();
    const guestTag = `${guestCount} Guest${guestCount > 1 ? "s" : ""}`;
    const combinedNote = rawNote
      ? rawNote.includes("Guest")
        ? rawNote
        : `${guestTag} · ${rawNote}`
      : guestTag;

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
          notes: combinedNote,
          createdBy: session.name,
        },
      });

      if (tableId) {
        await tx.diningTable.updateMany({
          where: { id: tableId, storeId },
          data: {
            status: "OCCUPIED",
            currentKotId: kot.id,
            guestCount,
          },
        });
      }

      return kot;
    });

    publishStoreEvent({
      storeId,
      type: "order",
      action: "CREATED",
      title: `New ${created.channel} Order (${created.kotNo})`,
      summary: `${created.tableName || created.orderType} • ₹${Number(created.totalAmount).toFixed(0)}`,
      entityId: created.id,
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

    if (Array.isArray(body?.replaceItems)) {
      const nextList = (body.replaceItems as KitchenOrderItemDTO[]).map((i) => ({
        productId: i.productId ?? null,
        productName: String(i.productName ?? "Item"),
        unit: String(i.unit ?? "pcs"),
        qty: Math.max(0.05, Number(i.qty) || 1),
        unitPrice: Math.max(0, Number(i.unitPrice) || 0),
        gstRate: Math.min(28, Math.max(0, Number(i.gstRate) || 0)),
        station: i.station || existing.station,
        modifiers: Array.isArray(i.modifiers) ? i.modifiers : [],
      }));
      nextItemsJson = JSON.stringify(nextList);
      nextTotal = Number(nextList.reduce((s, i) => s + i.qty * i.unitPrice, 0).toFixed(2));
    } else if (Array.isArray(body?.appendItems) && body.appendItems.length > 0) {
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
          ...(typeof body?.customerName === "string" && body.customerName.trim()
            ? { customerName: body.customerName.trim() }
            : {}),
          ...(typeof body?.customerPhone === "string"
            ? { customerPhone: body.customerPhone.trim() || null }
            : {}),
          ...(typeof body?.notes === "string"
            ? { notes: body.notes.trim() || null }
            : {}),
        },
      });

      if (existing.tableId && nextStatus === "CANCELLED") {
        const remaining = await tx.kitchenOrder.findMany({
          where: {
            storeId,
            tableId: existing.tableId,
            invoiceId: null,
            status: { in: ["PREPARING", "READY", "SERVED"] },
            id: { not: id },
          },
          orderBy: { createdAt: "asc" },
          select: { id: true },
        });
        await tx.diningTable.updateMany({
          where: { id: existing.tableId, storeId },
          data:
            remaining.length > 0
              ? { status: "OCCUPIED", currentKotId: remaining[0].id }
              : { status: "VACANT", currentKotId: null, guestCount: 0 },
        });
      }

      return order;
    });

    publishStoreEvent({
      storeId,
      type: "order",
      action: "UPDATED",
      title: `Order ${updated.kotNo} ${updated.status}`,
      summary: `${updated.tableName || updated.channel} • ${updated.status}`,
      entityId: updated.id,
    });

    return NextResponse.json({ order: serializeKitchenOrder(updated) });
  } catch (err) {
    console.error("KOT update error:", err);
    return NextResponse.json({ error: "Failed to update KOT." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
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
      { error: "KOT / KDS module is disabled by Super Admin." },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing KOT id." }, { status: 400 });
  }
  const existing = await prisma.kitchenOrder.findFirst({ where: { id, storeId } });
  if (!existing) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }
  if (existing.invoiceId) {
    return NextResponse.json(
      { error: "Settled orders linked to an invoice cannot be deleted here." },
      { status: 400 }
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.kitchenOrder.delete({ where: { id } });
    if (existing.tableId) {
      const remaining = await tx.kitchenOrder.findMany({
        where: {
          storeId,
          tableId: existing.tableId,
          invoiceId: null,
          status: { in: ["PREPARING", "READY", "SERVED"] },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true },
      });
      await tx.diningTable.updateMany({
        where: { id: existing.tableId, storeId },
        data:
          remaining.length > 0
            ? { status: "OCCUPIED", currentKotId: remaining[0].id }
            : { status: "VACANT", currentKotId: null, guestCount: 0 },
      });
    }
  });

  publishStoreEvent({
    storeId,
    type: "order",
    action: "DELETED",
    title: `Order ${existing.kotNo} deleted`,
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
