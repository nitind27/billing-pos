import { redirect } from "next/navigation";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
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

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { plan: true },
  });

  if (!store) {
    if (session.role === "SUPER_ADMIN") redirect("/admin");
    redirect("/login");
  }

  return {
    session,
    store: serializeStore(store),
  };
}
