import { NextResponse } from "next/server";
import type { PaymentMode } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ customerId: string }> }
) {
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

  const { customerId } = await context.params;
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, storeId },
    include: {
      _count: { select: { invoices: true, ledgerEntries: true } },
    },
  });
  if (!customer) {
    return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  }

  const [entries, openInvoices] = await Promise.all([
    prisma.ledgerEntry.findMany({
      where: { storeId, customerId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { invoice: { select: { invoiceNo: true } } },
    }),
    prisma.invoice.findMany({
      where: {
        storeId,
        customerId,
        status: "PAID",
        dueAmount: { gt: 0 },
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        invoiceNo: true,
        grandTotal: true,
        paidAmount: true,
        dueAmount: true,
        paymentStatus: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    customer: {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
      totalBilled: Number(customer.totalBilled),
      totalPaid: Number(customer.totalPaid),
      balanceDue: Number(customer.balanceDue),
      updatedAt: customer.updatedAt.toISOString(),
      _count: customer._count,
    },
    entries: entries.map((e) => ({
      id: e.id,
      customerId: e.customerId,
      invoiceId: e.invoiceId,
      invoiceNo: e.invoice?.invoiceNo ?? null,
      type: e.type,
      amount: Number(e.amount),
      paymentMode: e.paymentMode,
      balanceAfter: Number(e.balanceAfter),
      note: e.note,
      createdAt: e.createdAt.toISOString(),
    })),
    openInvoices: openInvoices.map((inv) => ({
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      grandTotal: Number(inv.grandTotal),
      paidAmount: Number(inv.paidAmount),
      dueAmount: Number(inv.dueAmount),
      paymentStatus: inv.paymentStatus,
      createdAt: inv.createdAt.toISOString(),
    })),
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ customerId: string }> }
) {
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
    const { customerId } = await context.params;
    const body = await request.json();
    const actionType = body?.type === "DEBIT" ? "DEBIT" : "CREDIT";
    const amount = Math.max(0, Number(body?.amount ?? 0) || 0);
    const paymentMode: PaymentMode = ["CASH", "UPI", "CARD"].includes(
      body?.paymentMode
    )
      ? body.paymentMode
      : "CASH";
    const note = String(body?.note ?? "").trim() || null;
    let entryDate: Date | undefined;
    if (typeof body?.paymentDate === "string" && body.paymentDate.trim()) {
      const parsed = new Date(body.paymentDate);
      if (!Number.isNaN(parsed.getTime())) entryDate = parsed;
    }

    if (amount <= 0) {
      return NextResponse.json(
        { error: "Amount must be greater than zero." },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, storeId },
      });
      if (!customer) {
        throw new Error("NOT_FOUND");
      }

      const currentDue = Number(customer.balanceDue);

      if (actionType === "CREDIT") {
        // Receiving payment / settling due
        let remainingToApply = amount;
        const openInvoices = await tx.invoice.findMany({
          where: {
            storeId,
            customerId,
            status: "PAID",
            dueAmount: { gt: 0 },
          },
          orderBy: { createdAt: "asc" },
        });

        for (const inv of openInvoices) {
          if (remainingToApply <= 0) break;
          const invDue = Number(inv.dueAmount);
          const settle = Math.min(invDue, remainingToApply);
          const nextInvPaid = Number((Number(inv.paidAmount) + settle).toFixed(2));
          const nextInvDue = Number(Math.max(0, invDue - settle).toFixed(2));

          await tx.invoice.update({
            where: { id: inv.id },
            data: {
              paidAmount: nextInvPaid,
              dueAmount: nextInvDue,
              paymentStatus: nextInvDue <= 0 ? "PAID" : "PARTIAL",
              ...(paymentMode === "CASH"
                ? { cashPaid: { increment: settle } }
                : paymentMode === "UPI"
                ? { upiPaid: { increment: settle } }
                : { cardPaid: { increment: settle } }),
            },
          });

          remainingToApply = Number((remainingToApply - settle).toFixed(2));
        }

        const nextBalance = Number((currentDue - amount).toFixed(2));

        const savedCustomer = await tx.customer.update({
          where: { id: customerId },
          data: {
            totalPaid: { increment: amount },
            balanceDue: nextBalance,
          },
          include: {
            _count: { select: { invoices: true, ledgerEntries: true } },
          },
        });

        const entry = await tx.ledgerEntry.create({
          data: {
            storeId,
            customerId,
            type: "CREDIT",
            amount,
            paymentMode,
            balanceAfter: nextBalance,
            note:
              note ||
              (nextBalance <= 0
                ? `Payment Done ✓ (${paymentMode} · Full Settled)`
                : `Payment received (${paymentMode})`),
            ...(entryDate ? { createdAt: entryDate } : {}),
          },
        });

        return { savedCustomer, entry };
      } else {
        // Adding a manual credit / debit entry
        const nextBalance = Number((currentDue + amount).toFixed(2));
        const savedCustomer = await tx.customer.update({
          where: { id: customerId },
          data: {
            totalBilled: { increment: amount },
            balanceDue: nextBalance,
          },
          include: {
            _count: { select: { invoices: true, ledgerEntries: true } },
          },
        });

        const entry = await tx.ledgerEntry.create({
          data: {
            storeId,
            customerId,
            type: "DEBIT",
            amount,
            paymentMode: "CREDIT",
            balanceAfter: nextBalance,
            note: note || "Manual credit charge",
            ...(entryDate ? { createdAt: entryDate } : {}),
          },
        });

        return { savedCustomer, entry };
      }
    });

    return NextResponse.json({
      customer: {
        id: updated.savedCustomer.id,
        name: updated.savedCustomer.name,
        phone: updated.savedCustomer.phone,
        address: updated.savedCustomer.address,
        totalBilled: Number(updated.savedCustomer.totalBilled),
        totalPaid: Number(updated.savedCustomer.totalPaid),
        balanceDue: Number(updated.savedCustomer.balanceDue),
        updatedAt: updated.savedCustomer.updatedAt.toISOString(),
        _count: updated.savedCustomer._count,
      },
      entry: {
        id: updated.entry.id,
        customerId: updated.entry.customerId,
        invoiceId: updated.entry.invoiceId,
        invoiceNo: null,
        type: updated.entry.type,
        amount: Number(updated.entry.amount),
        paymentMode: updated.entry.paymentMode,
        balanceAfter: Number(updated.entry.balanceAfter),
        note: updated.entry.note,
        createdAt: updated.entry.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("Ledger transaction error:", error);
    return NextResponse.json(
      { error: "Failed to record ledger entry." },
      { status: 500 }
    );
  }
}
