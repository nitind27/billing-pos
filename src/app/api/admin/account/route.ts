import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getSession,
  isSecureRequest,
  signAuthToken,
} from "@/lib/auth";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Admin user not found." }, { status: 404 });
  }

  return NextResponse.json({ account: user });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
    });

    if (!user || user.role !== "SUPER_ADMIN") {
      return NextResponse.json({ error: "Admin user not found." }, { status: 404 });
    }

    const nextName =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim()
        : user.name;
    const nextPhone =
      typeof body.phone === "string" ? body.phone.trim() || null : user.phone;

    const rawEmail =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : user.email;
    const emailChanged = rawEmail !== user.email.toLowerCase();

    if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid Super Admin login email address." },
        { status: 400 }
      );
    }

    const rawNewPassword =
      typeof body.newPassword === "string" ? body.newPassword : "";
    const rawConfirmPassword =
      typeof body.confirmPassword === "string" ? body.confirmPassword : "";
    const rawCurrentPassword =
      typeof body.currentPassword === "string" ? body.currentPassword : "";
    const wantsPasswordChange = rawNewPassword.trim().length > 0;

    if (wantsPasswordChange) {
      if (rawNewPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters long." },
          { status: 400 }
        );
      }
      if (rawConfirmPassword && rawNewPassword !== rawConfirmPassword) {
        return NextResponse.json(
          { error: "New password and confirm password do not match." },
          { status: 400 }
        );
      }
    }

    // Require current password verification whenever email or password changes
    if (emailChanged || wantsPasswordChange) {
      if (!rawCurrentPassword) {
        return NextResponse.json(
          {
            error:
              "Please enter your Current Password to change Super Admin email or password.",
          },
          { status: 400 }
        );
      }
      const passwordOk = await bcrypt.compare(
        rawCurrentPassword,
        user.passwordHash
      );
      if (!passwordOk) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
    }

    if (emailChanged) {
      const existingOwner = await prisma.user.findUnique({
        where: { email: rawEmail },
        select: { id: true },
      });
      if (existingOwner && existingOwner.id !== user.id) {
        return NextResponse.json(
          { error: "Another account already uses this email address." },
          { status: 409 }
        );
      }
    }

    const passwordHash = wantsPasswordChange
      ? await bcrypt.hash(rawNewPassword, 10)
      : undefined;

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        name: nextName,
        phone: nextPhone,
        email: rawEmail,
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        storeId: true,
      },
    });

    // Re-issue auth cookie so Super Admin stays signed in with updated email/name
    const token = await signAuthToken({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
      storeId: updated.storeId,
    });

    const parts: string[] = [];
    if (emailChanged) parts.push("login email");
    if (wantsPasswordChange) parts.push("password");
    if (nextName !== user.name || nextPhone !== user.phone) parts.push("profile");
    const message =
      parts.length > 0
        ? `Super Admin ${parts.join(", ")} updated successfully.`
        : "Super Admin account saved.";

    const response = NextResponse.json({
      ok: true,
      message,
      account: updated,
    });

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: isSecureRequest(request),
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return response;
  } catch (error) {
    console.error("Super Admin account update error:", error);
    return NextResponse.json(
      { error: "Unable to update Super Admin account settings." },
      { status: 500 }
    );
  }
}
