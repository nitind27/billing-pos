import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import { PosBillingClient } from "@/components/PosBillingClient";

const INITIAL_PAGE_SIZE = 24;

export default async function PosBillingCounterPage() {
  const { store, businessCategories } = await requirePosContext();
  const [products, totalCount, catGroups] = await Promise.all([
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
    }),
  ]);

  return (
    <PosBillingClient
      store={store}
      businessCategories={businessCategories}
      initialProducts={products.map(serializeProduct)}
      initialTotalCount={totalCount}
      initialHasMore={totalCount > INITIAL_PAGE_SIZE}
      initialCategoryCounts={catGroups.map((g) => ({
        category: g.category,
        count: g._count.id,
      }))}
    />
  );
}
