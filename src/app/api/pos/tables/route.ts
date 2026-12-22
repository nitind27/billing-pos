import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeDiningTable } from "@/lib/serializers";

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

  const kotIds = tables
    .map((t) => t.currentKotId)
    .filter((id): id is string => Boolean(id));
  const activeKots =
    kotIds.length > 0
      ? await prisma.kitchenOrder.findMany({
          where: { id: { in: kotIds }, storeId },
        })
      : [];
  const kotMap = new Map(activeKots.map((k) => [k.id, k]));

  return NextResponse.json({
    tables: tables.map((t) =>
      serializeDiningTable(t, t.currentKotId ? kotMap.get(t.currentKotId) : null)
    ),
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
      if (!fromTableId || !toTableId || fromTableId === toTableId) {
        return NextResponse.json({ error: "Select valid source and target tables." }, { status: 400 });
      }
      const [fromT, toT] = await Promise.all([
        prisma.diningTable.findFirst({ where: { id: fromTableId, storeId } }),
        prisma.diningTable.findFirst({ where: { id: toTableId, storeId } }),
      ]);
      if (!fromT || !toT || !fromT.currentKotId) {
        return NextResponse.json({ error: "Source table has no running order." }, { status: 400 });
      }
      if (toT.status !== "VACANT") {
        return NextResponse.json({ error: "Target table is already occupied." }, { status: 400 });
      }
      await prisma.$transaction([
        prisma.kitchenOrder.update({
          where: { id: fromT.currentKotId },
          data: { tableId: toT.id, tableName: toT.tableName },
        }),
        prisma.diningTable.update({
          where: { id: toT.id },
          data: {
            status: fromT.status,
            currentKotId: fromT.currentKotId,
            guestCount: fromT.guestCount,
          },
        }),
        prisma.diningTable.update({
          where: { id: fromT.id },
          data: { status: "VACANT", currentKotId: null, guestCount: 0 },
        }),
      ]);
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
  await prisma.diningTable.deleteMany({
    where: { id, storeId, status: "VACANT" },
  });
  return NextResponse.json({ ok: true });
}
