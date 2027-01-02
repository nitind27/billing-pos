import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import { ProductsManagerClient } from "@/components/ProductsManagerClient";

const INITIAL_PAGE_SIZE = 25;

export default async function PosProductsPage() {
  const { session, store, businessCategories } = await requirePosContext();
  const [products, totalCount, catGroups, allStockStats] = await Promise.all([
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true },
      orderBy: [{ category: "asc" }, { name: "asc" }],
      take: INITIAL_PAGE_SIZE,
    }),
    prisma.product.count({
      where: { storeId: store.id, isActive: true },
    }),
    prisma.product.groupBy({
      by: ["category"],
      where: { storeId: store.id, isActive: true },
      _count: { id: true },
      _sum: { stockQty: true },
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true },
      select: {
        stockQty: true,
        lowStockAt: true,
        costPrice: true,
        sellingPrice: true,
      },
    }),
  ]);

  let totalUnits = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let stockValue = 0;

  for (const s of allStockStats) {
    const qty = Number(s.stockQty);
    const lowAt = Number(s.lowStockAt);
    const unitCost =
      Number(s.costPrice) > 0 ? Number(s.costPrice) : Number(s.sellingPrice);
    totalUnits += qty;
    stockValue += qty * unitCost;
    if (qty <= 0) outOfStockCount += 1;
    if (qty <= lowAt) lowStockCount += 1;
  }

  return (
    <ProductsManagerClient
      currentUserId={session.userId}
      store={store}
      businessCategories={businessCategories}
      initialProducts={products.map(serializeProduct)}
      initialTotalCount={totalCount}
      initialHasMore={totalCount > INITIAL_PAGE_SIZE}
      initialCategoryCounts={catGroups.map((g) => ({
        category: g.category,
        count: g._count.id,
        units: Number(g._sum.stockQty ?? 0),
      }))}
      initialStockSummary={{
        totalSkus: allStockStats.length,
        totalUnits: Number(totalUnits.toFixed(2)),
        lowStockCount,
        outOfStockCount,
        stockValue: Number(stockValue.toFixed(2)),
      }}
    />
  );
}
