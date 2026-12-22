import { ModuleDisabledCard } from "@/components/ModuleDisabledCard";
import { resolveStoreCategoryMeta } from "@/lib/categories";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { CustomerLedgerClient } from "@/components/CustomerLedgerClient";

export default async function PosLedgerPage() {
  const { store, businessCategories } = await requirePosContext();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  if (!catMeta.features.enableCreditLedger) {
    return (
      <ModuleDisabledCard
        moduleName="Fixed Parties & Udhaar Khata"
        categoryName={catMeta.label}
      />
    );
  }

  const [customers, allStats, dueCount] = await Promise.all([
    prisma.customer.findMany({
      where: { storeId: store.id },
      orderBy: [{ balanceDue: "desc" }, { updatedAt: "desc" }],
      include: {
        _count: { select: { invoices: true, ledgerEntries: true } },
      },
    }),
    prisma.customer.aggregate({
      where: { storeId: store.id },
      _sum: { balanceDue: true, totalBilled: true, totalPaid: true },
      _count: { id: true },
    }),
    prisma.customer.count({
      where: { storeId: store.id, balanceDue: { gt: 0 } },
    }),
  ]);

  return (
    <CustomerLedgerClient
      initialCustomers={customers.map((c) => ({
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
      }))}
      initialSummary={{
        totalCustomers: allStats._count.id,
        customersWithDue: dueCount,
        totalReceivable: Number(allStats._sum.balanceDue ?? 0),
        totalBilled: Number(allStats._sum.totalBilled ?? 0),
        totalPaid: Number(allStats._sum.totalPaid ?? 0),
      }}
    />
  );
}
