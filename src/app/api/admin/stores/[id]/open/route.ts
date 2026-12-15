import { NextResponse } from "next/server";
import {
  ACTIVE_STORE_COOKIE_NAME,
  getSession,
  isSecureRequest,
} from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const store = await prisma.store.findUnique({ where: { id } });

  if (!store) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }

  const response = NextResponse.json({
    store: serializeStore(store),
    redirectTo: "/pos",
  });

  response.cookies.set(ACTIVE_STORE_COOKIE_NAME, store.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureRequest(request),
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
