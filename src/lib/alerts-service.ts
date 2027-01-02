import { prisma } from "@/lib/prisma";
import { withStoreCache } from "@/lib/server-cache";

export interface ExpiryAlertItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  imageUrl: string | null;
  stockQty: number;
  unit: string;
  sellingPrice: number;
  costPrice: number;
  expiryDate: string;
  daysUntilExpiry: number;
  severity: "EXPIRED" | "CRITICAL_7D" | "SOON_25D" | "UPCOMING_60D";
}

export interface ReorderAlertItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  imageUrl: string | null;
  stockQty: number;
  lowStockAt: number;
  unit: string;
  costPrice: number;
  soldLast30Days: number;
  avgDailySales: number;
  daysOfCover: number | null;
  suggestedReorderQty: number;
  estimatedReorderCost: number;
}

export interface DeadStockAlertItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  imageUrl: string | null;
  stockQty: number;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  blockedCapital: number;
  daysSinceLastSale: number | null;
  soldLast60Days: number;
}

export interface StockWatchItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  imageUrl: string | null;
  stockQty: number;
  lowStockAt: number;
  unit: string;
  costPrice: number;
  sellingPrice: number;
  expiryDate: string | null;
  status: "OUT" | "LOW" | "HEALTHY";
}

export interface StoreSmartAlerts {
  generatedAt: string;
  counts: {
    expired: number;
    expiringSoon: number;
    expiring25Days: number;
    lowAndOutOfStock: number;
    deadStock: number;
    totalDeadStockValue: number;
    totalReorderBudget: number;
    totalActiveSkus: number;
    healthyStock: number;
  };
  expiryAlerts: ExpiryAlertItem[];
  reorderAlerts: ReorderAlertItem[];
  deadStockAlerts: DeadStockAlertItem[];
  allStockItems: StockWatchItem[];
  fastMovers: Array<{
    id: string;
    name: string;
    imageUrl: string | null;
    soldLast30Days: number;
    revenueLast30Days: number;
    stockQty: number;
    unit: string;
  }>;
}

/**
 * Scalable SQL-aggregated store inventory health engine:
 * - Highlights expired & expiring items starting 25 days before expiry (plus 60d radar)
 * - Uses DB groupBy so even 100,000+ invoice items aggregate in milliseconds
 * - Identifies unsold / dead stock locking working capital
 */
export async function computeStoreAlerts(storeId: string): Promise<StoreSmartAlerts> {
  return withStoreCache(`alerts:${storeId}`, storeId, 20_000, async () =>
    computeStoreAlertsUncached(storeId)
  );
}

async function computeStoreAlertsUncached(storeId: string): Promise<StoreSmartAlerts> {
  const now = new Date();
  const d30Ago = new Date(now.getTime() - 30 * 86400000);
  const d60Ago = new Date(now.getTime() - 60 * 86400000);

  const [products, agg30, agg60] = await Promise.all([
    prisma.product.findMany({
      where: { storeId, isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        category: true,
        imageUrl: true,
        stockQty: true,
        lowStockAt: true,
        costPrice: true,
        sellingPrice: true,
        unit: true,
        expiryDate: true,
        createdAt: true,
      },
    }),
    prisma.invoiceItem.groupBy({
      by: ["productId"],
      where: {
        productId: { not: null },
        invoice: {
          storeId,
          status: { not: "CANCELLED" },
          docType: "TAX_INVOICE",
          createdAt: { gte: d30Ago },
        },
      },
      _sum: { qty: true, lineTotal: true },
    }),
    prisma.invoiceItem.groupBy({
      by: ["productId"],
      where: {
        productId: { not: null },
        invoice: {
          storeId,
          status: { not: "CANCELLED" },
          docType: "TAX_INVOICE",
          createdAt: { gte: d60Ago },
        },
      },
      _sum: { qty: true },
    }),
  ]);

  const map30 = new Map<string, { sold30: number; rev30: number }>();
  for (const row of agg30) {
    if (!row.productId) continue;
    map30.set(row.productId, {
      sold30: Number(row._sum.qty ?? 0),
      rev30: Number(row._sum.lineTotal ?? 0),
    });
  }

  const map60 = new Map<string, number>();
  for (const row of agg60) {
    if (!row.productId) continue;
    map60.set(row.productId, Number(row._sum.qty ?? 0));
  }

  const expiryAlerts: ExpiryAlertItem[] = [];
  const reorderAlerts: ReorderAlertItem[] = [];
  const deadStockAlerts: DeadStockAlertItem[] = [];
  const allStockItems: StockWatchItem[] = [];
  const fastMoversRaw: StoreSmartAlerts["fastMovers"] = [];

  for (const p of products) {
    const stockQty = Number(p.stockQty) || 0;
    const lowStockAt = Number(p.lowStockAt) || 0;
    const costPrice = Number(p.costPrice) || 0;
    const sellingPrice = Number(p.sellingPrice) || 0;
    const st30 = map30.get(p.id) ?? { sold30: 0, rev30: 0 };
    const sold60 = map60.get(p.id) ?? 0;

    const stockStatus: StockWatchItem["status"] =
      stockQty <= 0 ? "OUT" : stockQty <= lowStockAt ? "LOW" : "HEALTHY";
    allStockItems.push({
      id: p.id,
      name: p.name,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      imageUrl: p.imageUrl ?? null,
      stockQty,
      lowStockAt,
      unit: p.unit,
      costPrice,
      sellingPrice,
      expiryDate: p.expiryDate ? p.expiryDate.toISOString() : null,
      status: stockStatus,
    });

    // 1. Expiry Alerts (starting 25 days before expiry as urgent, plus 60d upcoming)
    if (p.expiryDate && stockQty > 0) {
      const diffDays = Math.ceil(
        (p.expiryDate.getTime() - now.getTime()) / 86400000
      );
      if (diffDays <= 60) {
        const severity: ExpiryAlertItem["severity"] =
          diffDays < 0
            ? "EXPIRED"
            : diffDays <= 7
            ? "CRITICAL_7D"
            : diffDays <= 25
            ? "SOON_25D"
            : "UPCOMING_60D";
        expiryAlerts.push({
          id: p.id,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          category: p.category,
          imageUrl: p.imageUrl ?? null,
          stockQty,
          unit: p.unit,
          sellingPrice,
          costPrice,
          expiryDate: p.expiryDate.toISOString(),
          daysUntilExpiry: diffDays,
          severity,
        });
      }
    }

    // 2. Algorithmic Reorder Alerts (low/out of stock OR < 7 days cover)
    const avgDaily = Number((st30.sold30 / 30).toFixed(2));
    const daysOfCover =
      avgDaily > 0 ? Math.max(0, Math.round(stockQty / avgDaily)) : null;

    if (stockQty <= lowStockAt || (daysOfCover !== null && daysOfCover <= 7)) {
      const target14DayQty = Math.ceil(avgDaily * 14);
      const minBuffer = Math.max(lowStockAt * 2, 10);
      const suggestedReorderQty = Math.max(
        1,
        Math.ceil(Math.max(target14DayQty, minBuffer) - stockQty)
      );
      const unitCost = costPrice > 0 ? costPrice : sellingPrice * 0.75;
      reorderAlerts.push({
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        category: p.category,
        imageUrl: p.imageUrl ?? null,
        stockQty,
        lowStockAt,
        unit: p.unit,
        costPrice: unitCost,
        soldLast30Days: Number(st30.sold30.toFixed(2)),
        avgDailySales: avgDaily,
        daysOfCover,
        suggestedReorderQty,
        estimatedReorderCost: Number((suggestedReorderQty * unitCost).toFixed(2)),
      });
    }

    // 3. Dead / Non-Selling Stock (in stock with zero sales in 60 days)
    const ageDays = Math.floor((now.getTime() - p.createdAt.getTime()) / 86400000);
    if (stockQty > 0 && sold60 === 0 && ageDays >= 0) {
      const unitCost = costPrice > 0 ? costPrice : sellingPrice * 0.7;
      deadStockAlerts.push({
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        category: p.category,
        imageUrl: p.imageUrl ?? null,
        stockQty,
        unit: p.unit,
        costPrice: unitCost,
        sellingPrice,
        blockedCapital: Number((stockQty * unitCost).toFixed(2)),
        daysSinceLastSale: ageDays,
        soldLast60Days: 0,
      });
    }

    if (st30.sold30 > 0) {
      fastMoversRaw.push({
        id: p.id,
        name: p.name,
        imageUrl: p.imageUrl ?? null,
        soldLast30Days: Number(st30.sold30.toFixed(2)),
        revenueLast30Days: Number(st30.rev30.toFixed(2)),
        stockQty,
        unit: p.unit,
      });
    }
  }

  expiryAlerts.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
  reorderAlerts.sort(
    (a, b) => a.stockQty - b.stockQty || b.soldLast30Days - a.soldLast30Days
  );
  deadStockAlerts.sort((a, b) => b.blockedCapital - a.blockedCapital);
  fastMoversRaw.sort((a, b) => b.soldLast30Days - a.soldLast30Days);

  const expiredCount = expiryAlerts.filter((e) => e.severity === "EXPIRED").length;
  const expiring25DaysCount = expiryAlerts.filter(
    (e) => e.daysUntilExpiry >= 0 && e.daysUntilExpiry <= 25
  ).length;
  const healthyStockCount = allStockItems.filter((i) => i.status === "HEALTHY").length;

  allStockItems.sort(
    (a, b) => a.stockQty - b.stockQty || a.name.localeCompare(b.name)
  );

  return {
    generatedAt: now.toISOString(),
    counts: {
      expired: expiredCount,
      expiringSoon: expiring25DaysCount,
      expiring25Days: expiring25DaysCount,
      lowAndOutOfStock: reorderAlerts.length,
      deadStock: deadStockAlerts.length,
      totalDeadStockValue: Number(
        deadStockAlerts.reduce((s, d) => s + d.blockedCapital, 0).toFixed(2)
      ),
      totalReorderBudget: Number(
        reorderAlerts.reduce((s, r) => s + r.estimatedReorderCost, 0).toFixed(2)
      ),
      totalActiveSkus: allStockItems.length,
      healthyStock: healthyStockCount,
    },
    expiryAlerts: expiryAlerts.slice(0, 200),
    reorderAlerts: reorderAlerts.slice(0, 200),
    deadStockAlerts: deadStockAlerts.slice(0, 200),
    allStockItems: allStockItems.slice(0, 400),
    fastMovers: fastMoversRaw.slice(0, 12),
  };
}
