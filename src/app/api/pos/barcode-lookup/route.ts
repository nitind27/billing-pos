import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { lookupBarcodeForStore } from "@/lib/barcode-lookup-service";

export async function GET(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code")?.trim() ?? "";
  if (!code) {
    return NextResponse.json({ error: "Barcode is required." }, { status: 400 });
  }

  const result = await lookupBarcodeForStore(storeId, code);
  return NextResponse.json(result);
}
