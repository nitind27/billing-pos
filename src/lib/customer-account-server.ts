import type { CustomerAccount } from "@prisma/client";
import { normalizePhone10 } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export interface CustomerAccountDTO {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  address: string | null;
  photoUrl: string | null;
  createdAt: string;
}

export function serializeCustomerAccount(
  acc: CustomerAccount
): CustomerAccountDTO {
  return {
    id: acc.id,
    name: acc.name,
    phone: acc.phone,
    email: acc.email,
    city: acc.city,
    address: acc.address,
    photoUrl: acc.photoUrl,
    createdAt: acc.createdAt.toISOString(),
  };
}

export function phoneSuffixMatch(phoneRaw: string): string {
  const p10 = normalizePhone10(phoneRaw);
  return p10.length >= 10 ? p10 : phoneRaw.trim();
}

export async function getCustomerCrossStoreSummary(phoneRaw: string) {
  const suffix = phoneSuffixMatch(phoneRaw);
  if (!suffix) {
    return {
      totalBills: 0,
      totalSpent: 0,
      totalLoyaltyPoints: 0,
      totalBalanceDue: 0,
      activeOrdersCount: 0,
      linkedStoresCount: 0,
    };
  }

  const [invoices, customerProfiles, activeOrdersCount] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        status: { not: "CANCELLED" },
        customerPhone: { endsWith: suffix },
      },
      select: {
        storeId: true,
        grandTotal: true,
        docType: true,
      },
    }),
    prisma.customer.findMany({
      where: {
        partyType: "CUSTOMER",
        phone: { endsWith: suffix },
      },
      select: {
        storeId: true,
        loyaltyPoints: true,
        balanceDue: true,
      },
    }),
    prisma.kitchenOrder.count({
      where: {
        customerPhone: { endsWith: suffix },
        status: { in: ["PREPARING", "READY"] },
      },
    }),
  ]);

  const taxInvoices = invoices.filter((i) => i.docType !== "ESTIMATE");
  const totalSpent = taxInvoices.reduce(
    (sum, i) => sum + Number(i.grandTotal),
    0
  );
  const totalLoyaltyPoints = customerProfiles.reduce(
    (sum, c) => sum + c.loyaltyPoints,
    0
  );
  const totalBalanceDue = customerProfiles.reduce(
    (sum, c) => sum + Number(c.balanceDue),
    0
  );
  const linkedStores = new Set<string>([
    ...invoices.map((i) => i.storeId),
    ...customerProfiles.map((c) => c.storeId),
  ]);

  return {
    totalBills: invoices.length,
    totalSpent: Number(totalSpent.toFixed(2)),
    totalLoyaltyPoints,
    totalBalanceDue: Number(totalBalanceDue.toFixed(2)),
    activeOrdersCount,
    linkedStoresCount: linkedStores.size,
  };
}
