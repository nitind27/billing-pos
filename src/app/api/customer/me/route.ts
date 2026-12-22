import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { getCustomerSession, signCustomerToken } from "@/lib/auth";
import {
  getCustomerCrossStoreSummary,
  serializeCustomerAccount,
} from "@/lib/customer-account-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const account = await prisma.customerAccount.findUnique({
    where: { id: session.customerId },
  });
  if (!account || !account.isActive) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const summary = await getCustomerCrossStoreSummary(account.phone);
  return NextResponse.json({
    customer: serializeCustomerAccount(account),
    summary,
  });
}

export async function PATCH(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const account = await prisma.customerAccount.findUnique({
      where: { id: session.customerId },
    });
    if (!account) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    const name =
      typeof body?.name === "string" && body.name.trim().length >= 2
        ? body.name.trim()
        : undefined;
    const emailRaw =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : undefined;
    const city =
      typeof body?.city === "string" ? body.city.trim() || null : undefined;
    const address =
      typeof body?.address === "string" ? body.address.trim() || null : undefined;
    const photoUrl =
      body?.photoUrl === null
        ? null
        : typeof body?.photoUrl === "string"
        ? body.photoUrl.trim() || null
        : undefined;

    let passwordHash: string | undefined;
    if (typeof body?.newPassword === "string" && body.newPassword.length > 0) {
      if (body.newPassword.length < 6) {
        return NextResponse.json(
          { error: "New password must be at least 6 characters." },
          { status: 400 }
        );
      }
      if (typeof body?.currentPassword === "string") {
        const ok = await bcrypt.compare(body.currentPassword, account.passwordHash);
        if (!ok) {
          return NextResponse.json(
            { error: "Current password is incorrect." },
            { status: 400 }
          );
        }
      }
      passwordHash = await bcrypt.hash(body.newPassword, 10);
    }

    const updated = await prisma.customerAccount.update({
      where: { id: account.id },
      data: {
        ...(name ? { name } : {}),
        ...(emailRaw !== undefined
          ? { email: emailRaw && emailRaw.includes("@") ? emailRaw : null }
          : {}),
        ...(city !== undefined ? { city } : {}),
        ...(address !== undefined ? { address } : {}),
        ...(photoUrl !== undefined ? { photoUrl } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
    });

    const [token, summary] = await Promise.all([
      signCustomerToken({
        customerId: updated.id,
        phone: updated.phone,
        name: updated.name,
        email: updated.email,
      }),
      getCustomerCrossStoreSummary(updated.phone),
    ]);

    return NextResponse.json({
      token,
      customer: serializeCustomerAccount(updated),
      summary,
    });
  } catch (err) {
    console.error("Update customer profile error:", err);
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}
