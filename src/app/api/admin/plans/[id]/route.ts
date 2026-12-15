import { NextResponse } from "next/server";
import type { PlanInterval } from "@prisma/client";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializePlan } from "@/lib/serializers";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();

    let nextCode: string | undefined;
    if (typeof body.code === "string" && body.code.trim()) {
      nextCode = body.code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, "_");
      const conflict = await prisma.subscriptionPlan.findFirst({
        where: { code: nextCode, NOT: { id } },
      });
      if (conflict) {
        return NextResponse.json(
          { error: "Another plan already uses this code." },
          { status: 409 }
        );
      }
    }

    const updated = await prisma.subscriptionPlan.update({
      where: { id },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(nextCode ? { code: nextCode } : {}),
        ...(typeof body.description === "string"
          ? { description: body.description.trim() || null }
          : {}),
        ...(body.price !== undefined
          ? { price: Math.max(0, Number(body.price) || 0) }
          : {}),
        ...(body.interval &&
        ["MONTHLY", "YEARLY", "LIFETIME"].includes(body.interval)
          ? { interval: body.interval as PlanInterval }
          : {}),
        ...(body.durationDays !== undefined
          ? {
              durationDays: Math.max(
                1,
                Math.floor(Number(body.durationDays) || 30)
              ),
            }
          : {}),
        ...(body.maxProducts !== undefined
          ? {
              maxProducts: Math.max(
                10,
                Math.floor(Number(body.maxProducts) || 100)
              ),
            }
          : {}),
        ...(body.maxBillsPerMonth !== undefined
          ? {
              maxBillsPerMonth: Math.max(
                50,
                Math.floor(Number(body.maxBillsPerMonth) || 500)
              ),
            }
          : {}),
        ...(typeof body.allowWhatsapp === "boolean"
          ? { allowWhatsapp: body.allowWhatsapp }
          : {}),
        ...(typeof body.allowSms === "boolean"
          ? { allowSms: body.allowSms }
          : {}),
        ...(typeof body.allowCreditLedger === "boolean"
          ? { allowCreditLedger: body.allowCreditLedger }
          : {}),
        ...(typeof body.allowBarcodeTags === "boolean"
          ? { allowBarcodeTags: body.allowBarcodeTags }
          : {}),
        ...(typeof body.isActive === "boolean"
          ? { isActive: body.isActive }
          : {}),
      },
      include: { _count: { select: { stores: true } } },
    });

    return NextResponse.json({ plan: serializePlan(updated) });
  } catch (error) {
    console.error("Update plan error:", error);
    return NextResponse.json(
      { error: "Failed to update subscription plan." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const force = searchParams.get("force") === "true";

    const existing = await prisma.subscriptionPlan.findUnique({
      where: { id },
      include: { _count: { select: { stores: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plan not found." }, { status: 404 });
    }

    if (existing._count.stores > 0 && !force) {
      return NextResponse.json(
        {
          error: `"${existing.name}" is currently assigned to ${existing._count.stores} store(s).`,
          assignedCount: existing._count.stores,
          requiresForce: true,
        },
        { status: 409 }
      );
    }

    await prisma.$transaction(async (tx) => {
      if (existing._count.stores > 0) {
        await tx.store.updateMany({
          where: { planId: id },
          data: { planId: null },
        });
      }
      await tx.subscriptionPlan.delete({ where: { id } });
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete plan error:", error);
    return NextResponse.json(
      { error: "Failed to delete subscription plan." },
      { status: 500 }
    );
  }
}
