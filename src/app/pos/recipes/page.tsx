import { RecipesClient } from "@/components/RecipesClient";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";

export default async function PosRecipesPage() {
  const { store } = await requirePosContext();
  await ensureOfflineSyncTable();

  const [recipes, products] = await Promise.all([
    prisma.recipeIngredient.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
    }),
    prisma.product.findMany({
      where: { storeId: store.id, isActive: true },
      select: {
        id: true,
        name: true,
        unit: true,
        stockQty: true,
        costPrice: true,
        sellingPrice: true,
        isRawMaterial: true,
        category: true,
      },
      orderBy: { name: "asc" },
    }),
  ]);

  const prodMap = new Map(products.map((p) => [p.id, p]));

  return (
    <RecipesClient
      initialRecipes={recipes.map((r) => {
        const fin = prodMap.get(r.finishedProductId);
        const raw = prodMap.get(r.rawProductId);
        return {
          id: r.id,
          storeId: r.storeId,
          finishedProductId: r.finishedProductId,
          rawProductId: r.rawProductId,
          rawQtyPerUnit: Number(r.rawQtyPerUnit),
          unit: r.unit,
          finishedProductName: fin?.name ?? "Deleted Item",
          rawProductName: raw?.name ?? "Deleted Raw Material",
          rawStockQty: Number(raw?.stockQty ?? 0),
          rawCostPrice: Number(raw?.costPrice ?? 0),
        };
      })}
      products={products.map((p) => ({
        ...p,
        stockQty: Number(p.stockQty),
        costPrice: Number(p.costPrice),
        sellingPrice: Number(p.sellingPrice),
      }))}
    />
  );
}
