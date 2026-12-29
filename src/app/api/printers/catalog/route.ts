import { NextRequest, NextResponse } from "next/server";
import {
  matchPrinterCatalog,
  PRINTER_MODEL_CATALOG,
} from "@/lib/printer-catalog";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const q = sp.get("q")?.trim() || "";
  const vid = sp.get("vid")?.trim() || "";
  const pid = sp.get("pid")?.trim() || "";
  const printerName = sp.get("printerName")?.trim() || "";

  if (!q && !vid && !pid && !printerName) {
    return NextResponse.json({
      ok: true,
      count: PRINTER_MODEL_CATALOG.length,
      catalog: PRINTER_MODEL_CATALOG,
    });
  }

  const result = matchPrinterCatalog({ query: q, vid, pid, printerName });
  return NextResponse.json({
    ok: true,
    query: q || printerName || `${vid}:${pid}`,
    confidence: result.confidence,
    matched: result.matched,
    alternatives: result.alternatives,
  });
}
