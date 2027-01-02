import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { prisma } from "@/lib/prisma";
import { invalidateStoreCache } from "@/lib/server-cache";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableCreditLedger));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Credit Ledger / Udhaar module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const filter = searchParams.get("filter")?.trim() ?? "ALL";

  const [customers, allStats] = await Promise.all([
    prisma.customer.findMany({
      where: {
        storeId,
        ...(filter === "DUE" ? { balanceDue: { gt: 0 } } : {}),
        ...(filter === "SETTLED" ? { balanceDue: { lte: 0 } } : {}),
        ...(filter === "FIXED" ? { isFixed: true } : {}),
        ...(filter === "SUPPLIER" ? { partyType: "SUPPLIER" } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q } },
                { phone: { contains: q } },
                { gstin: { contains: q } },
              ],
            }
          : {}),
      },
      orderBy: [{ isFixed: "desc" }, { balanceDue: "desc" }, { updatedAt: "desc" }],
      include: {
        _count: {
          select: { invoices: true, ledgerEntries: true },
        },
      },
    }),
    prisma.customer.aggregate({
      where: { storeId },
      _sum: { balanceDue: true, totalBilled: true, totalPaid: true },
      _count: { id: true },
    }),
  ]);

  const dueCount = await prisma.customer.count({
    where: { storeId, balanceDue: { gt: 0 } },
  });

  return NextResponse.json({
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
    summary: {
      totalCustomers: allStats._count.id,
      customersWithDue: dueCount,
      totalReceivable: Number(allStats._sum.balanceDue ?? 0),
      totalBilled: Number(allStats._sum.totalBilled ?? 0),
      totalPaid: Number(allStats._sum.totalPaid ?? 0),
    },
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableCreditLedger));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Credit Ledger / Udhaar module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const phone = String(body?.phone ?? "").trim();
    const address = String(body?.address ?? "").trim() || null;
    const partyType = body?.partyType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER";
    const gstin = String(body?.gstin ?? "").trim().toUpperCase() || null;
    const creditLimit = Math.max(0, Number(body?.creditLimit ?? 0) || 0);
    const isFixed = body?.isFixed !== false;
    const openingDue = Math.max(0, Number(body?.openingDue ?? 0) || 0);
    const note = String(body?.note ?? "").trim() || "Opening balance entry";

    if (!name || !phone) {
      return NextResponse.json(
        { error: "Customer name and mobile number are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.customer.findUnique({
      where: { storeId_phone: { storeId, phone } },
    });
    if (existing) {
      return NextResponse.json(
        { error: "Customer with this mobile number already exists." },
        { status: 409 }
      );
    }

    const customer = await prisma.$transaction(async (tx) => {
      const created = await tx.customer.create({
        data: {
          storeId,
          partyType,
          name,
          phone,
          gstin,
          address,
          creditLimit,
          isFixed,
          notes: note,
          totalBilled: openingDue,
          totalPaid: 0,
          balanceDue: openingDue,
        },
        include: {
          _count: { select: { invoices: true, ledgerEntries: true } },
        },
      });

      if (openingDue > 0) {
        await tx.ledgerEntry.create({
          data: {
            storeId,
            customerId: created.id,
            type: "DEBIT",
            amount: openingDue,
            paymentMode: "CREDIT",
            balanceAfter: openingDue,
            note,
          },
        });
      }

      return created;
    });

    invalidateStoreCache(storeId);

    return NextResponse.json(
      {
        customer: {
          id: customer.id,
          partyType: customer.partyType === "SUPPLIER" ? "SUPPLIER" : "CUSTOMER",
          name: customer.name,
          phone: customer.phone,
          gstin: customer.gstin,
          address: customer.address,
          creditLimit: Number(customer.creditLimit ?? 0),
          isFixed: Boolean(customer.isFixed),
          notes: customer.notes,
          totalBilled: Number(customer.totalBilled),
          totalPaid: Number(customer.totalPaid),
          balanceDue: Number(customer.balanceDue),
          updatedAt: customer.updatedAt.toISOString(),
          _count: customer._count,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create customer ledger error:", error);
    return NextResponse.json(
      { error: "Failed to add customer." },
      { status: 500 }
    );
  }
}
