import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getEffectiveStoreId,
  getSession,
  isSecureRequest,
  signAuthToken,
} from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const storeId = await getEffectiveStoreId(session);
  const [user, store] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, email: true, phone: true, role: true, storeId: true },
    }),
    storeId
      ? prisma.store.findUnique({ where: { id: storeId }, include: { plan: true } })
      : null,
  ]);
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  return NextResponse.json({
    profile: user,
    store: store ? serializeStore(store) : null,
  });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const user = await prisma.user.findUnique({ where: { id: session.userId } });
    if (!user) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const nextName =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : user.name;
    const nextPhone =
      typeof body.phone === "string" ? body.phone.trim() || null : user.phone;

    let passwordHash: string | undefined;
    if (typeof body.newPassword === "string" && body.newPassword.trim()) {
      if (body.newPassword.trim().length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      if (typeof body.currentPassword === "string" && body.currentPassword.length > 0) {
        const ok = await bcrypt.compare(body.currentPassword, user.passwordHash);
        if (!ok) {
          return NextResponse.json(
            { error: "Current password is incorrect." },
            { status: 400 }
          );
        }
      }
      passwordHash = await bcrypt.hash(body.newPassword.trim(), 10);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: nextName,
        phone: nextPhone,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: { id: true, name: true, email: true, phone: true, role: true, storeId: true },
    });

    const token = await signAuthToken({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
      storeId: updated.storeId,
    });

    const res = NextResponse.json({ ok: true, profile: updated });
    res.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return res;
  } catch (error) {
    console.error("Update profile error:", error);
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}
