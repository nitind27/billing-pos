import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import { ProductsManagerClient } from "@/components/ProductsManagerClient";

const INITIAL_PAGE_SIZE = 25;

export default async function PosProductsPage() {
  const { session, store, businessCategories } = await requirePosContext();
  const [products, totalCount, catGroups, stockAggRows] = await Promise.all([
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
    prisma.$queryRaw<
      Array<{
        totalSkus: bigint | number;
        totalUnits: number | null;
        lowStockCount: bigint | number | null;
        outOfStockCount: bigint | number | null;
        stockValue: number | null;
      }>
    >`
      SELECT
        COUNT(*) AS totalSkus,
        COALESCE(SUM(stockQty), 0) AS totalUnits,
        COALESCE(SUM(CASE WHEN stockQty <= lowStockAt THEN 1 ELSE 0 END), 0) AS lowStockCount,
        COALESCE(SUM(CASE WHEN stockQty <= 0 THEN 1 ELSE 0 END), 0) AS outOfStockCount,
        COALESCE(SUM(stockQty * (CASE WHEN costPrice > 0 THEN costPrice ELSE sellingPrice END)), 0) AS stockValue
      FROM \`product\`
      WHERE storeId = ${store.id} AND isActive = 1
    `,
  ]);

  const agg = stockAggRows[0];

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
        totalSkus: Number(agg?.totalSkus ?? totalCount),
        totalUnits: Number(Number(agg?.totalUnits ?? 0).toFixed(2)),
        lowStockCount: Number(agg?.lowStockCount ?? 0),
        outOfStockCount: Number(agg?.outOfStockCount ?? 0),
        stockValue: Number(Number(agg?.stockValue ?? 0).toFixed(2)),
      }}
    />
  );
}
