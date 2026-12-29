import { NextResponse } from "next/server";
import { computeStoreAlerts } from "@/lib/alerts-service";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { buildStoreReportsPayload } from "@/lib/reports-service";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { plan: true },
  });
  const feat = store ? await hydrateStoreCategoryFeatures(store) : null;
  const isHospitality = Boolean(
    store &&
      (store.businessCategoryCode === "RESTAURANT_CAFE" ||
        store.businessCategoryCode === "HOTEL_RESORT" ||
        (feat?.enableTablesKot && !feat?.hasLooseWeight))
  );

  const [alerts, dueCustomers, reminders, monthReport, liveKots] = await Promise.all([
    isHospitality
      ? Promise.resolve({ expiryAlerts: [], reorderAlerts: [] })
      : computeStoreAlerts(storeId),
    prisma.customer.findMany({
      where: { storeId, balanceDue: { gt: 0 } },
      orderBy: [{ balanceDue: "desc" }, { updatedAt: "asc" }],
      take: 25,
      select: {
        id: true,
        name: true,
        phone: true,
        partyType: true,
        balanceDue: true,
        updatedAt: true,
      },
    }),
    prisma.storeReminder.findMany({
      where: {
        OR: [{ storeId }, { storeId: null }],
        status: { in: ["PENDING", "SENT"] },
      },
      orderBy: [{ dueAt: "asc" }, { createdAt: "desc" }],
      take: 20,
    }),
    buildStoreReportsPayload(storeId, { preset: "month" }),
    isHospitality
      ? prisma.kitchenOrder.findMany({
          where: {
            storeId,
            invoiceId: null,
            status: { in: ["PREPARING", "READY"] },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        })
      : Promise.resolve([]),
  ]);

  const now = new Date();
  const lastDayOfMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    0
  ).getDate();
  const daysLeftInMonth = lastDayOfMonth - now.getDate();

  const expiredItems = alerts.expiryAlerts.filter((e) => e.daysUntilExpiry < 0);
  const exp7Days = alerts.expiryAlerts.filter(
    (e) => e.daysUntilExpiry >= 0 && e.daysUntilExpiry <= 7
  );
  const exp15Days = alerts.expiryAlerts.filter(
    (e) => e.daysUntilExpiry > 7 && e.daysUntilExpiry <= 15
  );
  const exp30Days = alerts.expiryAlerts.filter(
    (e) => e.daysUntilExpiry > 15 && e.daysUntilExpiry <= 30
  );

  const curMonthComp = monthReport.monthlyComparison[0] ?? null;

  return NextResponse.json(
    {
      isHospitality,
      totalUnread:
        expiredItems.length +
        exp7Days.length +
        exp15Days.length +
        exp30Days.length +
        alerts.reorderAlerts.length +
        dueCustomers.length +
        reminders.length +
        liveKots.length +
        (daysLeftInMonth <= 5 ? 1 : 0),
      hospitalityOrdersSummary: {
        count: liveKots.length,
        orders: liveKots.map((k) => ({
          id: k.id,
          kotNo: k.kotNo,
          tableName: k.tableName,
          customerName: k.customerName,
          customerPhone: k.customerPhone,
          status: k.status,
          notes: k.notes,
          totalAmount: Number(k.totalAmount),
          createdAt: k.createdAt.toISOString(),
        })),
      },
      expirySummary: {
        expired: expiredItems.length,
        in7Days: exp7Days.length,
        in15Days: exp15Days.length,
        in30Days: exp30Days.length,
        items: alerts.expiryAlerts.filter((e) => e.daysUntilExpiry <= 30).slice(0, 20),
      },
      lowStockSummary: {
        count: alerts.reorderAlerts.length,
        items: alerts.reorderAlerts.slice(0, 20),
      },
      udhaarDueSummary: {
        count: dueCustomers.length,
        totalDue: dueCustomers.reduce((s, c) => s + Number(c.balanceDue), 0),
        customers: dueCustomers.map((c) => ({
          id: c.id,
          name: c.name,
          phone: c.phone,
          partyType: c.partyType,
          balanceDue: Number(c.balanceDue),
          updatedAt: c.updatedAt.toISOString(),
        })),
      },
      reminders: reminders.map((r) => ({
        id: r.id,
        title: r.title,
        message: r.message,
        type: r.type,
        dueAt: r.dueAt?.toISOString() ?? null,
        targetPhone: r.targetPhone,
        targetName: r.targetName,
        status: r.status,
      })),
      monthlySummary: {
        monthLabel:
          curMonthComp?.monthLabel ??
          now.toLocaleDateString("en-IN", { month: "short", year: "numeric" }),
        daysLeftInMonth,
        isMonthEndWindow: daysLeftInMonth <= 5,
        netSales: monthReport.summary.netSales,
        totalExpenses: monthReport.summary.totalExpenses,
        netProfit: monthReport.summary.netProfit,
        profitMarginPct: monthReport.summary.profitMarginPct,
        profitDeltaPct: curMonthComp?.profitDeltaPct ?? null,
        trend: curMonthComp?.trend ?? "FLAT",
      },
    },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
