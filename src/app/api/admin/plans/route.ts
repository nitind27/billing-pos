import { NextResponse } from "next/server";
import type { PlanInterval } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializePlan } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const plans = await prisma.subscriptionPlan.findMany({
    orderBy: [{ price: "asc" }, { createdAt: "asc" }],
    include: {
      _count: { select: { stores: true } },
    },
  });

  return NextResponse.json({
    plans: plans.map(serializePlan),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await request.json();
    const name = String(body?.name ?? "").trim();
    const code = String(body?.code ?? name)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_");

    if (!name || !code) {
      return NextResponse.json(
        { error: "Plan name and code are required." },
        { status: 400 }
      );
    }

    const existing = await prisma.subscriptionPlan.findUnique({
      where: { code },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A plan with this code already exists." },
        { status: 409 }
      );
    }

    const interval: PlanInterval = ["MONTHLY", "YEARLY", "LIFETIME"].includes(
      body?.interval
    )
      ? body.interval
      : "MONTHLY";

    const created = await prisma.subscriptionPlan.create({
      data: {
        name,
        code,
        description: String(body?.description ?? "").trim() || null,
        price: Math.max(0, Number(body?.price ?? 0) || 0),
        interval,
        durationDays: Math.max(1, Math.floor(Number(body?.durationDays ?? 30) || 30)),
        maxProducts: Math.max(10, Math.floor(Number(body?.maxProducts ?? 1000) || 1000)),
        maxBillsPerMonth: Math.max(
          50,
          Math.floor(Number(body?.maxBillsPerMonth ?? 5000) || 5000)
        ),
        allowWhatsapp: body?.allowWhatsapp !== false,
        allowSms: body?.allowSms !== false,
        allowCreditLedger: body?.allowCreditLedger !== false,
        allowBarcodeTags: body?.allowBarcodeTags !== false,
        isActive: true,
      },
      include: { _count: { select: { stores: true } } },
    });

    return NextResponse.json(
      { plan: serializePlan(created) },
      { status: 201 }
    );
  } catch (error) {
    console.error("Create plan error:", error);
    return NextResponse.json(
      { error: "Failed to create subscription plan." },
      { status: 500 }
    );
  }
}
