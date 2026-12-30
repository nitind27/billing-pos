import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { parseGuestCountFromNotes, serializeKitchenOrder } from "@/lib/serializers";
import { publishStoreEvent } from "@/lib/store-bus";
import type { KitchenOrderItemDTO } from "@/types/pos";

function buildKitchenMenuSummary(
  label: string,
  items: KitchenOrderItemDTO[]
): string {
  const itemText = items
    .slice(0, 6)
    .map((i) => `${Number(i.qty)}× ${i.productName}`)
    .join(", ");
  const extra = items.length > 6 ? ` +${items.length - 6} more` : "";
  return `${label} • ${itemText}${extra}`;
}

function getOrderCreatedTargetRoles(actorRole: string): string[] {
  const r = actorRole.toUpperCase();
  if (r === "WAITER") {
    return ["CASHIER", "CHEF", "STORE_OWNER", "MANAGER"];
  }
  // Cashier / Manager / Owner creating order notifies Kitchen (CHEF) only, NEVER Waiter
  return ["CHEF"];
}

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

  const isChef = session.role === "CHEF";
  const serialized = orders.map((o) => {
    const dto = serializeKitchenOrder(o);
    if (!isChef) return dto;
    return {
      ...dto,
      subtotal: 0,
      totalAmount: 0,
      items: dto.items.map((it) => ({ ...it, unitPrice: 0 })),
    };
  });

  return NextResponse.json({ orders: serialized });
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
    const requestedMergedIds = Array.isArray(body?.mergedTableIds)
      ? Array.from(new Set(body.mergedTableIds.map((x: unknown) => String(x ?? "").trim()).filter(Boolean)))
      : [];

    const guestCount = Math.max(1, Math.round(Number(body?.guestCount ?? 2) || 2));

    let tableId = rawTableId;
    let tableName = rawTableName;
    let allTableIds: string[] = [];
    let primaryCapacity = 0;

    if (tableId || tableName) {
      const storeTables = await prisma.diningTable.findMany({
        where: { storeId },
        select: { id: true, tableName: true, capacity: true, status: true, currentKotId: true },
      });
      const matched = storeTables.find(
        (t) =>
          (tableId && t.id === tableId) ||
          (tableName && t.tableName.trim().toLowerCase() === tableName.trim().toLowerCase())
      );
      if (matched) {
        tableId = matched.id;
        primaryCapacity = matched.capacity;
        const extraTables = requestedMergedIds
          .filter((mid) => mid !== matched.id)
          .map((mid) => storeTables.find((t) => t.id === mid))
          .filter((t): t is NonNullable<typeof t> => Boolean(t));

        const openTableKots = await prisma.kitchenOrder.findMany({
          where: {
            storeId,
            invoiceId: null,
            status: { in: ["PREPARING", "READY", "SERVED"] },
          },
          select: { id: true, tableId: true, tableName: true, notes: true },
        });

        for (const extra of extraTables) {
          const extraHasOpen =
            extra.status !== "VACANT" ||
            openTableKots.some(
              (k) =>
                k.tableId === extra.id ||
                k.id === extra.currentKotId ||
                (k.tableName && k.tableName.trim().toLowerCase() === extra.tableName.trim().toLowerCase())
            );
          if (extraHasOpen) {
            return NextResponse.json(
              { error: `Table ${extra.tableName} already has active guests and cannot be merged.` },
              { status: 400 }
            );
          }
        }

        const primaryLower = matched.tableName.trim().toLowerCase();
        const primaryOpenKots = openTableKots.filter(
          (k) =>
            k.tableId === matched.id ||
            k.id === matched.currentKotId ||
            (k.tableName && k.tableName.trim().toLowerCase() === primaryLower)
        );
        const alreadySeated = primaryOpenKots.reduce(
          (sum, k) => sum + (parseGuestCountFromNotes(k.notes) ?? 1),
          0
        );
        const mergedCap = extraTables.reduce((s, t) => s + t.capacity, 0);
        const effectiveCapacity = primaryCapacity + mergedCap;
        const remainingSeats = Math.max(0, effectiveCapacity - alreadySeated);

        if (guestCount > remainingSeats) {
          return NextResponse.json(
            {
              error: `Seat limit exceeded: ${matched.tableName}${
                extraTables.length > 0
                  ? ` + ${extraTables.map((t) => t.tableName).join(" + ")}`
                  : ""
              } has only ${remainingSeats} seat(s) available (Total capacity ${effectiveCapacity}, already seated ${alreadySeated}).`,
            },
            { status: 400 }
          );
        }

        const combinedTables = [matched, ...extraTables];
        allTableIds = combinedTables.map((t) => t.id);
        tableName = combinedTables.map((t) => t.tableName).join(" + ");
      }
    }
    const orderType = String(body?.orderType ?? (tableId || tableName ? "DINE_IN" : "TAKEAWAY")).toUpperCase();
    const channel = String(body?.channel ?? "COUNTER").toUpperCase();
    const station = String(body?.station ?? "MAIN_KITCHEN").toUpperCase();

    const rawNote = String(body?.notes ?? "").trim();
    const guestTag = `${guestCount} Guest${guestCount > 1 ? "s" : ""}`;
    const combinedNote = rawNote
      ? /\d+\s+Guest/i.test(rawNote)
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

      if (allTableIds.length > 0) {
        const primaryId = allTableIds[0];
        const secondaryIds = allTableIds.slice(1);
        await tx.diningTable.updateMany({
          where: { id: primaryId, storeId },
          data: {
            status: "OCCUPIED",
            currentKotId: kot.id,
            guestCount: Math.min(primaryCapacity || guestCount, guestCount),
          },
        });
        if (secondaryIds.length > 0) {
          await tx.diningTable.updateMany({
            where: { id: { in: secondaryIds }, storeId },
            data: {
              status: "OCCUPIED",
              currentKotId: kot.id,
              guestCount: Math.max(0, guestCount - (primaryCapacity || 0)),
            },
          });
        }
      }

      return kot;
    });

    const label = created.tableName || created.orderType;
    publishStoreEvent({
      storeId,
      type: "order",
      action: "CREATED",
      title: `New ${created.channel} Order (${created.kotNo})`,
      summary: `${label} · ${created.customerName} · ₹${Number(created.totalAmount).toFixed(0)}`,
      kitchenTitle: `New Kitchen KOT (${created.kotNo})`,
      kitchenSummary: buildKitchenMenuSummary(label, items),
      actorUserId: session.userId,
      actorName: session.name,
      actorRole: session.role,
      targetRoles: getOrderCreatedTargetRoles(session.role),
      suppressToast: false,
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

      if (nextStatus === "CANCELLED") {
        const linkedTables = await tx.diningTable.findMany({
          where: {
            storeId,
            OR: [
              ...(existing.tableId ? [{ id: existing.tableId }] : []),
              { currentKotId: id },
            ],
          },
          select: { id: true, tableName: true },
        });
        const remainingAll = await tx.kitchenOrder.findMany({
          where: {
            storeId,
            invoiceId: null,
            status: { in: ["PREPARING", "READY", "SERVED"] },
            id: { not: id },
          },
          orderBy: { createdAt: "asc" },
          select: { id: true, tableId: true, tableName: true, notes: true },
        });
        for (const lt of linkedTables) {
          const ltLower = lt.tableName.trim().toLowerCase();
          const rem = remainingAll.filter(
            (k) =>
              k.tableId === lt.id ||
              (k.tableName && k.tableName.trim().toLowerCase() === ltLower)
          );
          await tx.diningTable.updateMany({
            where: { id: lt.id, storeId },
            data:
              rem.length > 0
                ? {
                    status: "OCCUPIED",
                    currentKotId: rem[0].id,
                    guestCount: rem.reduce((s, k) => s + (parseGuestCountFromNotes(k.notes) ?? 1), 0),
                  }
                : { status: "VACANT", currentKotId: null, guestCount: 0 },
          });
        }
      }

      return order;
    });

    let updatedItems: KitchenOrderItemDTO[] = [];
    try {
      const parsed = JSON.parse(updated.itemsJson);
      if (Array.isArray(parsed)) updatedItems = parsed as KitchenOrderItemDTO[];
    } catch {
      updatedItems = [];
    }
    const label = updated.tableName || updated.channel;
    const isBecameReady = nextStatus === "READY" && existing.status !== "READY";
    const isAppended = Array.isArray(body?.appendItems) && body.appendItems.length > 0;

    if (isBecameReady) {
      publishStoreEvent({
        storeId,
        type: "order",
        action: "READY",
        title: `Order Ready: ${updated.kotNo}`,
        summary: `${label} • ${updated.customerName} — Ready to Serve!`,
        kitchenTitle: `Order Ready: ${updated.kotNo}`,
        kitchenSummary: buildKitchenMenuSummary(label, updatedItems),
        actorUserId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        targetRoles: ["WAITER"],
        suppressToast: false,
        entityId: updated.id,
      });
    } else if (isAppended) {
      publishStoreEvent({
        storeId,
        type: "order",
        action: "UPDATED",
        title: `Items Added (${updated.kotNo})`,
        summary: `${label} · ${updated.customerName} · ₹${Number(updated.totalAmount).toFixed(0)}`,
        kitchenTitle: `Items Added (${updated.kotNo})`,
        kitchenSummary: buildKitchenMenuSummary(label, updatedItems),
        actorUserId: session.userId,
        actorName: session.name,
        actorRole: session.role,
        targetRoles: getOrderCreatedTargetRoles(session.role),
        suppressToast: false,
        entityId: updated.id,
      });
    } else {
      publishStoreEvent({
        storeId,
        type: "order",
        action: "UPDATED",
        actorUserId: session.userId,
        actorRole: session.role,
        targetRoles: [],
        suppressToast: true,
        entityId: updated.id,
      });
    }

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
    const linkedTables = await tx.diningTable.findMany({
      where: {
        storeId,
        OR: [
          ...(existing.tableId ? [{ id: existing.tableId }] : []),
          { currentKotId: id },
        ],
      },
      select: { id: true, tableName: true },
    });
    if (linkedTables.length > 0) {
      const remainingAll = await tx.kitchenOrder.findMany({
        where: {
          storeId,
          invoiceId: null,
          status: { in: ["PREPARING", "READY", "SERVED"] },
        },
        orderBy: { createdAt: "asc" },
        select: { id: true, tableId: true, tableName: true, notes: true },
      });
      for (const lt of linkedTables) {
        const ltLower = lt.tableName.trim().toLowerCase();
        const rem = remainingAll.filter(
          (k) =>
            k.tableId === lt.id ||
            (k.tableName && k.tableName.trim().toLowerCase() === ltLower)
        );
        await tx.diningTable.updateMany({
          where: { id: lt.id, storeId },
          data:
            rem.length > 0
              ? {
                  status: "OCCUPIED",
                  currentKotId: rem[0].id,
                  guestCount: rem.reduce((s, k) => s + (parseGuestCountFromNotes(k.notes) ?? 1), 0),
                }
              : { status: "VACANT", currentKotId: null, guestCount: 0 },
        });
      }
    }
  });

  publishStoreEvent({
    storeId,
    type: "order",
    action: "DELETED",
    actorUserId: session.userId,
    actorRole: session.role,
    targetRoles: [],
    suppressToast: true,
    entityId: id,
  });

  return NextResponse.json({ ok: true });
}
