import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ensureOfflineSyncTable } from "@/lib/offline-sync-server";
import {
  cacheExternalImageToLocal,
  findAndStoreProductImage,
  saveProductImageBuffer,
} from "@/lib/product-image-service";

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await ensureOfflineSyncTable();
  const contentType = (request.headers.get("content-type") || "").toLowerCase();

  try {
    // 1. Multipart file upload ("Choose File" / Phone Gallery / Camera)
    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const keyHint = String(
        formData.get("barcode") || formData.get("name") || "upload"
      ).trim();
      const productId = String(formData.get("productId") || "").trim();

      if (!(file instanceof File)) {
        return NextResponse.json(
          { error: "Image file is required." },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buf = Buffer.from(arrayBuffer);
      const savedUrl = await saveProductImageBuffer(
        buf,
        file.type || null,
        keyHint,
        file.name
      );

      if (!savedUrl) {
        return NextResponse.json(
          { error: "Please upload a valid JPG, PNG, or WEBP image under 5 MB." },
          { status: 400 }
        );
      }

      if (productId) {
        await prisma.product
          .updateMany({
            where: { id: productId, storeId },
            data: { imageUrl: savedUrl },
          })
          .catch(() => {});
      }

      return NextResponse.json({
        ok: true,
        imageUrl: savedUrl,
        source: "FILE_UPLOAD",
      });
    }

    // 2. JSON action: "search" (auto Google/Web lookup) or "fromUrl" (manual URL paste)
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "search").trim();
    const barcode = String(body?.barcode || "").trim();
    const productId = String(body?.productId || "").trim();

    if (action === "fromUrl") {
      const rawUrl = String(body?.url || "").trim();
      if (!/^https?:\/\//i.test(rawUrl) && !rawUrl.startsWith("/api/uploads/")) {
        return NextResponse.json(
          { error: "Enter a valid http(s):// image URL." },
          { status: 400 }
        );
      }

      const stored =
        rawUrl.startsWith("/api/uploads/")
          ? rawUrl
          : (await cacheExternalImageToLocal(rawUrl, barcode || "url")) ||
            rawUrl.slice(0, 1000);

      if (productId) {
        await prisma.product
          .updateMany({
            where: { id: productId, storeId },
            data: { imageUrl: stored },
          })
          .catch(() => {});
      }

      return NextResponse.json({
        ok: true,
        imageUrl: stored,
        source: stored.startsWith("/api/uploads/") ? "CACHED_URL" : "EXTERNAL_URL",
      });
    }

    // Auto search image from product name/brand/barcode
    const queryName = String(body?.query || body?.name || "").trim();
    const brand = String(body?.brand || "").trim();
    if (!queryName && !barcode) {
      return NextResponse.json(
        { error: "Provide barcode or product name to search image." },
        { status: 400 }
      );
    }

    const found = await findAndStoreProductImage({
      barcode,
      name: queryName,
      brand,
    });

    if (found.imageUrl && productId) {
      await prisma.product
        .updateMany({
          where: { id: productId, storeId },
          data: { imageUrl: found.imageUrl },
        })
        .catch(() => {});
    }

    if (found.imageUrl && barcode) {
      await prisma.masterBarcode
        .updateMany({
          where: { barcode },
          data: { imageUrl: found.imageUrl },
        })
        .catch(() => {});
    }

    return NextResponse.json({
      ok: Boolean(found.imageUrl),
      imageUrl: found.imageUrl,
      source: found.source,
      candidates: found.candidates,
    });
  } catch (error) {
    console.error("Product image API error:", error);
    return NextResponse.json(
      { error: "Failed to process product image." },
      { status: 500 }
    );
  }
}
