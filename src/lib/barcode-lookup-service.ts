import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import { prisma } from "@/lib/prisma";
import { serializeProduct } from "@/lib/serializers";
import type { ProductDTO } from "@/types/pos";

interface OpenFactsProduct {
  product_name?: string;
  product_name_en?: string;
  product_name_hi?: string;
  generic_name?: string;
  abbreviated_product_name?: string;
  brands?: string;
  quantity?: string;
  categories?: string;
  image_front_url?: string;
  image_url?: string;
  image_front_small_url?: string;
}

interface UpcItemDbItem {
  title?: string;
  brand?: string;
  category?: string;
  size?: string;
  msrp?: number | string;
  highest_recorded_price?: number | string;
  images?: string[];
}

export interface BarcodeSuggestion {
  barcode: string;
  name: string;
  brand: string;
  category: string;
  packSize: string;
  unit: string;
  hsnCode: string;
  gstRate: number;
  mrp: number;
  imageUrl?: string | null;
}

export interface BarcodeLookupResult {
  source: string;
  inStore: boolean;
  matchedBy?: "BARCODE" | "LOOSE_BARCODE";
  product: ProductDTO | null;
  suggestion: BarcodeSuggestion | null;
}

function guessKiranaCategory(rawCategories?: string): string {
  const text = (rawCategories ?? "").toLowerCase();
  if (
    text.includes("beverage") ||
    text.includes("drink") ||
    text.includes("tea") ||
    text.includes("coffee") ||
    text.includes("water") ||
    text.includes("juice")
  ) {
    return "Beverages";
  }
  if (
    text.includes("dairy") ||
    text.includes("milk") ||
    text.includes("butter") ||
    text.includes("cheese") ||
    text.includes("bakery")
  ) {
    return "Dairy & Bakery";
  }
  if (
    text.includes("snack") ||
    text.includes("biscuit") ||
    text.includes("noodle") ||
    text.includes("chocolate") ||
    text.includes("chip") ||
    text.includes("candy")
  ) {
    return "Snacks & Noodles";
  }
  if (text.includes("oil") || text.includes("ghee")) {
    return "Cooking Oil & Ghee";
  }
  if (
    text.includes("toothpaste") ||
    text.includes("soap") ||
    text.includes("shampoo") ||
    text.includes("hygiene") ||
    text.includes("beauty") ||
    text.includes("cosmetic")
  ) {
    return "Personal Care";
  }
  if (
    text.includes("detergent") ||
    text.includes("clean") ||
    text.includes("household")
  ) {
    return "Household";
  }
  return "Staples & Grains";
}

function parseStructuredQr(raw: string): BarcodeSuggestion | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const obj = JSON.parse(trimmed) as Record<string, unknown>;
    const name = String(obj.name ?? obj.productName ?? obj.title ?? "").trim();
    if (!name) return null;
    const barcode = String(obj.barcode ?? obj.sku ?? obj.code ?? "").trim();
    if (!barcode) return null;
    const mrpNum = Number(obj.mrp ?? obj.price ?? obj.sellingPrice ?? 0) || 0;
    const gstNum = Number(obj.gstRate ?? obj.gst ?? 5);
    return {
      barcode,
      name: name.slice(0, 120),
      brand: String(obj.brand ?? "").trim().slice(0, 80),
      category: String(obj.category ?? "General").trim() || "General",
      packSize: String(obj.packSize ?? obj.size ?? "").trim().slice(0, 40),
      unit: String(obj.unit ?? "pcs").trim() || "pcs",
      hsnCode: String(obj.hsnCode ?? "2106").trim() || "2106",
      gstRate: Number.isFinite(gstNum) ? gstNum : 5,
      mrp: mrpNum > 0 ? mrpNum : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Resolves a barcode or SKU against store inventory first, then local MasterBarcode,
 * then OpenFoodFacts / OpenBeautyFacts / OpenProductsFacts / UPCitemdb.
 */
export async function lookupBarcodeForStore(
  storeId: string,
  rawCode: string
): Promise<BarcodeLookupResult> {
  await ensureOfflineSyncTable();
  const code = rawCode.trim();

  const qrSuggestion = parseStructuredQr(code);
  const lookupKey = qrSuggestion ? qrSuggestion.barcode : code;

  const storeProduct = await prisma.product.findFirst({
    where: {
      storeId,
      isActive: true,
      OR: [{ barcode: lookupKey }, { sku: lookupKey.toUpperCase() }],
    },
  });

  if (storeProduct) {
    return {
      source: "STORE",
      inStore: true,
      matchedBy: "BARCODE",
      product: serializeProduct(storeProduct),
      suggestion: null,
    };
  }

  const looseCandidates = await prisma.product.findMany({
    where: {
      storeId,
      isActive: true,
      modifiersJson: { contains: lookupKey },
    },
    take: 10,
  });
  const looseHit = looseCandidates
    .map(serializeProduct)
    .find(
      (p) =>
        p.looseBarcode &&
        p.looseBarcode.trim().toLowerCase() === lookupKey.toLowerCase()
    );
  if (looseHit) {
    return {
      source: "STORE",
      inStore: true,
      matchedBy: "LOOSE_BARCODE",
      product: looseHit,
      suggestion: null,
    };
  }

  if (qrSuggestion) {
    return {
      source: "QR_DATA",
      inStore: false,
      product: null,
      suggestion: qrSuggestion,
    };
  }

  const master = await prisma.masterBarcode.findUnique({
    where: { barcode: lookupKey },
  });

  if (master) {
    return {
      source: master.source,
      inStore: false,
      product: null,
      suggestion: {
        barcode: master.barcode,
        name: master.name,
        brand: master.brand ?? "",
        category: master.category,
        packSize: master.packSize ?? "",
        unit: master.unit,
        hsnCode: master.hsnCode ?? "2106",
        gstRate: Number(master.gstRate),
        mrp: Number(master.suggestedMrp),
        imageUrl: master.imageUrl ?? null,
      },
    };
  }

  // Only hit external global barcode APIs for numeric EAN/UPC-like barcodes
  if (!/^\d{8,14}$/.test(lookupKey)) {
    return {
      source: "NONE",
      inStore: false,
      product: null,
      suggestion: null,
    };
  }

  const openFactsEndpoints = [
    {
      url: `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(lookupKey)}.json`,
      source: "OPENFOODFACTS",
      defaultCat: "Snacks & Noodles",
      defaultGst: 12,
    },
    {
      url: `https://world.openbeautyfacts.org/api/v2/product/${encodeURIComponent(lookupKey)}.json`,
      source: "OPENBEAUTYFACTS",
      defaultCat: "Personal Care",
      defaultGst: 18,
    },
    {
      url: `https://world.openproductsfacts.org/api/v2/product/${encodeURIComponent(lookupKey)}.json`,
      source: "OPENPRODUCTSFACTS",
      defaultCat: "Household",
      defaultGst: 18,
    },
  ];

  try {
    const openFactsPromise = Promise.allSettled(
      openFactsEndpoints.map(async (ep) => {
        const res = await fetch(ep.url, {
          signal: AbortSignal.timeout(4500),
          headers: {
            "User-Agent": "BillBadshahPOS/1.0 (https://billbadshah.in)",
          },
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          status?: number;
          product?: OpenFactsProduct;
        };
        const p = data?.product;
        const resolvedName = (
          p?.product_name_en ||
          p?.product_name ||
          p?.product_name_hi ||
          p?.generic_name ||
          p?.abbreviated_product_name ||
          ""
        ).trim();
        if (data?.status === 1 && resolvedName) {
          const rawImg =
            p?.image_front_url ||
            p?.image_url ||
            p?.image_front_small_url ||
            "";
          return {
            source: ep.source,
            name: resolvedName,
            brand: (p?.brands || "").split(",")[0]?.trim() || "",
            packSize: (p?.quantity || "").trim(),
            category: p?.categories
              ? guessKiranaCategory(p.categories)
              : ep.defaultCat,
            gstRate: ep.defaultGst,
            mrp: 0,
            imageCandidates: rawImg ? [rawImg] : [] as string[],
          };
        }
        return null;
      })
    );

    const upcPromise = (async () => {
      try {
        const res = await fetch(
          `https://api.upcitemdb.com/prod/trial/lookup?upc=${encodeURIComponent(lookupKey)}`,
          {
            signal: AbortSignal.timeout(4500),
            headers: {
              Accept: "application/json",
              "User-Agent": "BillBadshahPOS/1.0",
            },
          }
        );
        if (!res.ok) return null;
        const data = (await res.json()) as { items?: UpcItemDbItem[] };
        const item = data?.items?.[0];
        const title = (item?.title || "").trim();
        if (!title) return null;
        const msrpNum = Number(item?.msrp ?? 0);
        return {
          source: "UPCITEMDB",
          name: title,
          brand: (item?.brand || "").trim(),
          packSize: (item?.size || "").trim(),
          category: item?.category
            ? guessKiranaCategory(item.category)
            : "General",
          gstRate: 12,
          mrp: Number.isFinite(msrpNum) && msrpNum > 0 ? msrpNum : 0,
          imageCandidates: Array.isArray(item?.images)
            ? item.images.filter((u): u is string => typeof u === "string")
            : [] as string[],
        };
      } catch {
        return null;
      }
    })();

    const [openFactsResults, upcHit] = await Promise.all([
      openFactsPromise,
      upcPromise,
    ]);

    const openFactsHit = openFactsResults.find(
      (r): r is PromiseFulfilledResult<NonNullable<typeof upcHit>> =>
        r.status === "fulfilled" && r.value !== null
    )?.value;

    const hit = openFactsHit ?? upcHit;

    if (hit) {
      const suggestedImg = hit.imageCandidates[0] ?? null;

      await prisma.masterBarcode
        .upsert({
          where: { barcode: lookupKey },
          update: {
            name: hit.name.slice(0, 120),
            brand: hit.brand.slice(0, 80) || null,
            packSize: hit.packSize.slice(0, 40) || null,
            category: hit.category,
            source: hit.source,
            ...(hit.mrp > 0 ? { suggestedMrp: hit.mrp } : {}),
          },
          create: {
            barcode: lookupKey,
            name: hit.name.slice(0, 120),
            brand: hit.brand.slice(0, 80) || null,
            packSize: hit.packSize.slice(0, 40) || null,
            category: hit.category,
            unit: "pcs",
            hsnCode: "2106",
            gstRate: hit.gstRate,
            suggestedMrp: hit.mrp,
            imageUrl: null,
            source: hit.source,
          },
        })
        .catch(() => {});

      return {
        source: hit.source,
        inStore: false,
        product: null,
        suggestion: {
          barcode: lookupKey,
          name: hit.name,
          brand: hit.brand,
          category: hit.category,
          packSize: hit.packSize,
          unit: "pcs",
          hsnCode: "2106",
          gstRate: hit.gstRate,
          mrp: hit.mrp,
          imageUrl: suggestedImg,
        },
      };
    }
  } catch {
    // Network offline or timeout — fall through to NONE
  }

  return {
    source: "NONE",
    inStore: false,
    product: null,
    suggestion: null,
  };
}
