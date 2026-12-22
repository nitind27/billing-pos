import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth";
import {
  getCustomerCrossStoreSummary,
  phoneSuffixMatch,
} from "@/lib/customer-account-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeInvoice, serializeReminder } from "@/lib/serializers";

export async function GET(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const { searchParams } = new URL(request.url);
  const storeFilter = searchParams.get("storeId")?.trim();
  const suffix = phoneSuffixMatch(session.phone);

  const [customerRows, invoices, reminders, summary] = await Promise.all([
    suffix
      ? prisma.customer.findMany({
          where: { partyType: "CUSTOMER", phone: { endsWith: suffix } },
          include: {
            store: {
              select: {
                id: true,
                name: true,
                phone: true,
                city: true,
                logoUrl: true,
                upiId: true,
                upiName: true,
                businessCategoryCode: true,
                category: true,
              },
            },
          },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([]),
    suffix
      ? prisma.invoice.findMany({
          where: {
            ...(storeFilter && storeFilter !== "ALL" ? { storeId: storeFilter } : {}),
            OR: [
              { customerPhone: { endsWith: suffix } },
              { customer: { phone: { endsWith: suffix } } },
            ],
          },
          include: {
            items: true,
            cashier: { select: { name: true } },
            store: {
              select: {
                id: true,
                name: true,
                phone: true,
                address: true,
                city: true,
                state: true,
                gstin: true,
                logoUrl: true,
                tagline: true,
                signatureText: true,
                footerNote: true,
                upiId: true,
                upiName: true,
                businessCategoryCode: true,
                category: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
          take: 100,
        })
      : Promise.resolve([]),
    suffix
      ? prisma.storeReminder.findMany({
          where: {
            targetPhone: { endsWith: suffix },
            status: { not: "DISMISSED" },
          },
          orderBy: { createdAt: "desc" },
          take: 30,
        })
      : Promise.resolve([]),
    getCustomerCrossStoreSummary(session.phone),
  ]);

  const storeNames = new Map(
    customerRows.map((c) => [c.storeId, c.store.name])
  );

  return NextResponse.json({
    summary,
    bills: invoices.map((inv) => {
      const { store, ...invoiceOnly } = inv;
      return {
        ...serializeInvoice(invoiceOnly),
        store,
      };
    }),
    khataStores: customerRows.map((c) => ({
      customerId: c.id,
      storeId: c.storeId,
      storeName: c.store.name,
      storePhone: c.store.phone,
      storeCity: c.store.city,
      storeLogoUrl: c.store.logoUrl,
      upiId: c.store.upiId,
      upiName: c.store.upiName,
      businessCategoryCode: c.store.businessCategoryCode ?? c.store.category,
      loyaltyPoints: c.loyaltyPoints,
      visitCount: c.visitCount,
      totalBilled: Number(c.totalBilled),
      totalPaid: Number(c.totalPaid),
      balanceDue: Number(c.balanceDue),
    })),
    reminders: reminders.map((r) =>
      serializeReminder(
        r,
        r.storeId ? storeNames.get(r.storeId) ?? "Store" : "Platform"
      )
    ),
  });
}
