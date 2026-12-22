import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeCoupon } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableCrmLoyalty));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "CRM Loyalty & Coupons module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  const [customers, coupons] = await Promise.all([
    prisma.customer.findMany({
      where: { storeId, partyType: "CUSTOMER" },
      orderBy: [{ loyaltyPoints: "desc" }, { totalBilled: "desc" }],
      take: 100,
      include: { _count: { select: { invoices: true } } },
    }),
    prisma.coupon.findMany({
      where: { storeId },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const serializedCust = customers.map((c) => ({
    id: c.id,
    name: c.name,
    phone: c.phone,
    totalBilled: Number(c.totalBilled),
    totalPaid: Number(c.totalPaid),
    balanceDue: Number(c.balanceDue),
    loyaltyPoints: c.loyaltyPoints,
    walletBalance: Number(c.walletBalance),
    visitCount: c.visitCount,
    isFixed: c.isFixed,
    invoiceCount: c._count.invoices,
  }));

  return NextResponse.json({
    customers: serializedCust,
    coupons: coupons.map(serializeCoupon),
    summary: {
      totalCustomers: serializedCust.length,
      repeatCustomers: serializedCust.filter((c) => c.visitCount > 1 || c.invoiceCount > 1).length,
      totalLoyaltyPoints: serializedCust.reduce((s, c) => s + c.loyaltyPoints, 0),
      activeCoupons: coupons.filter((c) => c.isActive).length,
    },
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableCrmLoyalty));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "CRM Loyalty & Coupons module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const action = String(body?.action ?? "CREATE_COUPON");

    if (action === "VALIDATE_COUPON") {
      const code = String(body?.code ?? "").trim().toUpperCase();
      const orderTotal = Math.max(
        0,
        Number(body?.orderTotal ?? body?.subtotal ?? 0) || 0
      );
      const coupon = await prisma.coupon.findFirst({
        where: { storeId, code, isActive: true },
      });
      if (!coupon) {
        return NextResponse.json({ error: "Invalid or inactive coupon code." }, { status: 404 });
      }
      if (orderTotal < Number(coupon.minOrderAmount)) {
        return NextResponse.json(
          { error: `Minimum order of ₹${Number(coupon.minOrderAmount)} required.` },
          { status: 400 }
        );
      }
      const rawDisc =
        coupon.discountType === "PERCENT"
          ? (orderTotal * Number(coupon.discountValue)) / 100
          : Number(coupon.discountValue);
      const maxD = Number(coupon.maxDiscount);
      const discountAmount = Number(
        (maxD > 0 ? Math.min(rawDisc, maxD) : rawDisc).toFixed(2)
      );
      return NextResponse.json({
        coupon: serializeCoupon(coupon),
        discountAmount,
      });
    }

    if (action === "TOGGLE_COUPON") {
      const id = String(body?.id ?? "");
      const coupon = await prisma.coupon.findFirst({ where: { id, storeId } });
      if (!coupon) return NextResponse.json({ error: "Coupon not found." }, { status: 404 });
      const updated = await prisma.coupon.update({
        where: { id },
        data: { isActive: !coupon.isActive },
      });
      return NextResponse.json({ coupon: serializeCoupon(updated) });
    }

    if (action === "DELETE_COUPON") {
      const id = String(body?.id ?? "");
      await prisma.coupon.deleteMany({ where: { id, storeId } });
      return NextResponse.json({ ok: true });
    }

    if (action === "ADJUST_POINTS") {
      const customerId = String(body?.customerId ?? "");
      const delta = Math.trunc(Number(body?.delta ?? 0) || 0);
      const cust = await prisma.customer.findFirst({ where: { id: customerId, storeId } });
      if (!cust) return NextResponse.json({ error: "Customer not found." }, { status: 404 });
      const nextPts = Math.max(0, cust.loyaltyPoints + delta);
      await prisma.customer.update({
        where: { id: cust.id },
        data: { loyaltyPoints: nextPts },
      });
      return NextResponse.json({ loyaltyPoints: nextPts });
    }

    // CREATE_COUPON
    const code = String(body?.code ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const title = String(body?.title ?? "").trim() || code;
    const discountType = body?.discountType === "FLAT" ? "FLAT" : "PERCENT";
    const discountValue = Math.max(1, Number(body?.discountValue ?? 10) || 10);
    const minOrderAmount = Math.max(0, Number(body?.minOrderAmount ?? 0) || 0);
    const maxDiscount = Math.max(0, Number(body?.maxDiscount ?? 0) || 0);
    if (!code) {
      return NextResponse.json({ error: "Coupon code is required." }, { status: 400 });
    }

    const coupon = await prisma.coupon.upsert({
      where: { storeId_code: { storeId, code } },
      update: { title, discountType, discountValue, minOrderAmount, maxDiscount, isActive: true },
      create: { storeId, code, title, discountType, discountValue, minOrderAmount, maxDiscount },
    });
    return NextResponse.json({ coupon: serializeCoupon(coupon) }, { status: 201 });
  } catch (err) {
    console.error("CRM error:", err);
    return NextResponse.json({ error: "Failed to process CRM action." }, { status: 500 });
  }
}
