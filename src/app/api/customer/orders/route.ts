import { NextResponse } from "next/server";
import { getCustomerSession } from "@/lib/auth";
import { isServiceUnit } from "@/lib/categories";
import { phoneSuffixMatch } from "@/lib/customer-account-server";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeKitchenOrder } from "@/lib/serializers";
import { publishStoreEvent } from "@/lib/store-bus";
import type { KitchenOrderItemDTO } from "@/types/pos";

export async function GET() {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  const suffix = phoneSuffixMatch(session.phone);
  const orders = await prisma.kitchenOrder.findMany({
    where: {
      OR: [
        ...(suffix ? [{ customerPhone: { endsWith: suffix } }] : []),
        { createdBy: `CUSTOMER:${session.customerId}` },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  const storeIds = [...new Set(orders.map((o) => o.storeId))];
  const stores = storeIds.length
    ? await prisma.store.findMany({
        where: { id: { in: storeIds } },
        select: {
          id: true,
          name: true,
          logoUrl: true,
          phone: true,
          businessCategoryCode: true,
          category: true,
          upiId: true,
          upiName: true,
        },
      })
    : [];
  const storeMap = new Map(stores.map((s) => [s.id, s]));

  return NextResponse.json({
    orders: orders.map((o) => ({
      ...serializeKitchenOrder(o),
      store: storeMap.get(o.storeId) ?? null,
    })),
  });
}

export async function POST(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const storeId = String(body?.storeId ?? "").trim();
    const rawItems = Array.isArray(body?.items)
      ? (body.items as Array<{ productId?: string; qty?: number; note?: string }>)
      : [];

    if (!storeId || rawItems.length === 0) {
      return NextResponse.json(
        { error: "Store and at least one item are required to place an order." },
        { status: 400 }
      );
    }

    const store = await prisma.store.findUnique({
      where: { id: storeId },
    });
    if (!store || !store.isActive) {
      return NextResponse.json(
        { error: "Selected store is currently unavailable." },
        { status: 404 }
      );
    }

    const productIds = rawItems
      .map((i) => String(i.productId ?? "").trim())
      .filter(Boolean);
    const dbProducts = await prisma.product.findMany({
      where: { id: { in: productIds }, storeId, isActive: true },
    });
    const prodMap = new Map(dbProducts.map((p) => [p.id, p]));

    const items: KitchenOrderItemDTO[] = [];
    for (const row of rawItems) {
      const pid = String(row.productId ?? "").trim();
      const prod = prodMap.get(pid);
      if (!prod) continue;
      const qty = Math.max(0.1, Number(row.qty) || 1);
      if (
        !isServiceUnit(prod.unit) &&
        store.businessCategoryCode !== "RESTAURANT_CAFE" &&
        store.businessCategoryCode !== "HOTEL_RESORT" &&
        Number(prod.stockQty) < qty &&
        Number(prod.stockQty) <= 0
      ) {
        return NextResponse.json(
          { error: `"${prod.name}" is currently out of stock.` },
          { status: 400 }
        );
      }
      items.push({
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        qty,
        unitPrice: Number(prod.sellingPrice),
        gstRate: store.gstEnabled ? Number(prod.gstRate) : 0,
        station: "APP_ORDER",
        note: row.note ? String(row.note).trim() : undefined,
      });
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "No valid available items found in cart." },
        { status: 400 }
      );
    }

    const subtotal = Number(
      items.reduce((s, i) => s + i.qty * i.unitPrice, 0).toFixed(2)
    );
    const orderType = ["DINE_IN", "TAKEAWAY", "DELIVERY", "ONLINE"].includes(
      String(body?.orderType ?? "").toUpperCase()
    )
      ? String(body.orderType).toUpperCase()
      : "ONLINE";
    const deliveryAddress =
      typeof body?.deliveryAddress === "string" && body.deliveryAddress.trim()
        ? body.deliveryAddress.trim()
        : null;
    const notes =
      typeof body?.notes === "string" && body.notes.trim()
        ? body.notes.trim()
        : null;
    const tableName =
      typeof body?.tableName === "string" && body.tableName.trim()
        ? body.tableName.trim()
        : null;
    const kotNo = `APP-${String(Date.now()).slice(-6)}`;

    const created = await prisma.$transaction(async (tx) => {
      const existingCustomer = await tx.customer.findFirst({
        where: { storeId, phone: { endsWith: phoneSuffixMatch(session.phone) } },
      });
      if (!existingCustomer) {
        await tx.customer
          .create({
            data: {
              storeId,
              partyType: "CUSTOMER",
              name: session.name,
              phone: session.phone,
              address: deliveryAddress,
            },
          })
          .catch(() => {});
      }

      return tx.kitchenOrder.create({
        data: {
          storeId,
          kotNo,
          tableName,
          orderType,
          channel: "APP",
          station: "MAIN_KITCHEN",
          status: "PREPARING",
          customerName: session.name,
          customerPhone: session.phone,
          deliveryAddress,
          itemsJson: JSON.stringify(items),
          subtotal,
          totalAmount: subtotal,
          notes: notes ? `[App Order] ${notes}` : "[Mobile App Customer Order]",
          createdBy: `CUSTOMER:${session.customerId}`,
        },
      });
    });

    const menuSummary = `${created.tableName || created.orderType} • ${items
      .slice(0, 6)
      .map((i) => `${Number(i.qty)}× ${i.productName}`)
      .join(", ")}`;
    publishStoreEvent({
      storeId: store.id,
      type: "order",
      action: "CREATED",
      title: `New App Order (${created.kotNo})`,
      summary: `${created.customerName || "Customer"} • ₹${Number(created.totalAmount).toFixed(0)}`,
      kitchenTitle: `New App KOT (${created.kotNo})`,
      kitchenSummary: menuSummary,
      targetRoles: ["CASHIER", "CHEF", "STORE_OWNER", "MANAGER"],
      suppressToast: false,
      entityId: created.id,
    });

    return NextResponse.json(
      {
        order: {
          ...serializeKitchenOrder(created),
          store: {
            id: store.id,
            name: store.name,
            logoUrl: store.logoUrl,
            phone: store.phone,
            businessCategoryCode: store.businessCategoryCode,
            category: store.category,
            upiId: store.upiId,
            upiName: store.upiName,
          },
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Customer place order error:", err);
    return NextResponse.json(
      { error: "Failed to place order." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const session = await getCustomerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();

  try {
    const body = await request.json();
    const id = String(body?.id ?? "").trim();
    const action = String(body?.action ?? "").toUpperCase();
    if (!id || action !== "CANCEL") {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    const suffix = phoneSuffixMatch(session.phone);
    const existing = await prisma.kitchenOrder.findFirst({
      where: {
        id,
        OR: [
          ...(suffix ? [{ customerPhone: { endsWith: suffix } }] : []),
          { createdBy: `CUSTOMER:${session.customerId}` },
        ],
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (existing.invoiceId || existing.status !== "PREPARING") {
      return NextResponse.json(
        { error: "Order is already being completed or billed and cannot be cancelled." },
        { status: 400 }
      );
    }

    const updated = await prisma.kitchenOrder.update({
      where: { id: existing.id },
      data: { status: "CANCELLED" },
    });

    publishStoreEvent({
      storeId: updated.storeId,
      type: "order",
      action: "UPDATED",
      title: `Order ${updated.kotNo} cancelled by customer`,
      entityId: updated.id,
    });

    return NextResponse.json({ order: serializeKitchenOrder(updated) });
  } catch {
    return NextResponse.json(
      { error: "Failed to update order." },
      { status: 500 }
    );
  }
}
