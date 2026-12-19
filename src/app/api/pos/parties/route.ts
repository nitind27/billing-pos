import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const partyType = searchParams.get("partyType")?.trim().toUpperCase();
  const fixedOnly = searchParams.get("fixedOnly") === "true";

  const parties = await prisma.customer.findMany({
    where: {
      storeId,
      ...(partyType === "CUSTOMER" || partyType === "SUPPLIER"
        ? { partyType }
        : {}),
      ...(fixedOnly ? { isFixed: true } : {}),
    },
    orderBy: [{ isFixed: "desc" }, { balanceDue: "desc" }, { updatedAt: "desc" }],
    take: 300,
    include: {
      _count: { select: { invoices: true, ledgerEntries: true } },
    },
  });

  return NextResponse.json({
    parties: parties.map((c) => ({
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
    const name = String(body?.name ?? "").trim();
    const phone = String(body?.phone ?? "").trim();
    if (!name || !phone) {
      return NextResponse.json(
        { error: "Party name and mobile number are required." },
        { status: 400 }
      );
    }

    const partyType = body?.partyType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER";
    const gstin = String(body?.gstin ?? "").trim().toUpperCase() || null;
    const address = String(body?.address ?? "").trim() || null;
    const creditLimit = Math.max(0, Number(body?.creditLimit ?? 0) || 0);
    const isFixed = body?.isFixed !== false;
    const notes = String(body?.notes ?? "").trim() || null;
    const openingDue = Math.max(0, Number(body?.openingDue ?? 0) || 0);

    const saved = await prisma.customer.upsert({
      where: { storeId_phone: { storeId, phone } },
      update: {
        partyType,
        name,
        gstin,
        address,
        creditLimit,
        isFixed,
        notes,
      },
      create: {
        storeId,
        partyType,
        name,
        phone,
        gstin,
        address,
        creditLimit,
        isFixed,
        notes,
        totalBilled: openingDue,
        totalPaid: 0,
        balanceDue: openingDue,
      },
      include: { _count: { select: { invoices: true, ledgerEntries: true } } },
    });

    return NextResponse.json(
      {
        party: {
          ...saved,
          creditLimit: Number(saved.creditLimit),
          totalBilled: Number(saved.totalBilled),
          totalPaid: Number(saved.totalPaid),
          balanceDue: Number(saved.balanceDue),
          updatedAt: saved.updatedAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Save party error:", error);
    return NextResponse.json({ error: "Failed to save party." }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "Party ID required." }, { status: 400 });
  }
  const count = await prisma.invoice.count({ where: { storeId, customerId: id } });
  if (count > 0) {
    return NextResponse.json(
      { error: "Cannot delete party with existing invoices." },
      { status: 400 }
    );
  }
  await prisma.customer.deleteMany({ where: { id, storeId } });
  return NextResponse.json({ ok: true });
}
