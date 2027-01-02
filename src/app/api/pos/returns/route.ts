import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { checkStoreModulePermission } from "@/lib/business-categories-server";
import { prisma } from "@/lib/prisma";
import { invalidateStoreCache } from "@/lib/server-cache";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { executeReturnExchange } from "@/lib/return-exchange-service";
import { serializeInvoice, serializeReturnExchange } from "@/lib/serializers";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableReturnExchange));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Return & Exchange module is disabled by Super Admin." },
      { status: 403 }
    );
  }
  const { searchParams } = new URL(request.url);
  const invoiceNo = searchParams.get("invoiceNo")?.trim() ?? "";
  const barcode = searchParams.get("barcode")?.trim() ?? "";

  const returns = await prisma.returnExchange.findMany({
    where: { storeId },
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  if (invoiceNo || barcode) {
    const cleanInvNo = invoiceNo.replace(/^#/, "").trim();
    let matchedInvoices = [] as Awaited<
      ReturnType<
        typeof prisma.invoice.findMany<{
          include: {
            items: true;
            cashier: { select: { name: true } };
            store: true;
          };
        }>
      >
    >;

    const include = {
      items: true,
      cashier: { select: { name: true } },
      store: true,
    } as const;

    if (cleanInvNo) {
      matchedInvoices = await prisma.invoice.findMany({
        where: {
          storeId,
          OR: [
            { invoiceNo: { equals: cleanInvNo } },
            { invoiceNo: { contains: cleanInvNo } },
            { customerPhone: { contains: cleanInvNo } },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 15,
        include,
      });
    }
    if (barcode) {
      const byItem = await prisma.invoice.findMany({
        where: {
          storeId,
          status: "PAID",
          items: {
            some: {
              barcode: { equals: barcode },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 15,
        include,
      });
      const seen = new Set(matchedInvoices.map((i) => i.id));
      matchedInvoices = [...matchedInvoices, ...byItem.filter((i) => !seen.has(i.id))];
    }

    return NextResponse.json({
      returns: returns.map(serializeReturnExchange),
      matchedInvoices: matchedInvoices.map(serializeInvoice),
    });
  }

  return NextResponse.json({
    returns: returns.map(serializeReturnExchange),
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await ensureOfflineSyncTable();
  const perm = await checkStoreModulePermission(storeId, (f) => Boolean(f.enableReturnExchange));
  if (!perm.allowed) {
    return NextResponse.json(
      { error: "Return & Exchange module is disabled by Super Admin." },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as Record<string, unknown>;
    const result = await executeReturnExchange({
      storeId,
      cashierName: session.name,
      body,
    });
    invalidateStoreCache(storeId);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to process return";
    if (msg === "EMPTY_RETURN_ITEMS") {
      return NextResponse.json(
        { error: "Select at least one item to return or exchange." },
        { status: 400 }
      );
    }
    if (msg === "INVOICE_NOT_FOUND") {
      return NextResponse.json(
        { error: "Original bill not found. Check Bill Number or scan the receipt QR." },
        { status: 404 }
      );
    }
    if (msg === "INVOICE_ALREADY_CANCELLED") {
      return NextResponse.json(
        { error: "Cancelled invoices cannot be returned or exchanged." },
        { status: 400 }
      );
    }
    if (
      msg.startsWith("RETURN_QTY_EXCEEDED:") ||
      msg.startsWith("INSUFFICIENT_STOCK:") ||
      msg.startsWith("ITEM_NOT_IN_INVOICE:")
    ) {
      return NextResponse.json(
        { error: msg.split(":").slice(1).join(":") },
        { status: 400 }
      );
    }
    console.error("Return/Exchange error:", error);
    return NextResponse.json(
      { error: "Failed to process return / exchange." },
      { status: 500 }
    );
  }
}
