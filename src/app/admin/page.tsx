import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";

export const metadata: Metadata = {
  title: "Super Admin Control Tower",
  robots: {
    index: false,
    follow: false,
  },
};
import { getSession } from "@/lib/auth";
import {
  ensureAndListBusinessCategories,
  hydrateStoreCategoryFeatures,
} from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { currentEpochMs } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import {
  serializePlan,
  serializeReminder,
  serializeStore,
} from "@/lib/serializers";
import { AdminConsoleClient } from "@/components/AdminConsoleClient";

async function AdminConsoleLoader() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "SUPER_ADMIN") redirect("/pos");

  await ensureOfflineSyncTable();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [
    stores,
    plans,
    invoiceAgg,
    monthlyGroups,
    businessCategories,
    reminders,
  ] = await Promise.all([
    prisma.store.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        plan: true,
        _count: {
          select: { products: true, invoices: true, users: true },
        },
      },
    }),
    prisma.subscriptionPlan.findMany({
      orderBy: [{ price: "asc" }, { createdAt: "asc" }],
      include: {
        _count: { select: { stores: true } },
      },
    }),
    prisma.invoice.aggregate({
      where: { status: "PAID" },
      _sum: { grandTotal: true },
      _count: { id: true },
    }),
    prisma.invoice.groupBy({
      by: ["storeId"],
      where: {
        status: { not: "CANCELLED" },
        docType: "TAX_INVOICE",
        createdAt: { gte: monthStart },
      },
      _count: { id: true },
    }),
    ensureAndListBusinessCategories(),
    prisma.storeReminder.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 120,
    }),
  ]);

  const monthCountMap = new Map(
    monthlyGroups.map((g) => [g.storeId, g._count.id])
  );
  const storeNameMap = new Map(stores.map((s) => [s.id, s.name]));

  const serializedStores = await Promise.all(
    stores.map(async (s) => ({
      ...serializeStore(s),
      categoryFeatures: await hydrateStoreCategoryFeatures(s),
      _count: {
        products: s._count.products,
        invoices: s._count.invoices,
        users: s._count.users,
        monthlyInvoices: monthCountMap.get(s.id) ?? 0,
      },
    }))
  );
  const serializedPlans = plans.map(serializePlan);
  const serializedReminders = reminders.map((r) =>
    serializeReminder(
      r,
      r.storeId ? storeNameMap.get(r.storeId) ?? "Store" : "All Stores"
    )
  );
  const stats = {
    totalStores: serializedStores.length,
    activeStores: serializedStores.filter((s) => s.isActive).length,
    clothStores: serializedStores.filter((s) => s.category === "CLOTH_RETAIL")
      .length,
    totalBills: invoiceAgg._count.id,
    totalRevenue: Number(invoiceAgg._sum.grandTotal ?? 0),
  };

  return (
    <AdminConsoleClient
      user={session}
      initialStores={serializedStores}
      initialPlans={serializedPlans}
      initialCategories={businessCategories}
      initialReminders={serializedReminders}
      initialStats={stats}
      serverNowMs={currentEpochMs()}
    />
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm font-medium text-slate-500">
          Loading Super Admin Console...
        </div>
      }
    >
      <AdminConsoleLoader />
    </Suspense>
  );
}
