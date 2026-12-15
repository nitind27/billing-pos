import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const activeStoreId = await getEffectiveStoreId(session);
  let activeStore = null;

  if (activeStoreId) {
    const store = await prisma.store.findUnique({
      where: { id: activeStoreId },
    });
    if (store) {
      activeStore = serializeStore(store);
    }
  }

  return NextResponse.json({
    user: session,
    activeStore,
  });
}
