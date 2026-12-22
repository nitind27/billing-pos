import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeReminder } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const [store, reminders, dueCustomers, alerts] = await Promise.all([
    prisma.store.findUnique({
      where: { id: storeId },
      include: { plan: true },
    }),
    prisma.storeReminder.findMany({
      where: {
        OR: [{ storeId }, { storeId: null }],
        status: { not: "DISMISSED" },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 80,
    }),
    prisma.customer.findMany({
      where: { storeId, partyType: "CUSTOMER", balanceDue: { gt: 0 } },
      orderBy: { balanceDue: "desc" },
      take: 25,
      select: {
        id: true,
        name: true,
        phone: true,
        balanceDue: true,
        updatedAt: true,
      },
    }),
    computeStoreAlerts(storeId),
  ]);

  let daysLeft: number | null = null;
  if (store?.planExpiresAt) {
    daysLeft = Math.ceil(
      (store.planExpiresAt.getTime() - Date.now()) / 86400000
    );
  }

  return NextResponse.json({
    reminders: reminders.map((r) => serializeReminder(r, store?.name ?? null)),
    subscriptionAlert: store
      ? {
          planName: store.plan?.name ?? "Standard",
          status: store.subscriptionStatus,
          expiresAt: store.planExpiresAt ? store.planExpiresAt.toISOString() : null,
          daysLeft,
        }
      : null,
    dueCustomers: dueCustomers.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      balanceDue: Number(c.balanceDue),
      updatedAt: c.updatedAt.toISOString(),
    })),
    stockCounts: alerts.counts,
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const title = String(body?.title ?? "").trim();
    const message = String(body?.message ?? "").trim() || title;
    if (!title) {
      return NextResponse.json(
        { error: "Reminder title is required." },
        { status: 400 }
      );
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
        type: String(body?.type ?? "GENERAL").toUpperCase(),
        dueAt: dueAt && !Number.isNaN(dueAt.getTime()) ? dueAt : null,
        targetPhone: String(body?.targetPhone ?? "").trim() || null,
        targetName: String(body?.targetName ?? "").trim() || null,
        status: "PENDING",
        createdBy: session.name || "STORE",
      },
    });

    return NextResponse.json(
      { reminder: serializeReminder(created) },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create POS reminder error:", err);
    return NextResponse.json(
      { error: "Failed to create reminder." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const id = String(body?.id ?? "").trim();
    const status = String(body?.status ?? "DONE").toUpperCase();
    if (!id || !["PENDING", "SENT", "DONE", "DISMISSED"].includes(status)) {
      return NextResponse.json({ error: "Invalid reminder update." }, { status: 400 });
    }
    const existing = await prisma.storeReminder.findFirst({
      where: { id, OR: [{ storeId }, { storeId: null }] },
    });
    if (!existing) {
      return NextResponse.json({ error: "Reminder not found." }, { status: 404 });
    }
    const updated = await prisma.storeReminder.update({
      where: { id },
      data: { status },
    });
    return NextResponse.json({ reminder: serializeReminder(updated) });
  } catch {
    return NextResponse.json({ error: "Failed to update reminder." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Missing reminder id." }, { status: 400 });
  }
  await prisma.storeReminder.deleteMany({
    where: { id, storeId },
  });
  return NextResponse.json({ ok: true });
}
