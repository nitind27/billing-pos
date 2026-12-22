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
    const name = String(body?.name ?? "").trim();
    const phone = normalizePhone10(String(body?.phone ?? ""));
    const password = String(body?.password ?? "");
    const emailRaw = String(body?.email ?? "").trim().toLowerCase();
    const email = emailRaw && emailRaw.includes("@") ? emailRaw : null;
    const city = String(body?.city ?? "").trim() || null;
    const address = String(body?.address ?? "").trim() || null;
    const photoUrl =
      typeof body?.photoUrl === "string" && body.photoUrl.trim()
        ? body.photoUrl.trim()
        : null;

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Please enter your full name." },
        { status: 400 }
      );
    }
    if (phone.length < 10) {
      return NextResponse.json(
        { error: "Please enter a valid 10-digit mobile contact number." },
        { status: 400 }
      );
    }
    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters." },
        { status: 400 }
      );
    }

    const existing = await prisma.customerAccount.findUnique({
      where: { phone },
    });
    if (existing) {
      return NextResponse.json(
        {
          error: `Contact number ${phone} is already registered. Please Sign In instead.`,
        },
        { status: 409 }
      );
    }

    if (email) {
      const emailOwner = await prisma.customerAccount.findFirst({
        where: { email },
        select: { id: true },
      });
      if (emailOwner) {
        return NextResponse.json(
          { error: `Email "${email}" is already used by another customer account.` },
          { status: 409 }
        );
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await prisma.customerAccount.create({
      data: {
        name,
        phone,
        email,
        city,
        address,
        photoUrl,
        passwordHash,
        isActive: true,
        lastLoginAt: new Date(),
      },
    });

    const [token, summary] = await Promise.all([
      signCustomerToken({
        customerId: created.id,
        phone: created.phone,
        name: created.name,
        email: created.email,
      }),
      getCustomerCrossStoreSummary(created.phone),
    ]);

    return NextResponse.json(
      {
        token,
        customer: serializeCustomerAccount(created),
        summary,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Customer register error:", err);
    return NextResponse.json(
      { error: "Failed to register customer account." },
      { status: 500 }
    );
  }
}
