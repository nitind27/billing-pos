import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import {
  PRODUCTS_UPLOAD_DIR,
  getMimeFromFilename,
} from "@/lib/product-image-service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safeName = path.basename(filename || "");
  if (
    !safeName ||
    safeName !== filename ||
    !/^[a-zA-Z0-9._-]+$/.test(safeName)
  ) {
    return NextResponse.json({ error: "Invalid filename." }, { status: 400 });
  }

  const filePath = path.join(PRODUCTS_UPLOAD_DIR, safeName);
  try {
    const bytes = await fs.readFile(filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": getMimeFromFilename(safeName),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image not found." }, { status: 404 });
  }
}
