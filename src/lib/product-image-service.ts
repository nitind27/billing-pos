import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

export const PRODUCTS_UPLOAD_DIR = path.join(process.cwd(), "uploads", "products");
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  return MIME_BY_EXT[ext] ?? "image/jpeg";
}

function sanitizeKeyHint(hint: string): string {
  const clean = hint
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return clean || "product";
}

function detectExtension(contentType: string | null, buf: Buffer, urlHint = ""): string | null {
  const mime = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (EXT_BY_MIME[mime]) return EXT_BY_MIME[mime];

  // Magic-byte verification so non-image HTML/block pages are rejected cleanly
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "png";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  if (buf.length >= 4 && buf.subarray(0, 3).toString("ascii") === "GIF") {
    return "gif";
  }

  if (mime.startsWith("image/")) {
    const ext = path.extname(urlHint.split("?")[0]).replace(".", "").toLowerCase();
    if (ext === "jpg" || ext === "jpeg" || ext === "png" || ext === "webp") {
      return ext === "jpeg" ? "jpg" : ext;
    }
    return "jpg";
  }
  return null;
}

export async function saveProductImageBuffer(
  buffer: Buffer,
  contentType: string | null,
  keyHint = "product",
  urlHint = ""
): Promise<string | null> {
  if (!buffer || buffer.length < 120 || buffer.length > MAX_IMAGE_BYTES) {
    return null;
  }
  const ext = detectExtension(contentType, buffer, urlHint);
  if (!ext) return null;

  await fs.mkdir(PRODUCTS_UPLOAD_DIR, { recursive: true });
  const hash = crypto
    .createHash("sha1")
    .update(buffer)
    .digest("hex")
    .slice(0, 12);
  const filename = `${sanitizeKeyHint(keyHint)}_${hash}.${ext}`;
  const fullPath = path.join(PRODUCTS_UPLOAD_DIR, filename);

  await fs.writeFile(fullPath, buffer);
  return `/api/uploads/products/${filename}`;
}

export async function cacheExternalImageToLocal(
  externalUrl: string,
  keyHint = "product"
): Promise<string | null> {
  const cleanUrl = externalUrl.trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return null;

  try {
    const res = await fetch(cleanUrl, {
      signal: AbortSignal.timeout(4500),
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
        Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
      },
    });
    if (!res.ok) return null;

    const lenHeader = Number(res.headers.get("content-length") ?? 0);
    if (lenHeader > MAX_IMAGE_BYTES) return null;

    const contentType = res.headers.get("content-type");
    if (contentType && !contentType.toLowerCase().includes("image") && !contentType.toLowerCase().includes("octet-stream")) {
      return null;
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    return await saveProductImageBuffer(buf, contentType, keyHint, cleanUrl);
  } catch {
    return null;
  }
}

export async function searchWebProductImageCandidates(
  query: string
): Promise<string[]> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return [];
  const candidates: string[] = [];

  const pushUnique = (raw?: string | null) => {
    if (!raw) return;
    const u = raw.trim().replace(/&amp;/g, "&");
    if (!/^https?:\/\//i.test(u)) return;
    const lower = u.toLowerCase();
    if (
      lower.includes("logo") ||
      lower.includes("favicon") ||
      lower.includes("sprite") ||
      lower.endsWith(".svg") ||
      lower.includes("bing.com/rp/")
    ) {
      return;
    }
    if (!candidates.includes(u)) candidates.push(u);
  };

  // 1. Official Google Custom Search JSON API when keys are configured
  const cseKey = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cseCx = process.env.GOOGLE_CSE_CX?.trim();
  if (cseKey && cseCx) {
    try {
      const apiUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
        cseKey
      )}&cx=${encodeURIComponent(cseCx)}&searchType=image&num=5&q=${encodeURIComponent(
        cleanQuery
      )}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as {
          items?: Array<{ link?: string }>;
        };
        for (const item of data.items ?? []) {
          pushUnique(item.link);
        }
      }
    } catch {
      // Fall back to Bing web image search
    }
  }

  // 2. Bing Images async HTML endpoint (reliable high-res retail packshots & apparel images)
  if (candidates.length < 3) {
    try {
      const bingUrl = `https://www.bing.com/images/async?q=${encodeURIComponent(
        cleanQuery
      )}&first=1&count=8`;
      const res = await fetch(bingUrl, {
        signal: AbortSignal.timeout(4500),
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "en-IN,en;q=0.9",
        },
      });
      if (res.ok) {
        const html = await res.text();
        for (const m of html.matchAll(/murl&quot;:&quot;(https?:\/\/[^&]+?)&quot;/g)) {
          pushUnique(m[1]);
        }
        for (const m of html.matchAll(/src="(https:\/\/tse\d+\.mm\.bing\.net\/th\?id=[^"]+)"/g)) {
          pushUnique(m[1]);
        }
      }
    } catch {
      // Ignore network errors cleanly
    }
  }

  return candidates.slice(0, 8);
}

export async function findAndStoreProductImage(opts: {
  barcode?: string | null;
  name?: string | null;
  brand?: string | null;
  preferredUrls?: Array<string | null | undefined>;
}): Promise<{ imageUrl: string | null; source: string; candidates: string[] }> {
  const barcode = (opts.barcode ?? "").trim();
  const name = (opts.name ?? "").trim();
  const brand = (opts.brand ?? "").trim();
  const keyHint = barcode || name || "product";

  const preferred = (opts.preferredUrls ?? [])
    .map((u) => (u ?? "").trim())
    .filter((u) => /^https?:\/\//i.test(u));

  for (const url of preferred) {
    const cached = await cacheExternalImageToLocal(url, keyHint);
    if (cached) {
      return { imageUrl: cached, source: "CATALOG_IMAGE", candidates: [url] };
    }
  }

  const queries: string[] = [];
  if (name && barcode) {
    queries.push(`${name} ${brand} ${barcode}`.trim());
  } else if (name) {
    queries.push(`${brand} ${name} product`.trim());
  }
  if (barcode && /^\d{8,14}$/.test(barcode)) {
    queries.push(`${barcode} product`);
  }

  const allCandidates: string[] = [...preferred];
  for (const q of queries) {
    const hits = await searchWebProductImageCandidates(q);
    for (const h of hits) {
      if (!allCandidates.includes(h)) allCandidates.push(h);
    }
    for (const candidate of hits.slice(0, 4)) {
      const cached = await cacheExternalImageToLocal(candidate, keyHint);
      if (cached) {
        return {
          imageUrl: cached,
          source: "WEB_IMAGE_SEARCH",
          candidates: allCandidates.slice(0, 6),
        };
      }
    }
  }

  if (allCandidates.length > 0) {
    return {
      imageUrl: allCandidates[0],
      source: "EXTERNAL_URL",
      candidates: allCandidates.slice(0, 6),
    };
  }

  return { imageUrl: null, source: "NONE", candidates: [] };
}

export async function normalizeAndCacheImageUrl(
  rawUrl: unknown,
  keyHint = "product"
): Promise<string | null> {
  if (typeof rawUrl !== "string") return null;
  const clean = rawUrl.trim();
  if (!clean) return null;
  if (clean.startsWith("/api/uploads/products/") || clean.startsWith("/uploads/")) {
    return clean;
  }
  if (/^https?:\/\//i.test(clean)) {
    const cached = await cacheExternalImageToLocal(clean, keyHint);
    return cached ?? clean.slice(0, 1000);
  }
  return null;
}
