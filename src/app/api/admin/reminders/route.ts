import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeReminder } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  const [reminders, stores] = await Promise.all([
    prisma.storeReminder.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 120,
    }),
    prisma.store.findMany({
      select: { id: true, name: true },
    }),
  ]);
  const storeNameMap = new Map(stores.map((s) => [s.id, s.name]));

  return NextResponse.json({
    reminders: reminders.map((r) =>
      serializeReminder(r, r.storeId ? storeNameMap.get(r.storeId) ?? "Store" : "All Stores")
    ),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const title = String(body?.title ?? "").trim();
    const message = String(body?.message ?? "").trim();
    if (!title || !message) {
      return NextResponse.json(
        { error: "Title and reminder message are required." },
        { status: 400 }
      );
    }

    const rawStoreId = String(body?.storeId ?? "").trim();
    const storeId = !rawStoreId || rawStoreId === "ALL" ? null : rawStoreId;
    let storeName = "All Stores";
    let targetPhone = String(body?.targetPhone ?? "").trim() || null;
    let targetName = String(body?.targetName ?? "").trim() || null;

    if (storeId) {
      const store = await prisma.store.findUnique({
        where: { id: storeId },
        select: { id: true, name: true, phone: true, ownerName: true },
      });
      if (!store) {
        return NextResponse.json({ error: "Target store not found." }, { status: 404 });
      }
      storeName = store.name;
      targetPhone = targetPhone || store.phone;
      targetName = targetName || store.ownerName;
    }

    const dueAt =
      typeof body?.dueAt === "string" && body.dueAt.trim()
        ? new Date(body.dueAt)
        : null;

    const created = await prisma.storeReminder.create({
      data: {
        storeId,
        title,
        message,
        type: String(body?.type ?? "ANNOUNCEMENT").toUpperCase(),
        dueAt: dueAt && !Number.isNaN(dueAt.getTime()) ? dueAt : null,
        targetPhone,
        targetName,
        status: "PENDING",
        createdBy: "SUPER_ADMIN",
      },
    });

    return NextResponse.json(
      { reminder: serializeReminder(created, storeName) },
      { status: 201 }
    );
  } catch (err) {
    console.error("Admin create reminder error:", err);
    return NextResponse.json(
      { error: "Failed to save reminder." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const id = String(body?.id ?? "").trim();
    const status = String(body?.status ?? "").toUpperCase();
    if (!id || !["PENDING", "SENT", "DONE", "DISMISSED"].includes(status)) {
      return NextResponse.json({ error: "Invalid reminder update." }, { status: 400 });
    }
    const updated = await prisma.storeReminder.update({
      where: { id },
      data: { status },
    });
    return NextResponse.json({ reminder: serializeReminder(updated) });
  } catch {
    return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing reminder id." }, { status: 400 });
  }
  await prisma.storeReminder.deleteMany({ where: { id } });
  return NextResponse.json({ ok: true });
}
