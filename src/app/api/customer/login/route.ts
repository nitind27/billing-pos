import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { normalizePhone10, signCustomerToken } from "@/lib/auth";
import {
  getCustomerCrossStoreSummary,
  serializeCustomerAccount,
} from "@/lib/customer-account-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  await ensureOfflineSyncTable();
  try {
    const body = await request.json();
    const identifier = String(
      body?.phone ?? body?.identifier ?? body?.email ?? ""
    ).trim();
    const password = String(body?.password ?? "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Contact number (or email) and password are required." },
        { status: 400 }
      );
    }

    const isEmail = identifier.includes("@");
    const phone = isEmail ? "" : normalizePhone10(identifier);

    const account = isEmail
      ? await prisma.customerAccount.findFirst({
          where: { email: identifier.toLowerCase() },
        })
      : await prisma.customerAccount.findUnique({
          where: { phone },
        });

    if (!account || !account.isActive) {
      return NextResponse.json(
        { error: "Invalid contact number or password." },
        { status: 401 }
      );
    }

    const valid = await bcrypt.compare(password, account.passwordHash);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid contact number or password." },
        { status: 401 }
      );
    }

    const updated = await prisma.customerAccount.update({
      where: { id: account.id },
      data: { lastLoginAt: new Date() },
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
    console.error("Customer login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in." },
      { status: 500 }
    );
  }
}
