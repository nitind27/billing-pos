import { redirect } from "next/navigation";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { ensureAndListBusinessCategories, hydrateStoreCategoryFeatures } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";

export async function requirePosContext() {
  const session = await getSession();
  if (!session) redirect("/login");

  const storeId = await getEffectiveStoreId(session);
  if (!storeId) {
    if (session.role === "SUPER_ADMIN") redirect("/admin");
    redirect("/login");
  }

  await ensureOfflineSyncTable();

  const [store, businessCategories] = await Promise.all([
    prisma.store.findUnique({
      where: { id: storeId },
      include: { plan: true },
    }),
    ensureAndListBusinessCategories(),
  ]);

  if (!store) {
    if (session.role === "SUPER_ADMIN") redirect("/admin");
    redirect("/login");
  }

  const categoryFeatures = await hydrateStoreCategoryFeatures(
    store,
    session.userId
  );
  if (session.role !== "SUPER_ADMIN" && categoryFeatures.allowWebAccess === false) {
    redirect("/login?err=web_blocked");
  }

  return {
    session,
    store: {
      ...serializeStore(store),
      categoryFeatures,
    },
    businessCategories,
  };
}
