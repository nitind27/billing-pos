import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeInvoice } from "@/lib/serializers";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const invoices = await prisma.invoice.findMany({
    where: { storeId: id },
    orderBy: { createdAt: "desc" },
    take: 150,
    include: {
      items: true,
      cashier: { select: { name: true } },
      store: true,
    },
  });

  return NextResponse.json(
    { invoices: invoices.map(serializeInvoice) },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
