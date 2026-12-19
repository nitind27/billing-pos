import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { ensureAndListBusinessCategories } from "@/lib/business-categories-server";
import { prisma } from "@/lib/prisma";
import { serializePlan, serializeStore } from "@/lib/serializers";
import { AdminConsoleClient } from "@/components/AdminConsoleClient";

async function AdminConsoleLoader() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "SUPER_ADMIN") redirect("/pos");

  const [stores, plans, invoiceAgg, businessCategories] = await Promise.all([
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
    ensureAndListBusinessCategories(),
  ]);

  const serializedStores = stores.map(serializeStore);
  const serializedPlans = plans.map(serializePlan);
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
      initialStats={stats}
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
