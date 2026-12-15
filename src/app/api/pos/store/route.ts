import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession, isManagerOrOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { serializeStore } from "@/lib/serializers";

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { plan: true },
  });
  if (!store) {
    return NextResponse.json({ error: "Store not found." }, { status: 404 });
  }
  return NextResponse.json({ store: serializeStore(store) });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isManagerOrOwner(session.role)) {
    return NextResponse.json(
      { error: "Only store owner or manager can update store settings." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const updated = await prisma.store.update({
      where: { id: storeId },
      data: {
        ...(typeof body.name === "string" && body.name.trim()
          ? { name: body.name.trim() }
          : {}),
        ...(typeof body.phone === "string" && body.phone.trim()
          ? { phone: body.phone.trim() }
          : {}),
        ...(typeof body.address === "string"
          ? { address: body.address.trim() || null }
          : {}),
        ...(typeof body.city === "string"
          ? { city: body.city.trim() || null }
          : {}),
        ...(typeof body.state === "string"
          ? { state: body.state.trim() || null }
          : {}),
        ...(typeof body.gstin === "string"
          ? { gstin: body.gstin.trim().toUpperCase() || null }
          : {}),
        ...(typeof body.upiId === "string"
          ? { upiId: body.upiId.trim() || null }
          : {}),
        ...(typeof body.upiName === "string"
          ? { upiName: body.upiName.trim() || null }
          : {}),
        ...(typeof body.footerNote === "string"
          ? { footerNote: body.footerNote.trim() || null }
          : {}),
        ...(typeof body.gstEnabled === "boolean"
          ? { gstEnabled: body.gstEnabled }
          : {}),
        ...(typeof body.taxInclusive === "boolean"
          ? { taxInclusive: body.taxInclusive }
          : {}),
        ...(typeof body.showUpiQrOnScanner === "boolean"
          ? { showUpiQrOnScanner: body.showUpiQrOnScanner }
          : {}),
      },
    });

    return NextResponse.json({ store: serializeStore(updated) });
  } catch (error) {
    console.error("Store settings update error:", error);
    return NextResponse.json(
      { error: "Failed to update store settings." },
      { status: 500 }
    );
  }
}
