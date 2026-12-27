import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import {
  ensureAndListBusinessCategories,
  hydrateStoreCategoryFeatures,
} from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { listSalesInquiries } from "@/lib/inquiry-server";
import { currentEpochMs } from "@/lib/format";
import { prisma } from "@/lib/prisma";
import {
  serializePlan,
  serializeReminder,
  serializeStore,
} from "@/lib/serializers";

export async function loadAdminConsoleData() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "SUPER_ADMIN") redirect("/pos");

  await ensureOfflineSyncTable();
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [
    adminAccount,
    stores,
    plans,
    invoiceAgg,
    monthlyGroups,
    businessCategories,
    reminders,
    inquiries,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, email: true, phone: true, role: true, storeId: true },
    }),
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
    listSalesInquiries(200),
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

  return {
    user: adminAccount
      ? {
          userId: adminAccount.id,
          name: adminAccount.name,
          email: adminAccount.email,
          role: adminAccount.role,
          storeId: adminAccount.storeId,
        }
      : session,
    initialAdminPhone: adminAccount?.phone ?? null,
    initialStores: serializedStores,
    initialPlans: serializedPlans,
    initialCategories: businessCategories,
    initialReminders: serializedReminders,
    initialInquiries: inquiries,
    initialStats: stats,
    serverNowMs: currentEpochMs(),
  };
}
