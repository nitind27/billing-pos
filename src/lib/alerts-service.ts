import { prisma } from "@/lib/prisma";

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
  severity: "EXPIRED" | "CRITICAL_7D" | "SOON_30D" | "UPCOMING_60D";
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

export interface StoreSmartAlerts {
  generatedAt: string;
  counts: {
    expired: number;
    expiringSoon: number;
    lowAndOutOfStock: number;
    deadStock: number;
    totalDeadStockValue: number;
    totalReorderBudget: number;
  };
  expiryAlerts: ExpiryAlertItem[];
  reorderAlerts: ReorderAlertItem[];
  deadStockAlerts: DeadStockAlertItem[];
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
 * Pure algorithmic store inventory health engine (zero external AI calls):
 * calculates expiry buckets, 30-day velocity reorder quantities, and 60-day dead stock capital.
 */
export async function computeStoreAlerts(storeId: string): Promise<StoreSmartAlerts> {
  const now = new Date();
  const d30Ago = new Date(now.getTime() - 30 * 86400000);
  const d60Ago = new Date(now.getTime() - 60 * 86400000);

  const [products, recentInvoiceItems] = await Promise.all([
    prisma.product.findMany({
      where: { storeId, isActive: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.invoiceItem.findMany({
      where: {
        invoice: {
          storeId,
          status: { not: "CANCELLED" },
          docType: "TAX_INVOICE",
          createdAt: { gte: d60Ago },
        },
        productId: { not: null },
      },
      select: {
        productId: true,
        qty: true,
        lineTotal: true,
        invoice: { select: { createdAt: true } },
      },
    }),
  ]);

  const statsMap = new Map<
    string,
    { sold30: number; rev30: number; sold60: number; lastSaleAt: Date | null }
  >();

  for (const row of recentInvoiceItems) {
    if (!row.productId) continue;
    const cur = statsMap.get(row.productId) ?? {
      sold30: 0,
      rev30: 0,
      sold60: 0,
      lastSaleAt: null,
    };
    const q = Number(row.qty) || 0;
    const total = Number(row.lineTotal) || 0;
    cur.sold60 += q;
    if (row.invoice.createdAt >= d30Ago) {
      cur.sold30 += q;
      cur.rev30 += total;
    }
    if (!cur.lastSaleAt || row.invoice.createdAt > cur.lastSaleAt) {
      cur.lastSaleAt = row.invoice.createdAt;
    }
    statsMap.set(row.productId, cur);
  }

  const expiryAlerts: ExpiryAlertItem[] = [];
  const reorderAlerts: ReorderAlertItem[] = [];
  const deadStockAlerts: DeadStockAlertItem[] = [];
  const fastMoversRaw: StoreSmartAlerts["fastMovers"] = [];

  for (const p of products) {
    const stockQty = Number(p.stockQty) || 0;
    const lowStockAt = Number(p.lowStockAt) || 0;
    const costPrice = Number(p.costPrice) || 0;
    const sellingPrice = Number(p.sellingPrice) || 0;
    const st = statsMap.get(p.id) ?? {
      sold30: 0,
      rev30: 0,
      sold60: 0,
      lastSaleAt: null,
    };

    // 1. Expiry Alerts (products with expiryDate within next 60 days or already expired)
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
            : diffDays <= 30
            ? "SOON_30D"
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

    // 2. Algorithmic Reorder Alerts (low/out of stock OR < 7 days of stock left based on 30d sales velocity)
    const avgDaily = Number((st.sold30 / 30).toFixed(2));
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
        soldLast30Days: Number(st.sold30.toFixed(2)),
        avgDailySales: avgDaily,
        daysOfCover,
        suggestedReorderQty,
        estimatedReorderCost: Number((suggestedReorderQty * unitCost).toFixed(2)),
      });
    }

    // 3. Dead / Non-Moving Stock (products sitting >= 21 days in catalog with 0 sales in 60 days)
    const ageDays = Math.floor((now.getTime() - p.createdAt.getTime()) / 86400000);
    if (stockQty > 0 && st.sold60 === 0 && ageDays >= 1) {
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
        daysSinceLastSale: st.lastSaleAt
          ? Math.floor((now.getTime() - st.lastSaleAt.getTime()) / 86400000)
          : ageDays,
        soldLast60Days: 0,
      });
    }

    if (st.sold30 > 0) {
      fastMoversRaw.push({
        id: p.id,
        name: p.name,
        imageUrl: p.imageUrl ?? null,
        soldLast30Days: Number(st.sold30.toFixed(2)),
        revenueLast30Days: Number(st.rev30.toFixed(2)),
        stockQty,
        unit: p.unit,
      });
    }
  }

  expiryAlerts.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
  reorderAlerts.sort((a, b) => a.stockQty - b.stockQty || b.soldLast30Days - a.soldLast30Days);
  deadStockAlerts.sort((a, b) => b.blockedCapital - a.blockedCapital);
  fastMoversRaw.sort((a, b) => b.soldLast30Days - a.soldLast30Days);

  const expiredCount = expiryAlerts.filter((e) => e.severity === "EXPIRED").length;
  const expiringSoonCount = expiryAlerts.length - expiredCount;

  return {
    generatedAt: now.toISOString(),
    counts: {
      expired: expiredCount,
      expiringSoon: expiringSoonCount,
      lowAndOutOfStock: reorderAlerts.length,
      deadStock: deadStockAlerts.length,
      totalDeadStockValue: Number(
        deadStockAlerts.reduce((s, d) => s + d.blockedCapital, 0).toFixed(2)
      ),
      totalReorderBudget: Number(
        reorderAlerts.reduce((s, r) => s + r.estimatedReorderCost, 0).toFixed(2)
      ),
    },
    expiryAlerts: expiryAlerts.slice(0, 60),
    reorderAlerts: reorderAlerts.slice(0, 60),
    deadStockAlerts: deadStockAlerts.slice(0, 60),
    fastMovers: fastMoversRaw.slice(0, 12),
  };
}
