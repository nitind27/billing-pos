import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeDiningTable } from "@/lib/serializers";
import { publishStoreEvent } from "@/lib/store-bus";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableTablesKot));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Tables / KOT module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }

  let tables = await prisma.diningTable.findMany({
    where: { storeId },
    orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
  });

  if (tables.length === 0) {
    await prisma.diningTable.createMany({
      data: [
        { storeId, areaName: "Main Hall", tableName: "T1", capacity: 4 },
        { storeId, areaName: "Main Hall", tableName: "T2", capacity: 4 },
        { storeId, areaName: "Main Hall", tableName: "T3", capacity: 2 },
        { storeId, areaName: "Main Hall", tableName: "T4", capacity: 6 },
        { storeId, areaName: "AC Lounge", tableName: "A1", capacity: 4 },
        { storeId, areaName: "AC Lounge", tableName: "A2", capacity: 6 },
      ],
      skipDuplicates: true,
    });
    tables = await prisma.diningTable.findMany({
      where: { storeId },
      orderBy: [{ areaName: "asc" }, { tableName: "asc" }],
    });
  }

  const [openTableKots, recentTableBills] = await Promise.all([
    prisma.kitchenOrder.findMany({
      where: {
        storeId,
        invoiceId: null,
        status: { in: ["PREPARING", "READY", "SERVED"] },
      },
      orderBy: [{ createdAt: "asc" }],
    }),
    prisma.invoice.findMany({
      where: {
        storeId,
        status: { not: "CANCELLED" },
        OR: [{ tableName: { not: null } }, { kotNo: { not: null } }],
      },
      orderBy: [{ createdAt: "desc" }],
      take: 60,
      include: {
        items: true,
        cashier: { select: { name: true } },
        store: true,
      },
    }),
  ]);

  const tableKotsMap = new Map<string, typeof openTableKots>();
  for (const t of tables) {
    const tNameLower = t.tableName.trim().toLowerCase();
    const matched = openTableKots.filter(
      (kot) =>
        kot.tableId === t.id ||
        kot.id === t.currentKotId ||
        (kot.tableName && kot.tableName.trim().toLowerCase() === tNameLower)
    );
    tableKotsMap.set(t.id, matched);
  }

  tables.sort((a, b) =>
    a.tableName.localeCompare(b.tableName, undefined, {
      numeric: true,
      sensitivity: "base",
    })
  );

  return NextResponse.json({
    tables: tables.map((t) => serializeDiningTable(t, tableKotsMap.get(t.id) ?? [])),
    tableBills: recentTableBills.map((inv) => ({
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      customerName: inv.customerName,
      customerPhone: inv.customerPhone,
      tableName: inv.tableName,
      kotNo: inv.kotNo,
      grandTotal: Number(inv.grandTotal),
      paymentMode: inv.paymentMode,
      createdAt: inv.createdAt.toISOString(),
      itemSummary: inv.items.map((it) => `${Number(it.qty)}× ${it.productName}`).join(", "),
    })),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableTablesKot));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Tables / KOT module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const action = String(body?.action ?? "CREATE");

    if (action === "TRANSFER_TABLE") {
      const fromTableId = String(body?.fromTableId ?? "");
      const toTableId = String(body?.toTableId ?? "");
      const singleKotId = typeof body?.kotId === "string" && body.kotId.trim() ? body.kotId.trim() : null;
      if (!fromTableId || !toTableId || fromTableId === toTableId) {
        return NextResponse.json({ error: "Select valid source and target tables." }, { status: 400 });
      }
      const [fromT, toT, openOnFrom] = await Promise.all([
        prisma.diningTable.findFirst({ where: { id: fromTableId, storeId } }),
        prisma.diningTable.findFirst({ where: { id: toTableId, storeId } }),
        prisma.kitchenOrder.findMany({
          where: {
            storeId,
            tableId: fromTableId,
            invoiceId: null,
            status: { in: ["PREPARING", "READY", "SERVED"] },
          },
          orderBy: { createdAt: "asc" },
        }),
      ]);
      if (!fromT || !toT || openOnFrom.length === 0) {
        return NextResponse.json({ error: "Source table has no running order." }, { status: 400 });
      }
      const moving = singleKotId
        ? openOnFrom.filter((k) => k.id === singleKotId)
        : openOnFrom;
      if (moving.length === 0) {
        return NextResponse.json({ error: "Selected seat order not found on source table." }, { status: 400 });
      }
      const remainingOnFrom = openOnFrom.filter((k) => !moving.some((m) => m.id === k.id));
      await prisma.$transaction([
        prisma.kitchenOrder.updateMany({
          where: { id: { in: moving.map((m) => m.id) }, storeId },
          data: { tableId: toT.id, tableName: toT.tableName },
        }),
        prisma.diningTable.update({
          where: { id: toT.id },
          data: {
            status: "OCCUPIED",
            currentKotId: moving[0].id,
            guestCount: Math.max(toT.guestCount, fromT.guestCount || 2),
          },
        }),
        prisma.diningTable.update({
          where: { id: fromT.id },
          data:
            remainingOnFrom.length > 0
              ? { status: "OCCUPIED", currentKotId: remainingOnFrom[0].id }
              : { status: "VACANT", currentKotId: null, guestCount: 0 },
        }),
      ]);
      publishStoreEvent({
        storeId,
        type: "table",
        action: "UPDATED",
        suppressToast: true,
        targetRoles: [],
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "UPDATE_TABLE") {
      const tableId = String(body?.tableId ?? "");
      const tableName = String(body?.tableName ?? "").trim();
      const areaName = String(body?.areaName ?? "Main Hall").trim() || "Main Hall";
      const capacity = Math.max(1, Math.min(24, Number(body?.capacity ?? 4) || 4));
      if (!tableId || !tableName) {
        return NextResponse.json({ error: "Table id and name are required." }, { status: 400 });
      }
      await prisma.diningTable.updateMany({
        where: { id: tableId, storeId },
        data: { tableName, areaName, capacity },
      });
      publishStoreEvent({
        storeId,
        type: "table",
        action: "UPDATED",
        suppressToast: true,
        targetRoles: [],
        entityId: tableId,
      });
      return NextResponse.json({ ok: true });
    }

    if (action === "UPDATE_STATUS") {
      const tableId = String(body?.tableId ?? "");
      const status = String(body?.status ?? "VACANT");
      await prisma.diningTable.updateMany({
        where: { id: tableId, storeId },
        data: {
          status,
          ...(status === "VACANT" ? { currentKotId: null, guestCount: 0 } : {}),
        },
      });
      publishStoreEvent({
        storeId,
        type: "table",
        action: "UPDATED",
        suppressToast: true,
        targetRoles: [],
        entityId: tableId,
      });
      return NextResponse.json({ ok: true });
    }

    const tableName = String(body?.tableName ?? "").trim();
    const areaName = String(body?.areaName ?? "Main Hall").trim() || "Main Hall";
    const capacity = Math.max(1, Math.min(24, Number(body?.capacity ?? 4) || 4));
    if (!tableName) {
      return NextResponse.json({ error: "Table name is required." }, { status: 400 });
    }

    const created = await prisma.diningTable.create({
      data: { storeId, areaName, tableName, capacity },
    });
    publishStoreEvent({
      storeId,
      type: "table",
      action: "CREATED",
      suppressToast: true,
      targetRoles: [],
      entityId: created.id,
    });
    return NextResponse.json({ table: serializeDiningTable(created) }, { status: 201 });
  } catch (err) {
    console.error("Tables error:", err);
    return NextResponse.json({ error: "Failed to save table." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableTablesKot));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Tables / KOT module is disabled for this store by Super Admin." },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing table id." }, { status: 400 });
  }
  const existing = await prisma.diningTable.findFirst({ where: { id, storeId } });
  if (!existing) {
    return NextResponse.json({ error: "Table not found." }, { status: 404 });
  }
  const openKot = await prisma.kitchenOrder.findFirst({
    where: {
      storeId,
      OR: [
        { tableId: id },
        ...(existing.currentKotId ? [{ id: existing.currentKotId }] : []),
      ],
      invoiceId: null,
      status: { in: ["PREPARING", "READY", "SERVED"] },
    },
    select: { id: true },
  });
  if (openKot) {
    return NextResponse.json(
      { error: "Cannot delete a table with running unpaid orders. Settle or cancel the order first." },
      { status: 400 }
    );
  }
  await prisma.diningTable.deleteMany({
    where: { id, storeId },
  });
  publishStoreEvent({
    storeId,
    type: "table",
    action: "DELETED",
    suppressToast: true,
    targetRoles: [],
    entityId: id,
  });
  return NextResponse.json({ ok: true });
}
