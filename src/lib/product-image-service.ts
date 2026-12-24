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

const REJECT_PATTERNS = [
  "wallpapers.com",
  "fineartamerica",
  "pictorem.com",
  "jaredweberphotography",
  "applescoop.org",
  "yahoo.com",
  "polygon.com",
  "logo.wine",
  "shutterstock",
  "dreamstime",
  "istockphoto",
  "gettyimages",
  "alamy.com",
  "123rf.com",
  "depositphotos",
  "unsplash.com",
  "pexels.com",
  "pixabay.com",
  "youtube.com",
  "ytimg.com",
  "favicon",
  "sprite",
  ".svg",
  "bing.com/rp/",
  "battleworld",
  "chicago-skyline",
  "chicago-river",
];

const BOOST_DOMAINS = [
  "openfoodfacts",
  "media-amazon",
  "amazon.",
  "flixcart",
  "flipkart",
  "bigbasket",
  "bbassets",
  "jiomart",
  "blinkit",
  "grofers",
  "dmart",
  "zeptonow",
  "imimg.com",
  "indiamart",
  "rdclick",
  "akinoncloudcdn",
  "shopify",
  "britannia",
  "parle",
  "martnkart",
  "aapkabazar",
  "walmartimages",
];

const STOP_WORDS = new Set([
  "pack",
  "packet",
  "pcs",
  "pc",
  "gm",
  "gram",
  "grams",
  "kg",
  "ml",
  "ltr",
  "litre",
  "the",
  "and",
  "for",
  "with",
  "buy",
  "online",
  "price",
  "india",
  "product",
  "store",
  "item",
]);

function tokenizeQuery(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return [...new Set(words)];
}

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
    if (
      contentType &&
      !contentType.toLowerCase().includes("image") &&
      !contentType.toLowerCase().includes("octet-stream")
    ) {
      return null;
    }

    const arrayBuf = await res.arrayBuffer();
    const buf = Buffer.from(arrayBuf);
    return await saveProductImageBuffer(buf, contentType, keyHint, cleanUrl);
  } catch {
    return null;
  }
}

interface ScoredCandidate {
  url: string;
  score: number;
}

export async function searchVerifiedProductImages(opts: {
  barcode?: string | null;
  name?: string | null;
  brand?: string | null;
}): Promise<string[]> {
  const barcode = (opts.barcode ?? "").trim();
  const name = (opts.name ?? "").trim();
  const brand = (opts.brand ?? "").trim();
  const fullNameQuery = [brand, name].filter(Boolean).join(" ").trim() || name;
  const nameTokens = tokenizeQuery(fullNameQuery);

  // Never query loose generic words when neither barcode nor >=2 char name exists
  if (!barcode && nameTokens.length === 0) return [];

  const scored: ScoredCandidate[] = [];
  const addScored = (rawUrl: string | null | undefined, haystack: string, baseScore: number) => {
    if (!rawUrl) return;
    const u = rawUrl.trim().replace(/&amp;/g, "&");
    if (!/^https?:\/\//i.test(u)) return;
    const hay = `${haystack} ${u}`.toLowerCase();
    if (REJECT_PATTERNS.some((p) => hay.includes(p))) return;

    let score = baseScore;
    if (nameTokens.length > 0) {
      const matched = nameTokens.filter((t) => hay.includes(t));
      const minRequired =
        nameTokens.length <= 2 ? nameTokens.length : Math.ceil(nameTokens.length * 0.5);
      if (matched.length < minRequired) return;
      score += matched.length * 25;
      if (barcode && hay.includes(barcode.toLowerCase())) score += 45;
    } else if (barcode) {
      // Strictly require exact barcode in title/page/url when product name is not yet known!
      if (!hay.includes(barcode.toLowerCase())) return;
      score += 80;
    }

    if (BOOST_DOMAINS.some((d) => hay.includes(d))) score += 25;
    scored.push({ url: u, score });
  };

  // 1. Official Google Custom Search JSON API (if configured in .env)
  const cseKey = process.env.GOOGLE_CSE_API_KEY?.trim();
  const cseCx = process.env.GOOGLE_CSE_CX?.trim();
  if (cseKey && cseCx) {
    try {
      const q = fullNameQuery || barcode;
      const apiUrl = `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
        cseKey
      )}&cx=${encodeURIComponent(cseCx)}&searchType=image&num=6&q=${encodeURIComponent(q)}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const data = (await res.json()) as {
          items?: Array<{ link?: string; title?: string; displayLink?: string }>;
        };
        for (const item of data.items ?? []) {
          addScored(item.link, `${item.title ?? ""} ${item.displayLink ?? ""}`, 60);
        }
      }
    } catch {}
  }

  // 2. OpenFoodFacts text search when name is provided (verified grocery/FMCG photos)
  if (nameTokens.length > 0) {
    try {
      const res = await fetch(
        `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
          fullNameQuery
        )}&search_simple=1&action=process&json=1&page_size=6&fields=code,product_name,brands,image_front_url,image_url`,
        {
          signal: AbortSignal.timeout(3500),
          headers: { "User-Agent": "BillBadshahPOS/1.0" },
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          products?: Array<{
            code?: string;
            product_name?: string;
            brands?: string;
            image_front_url?: string;
            image_url?: string;
          }>;
        };
        for (const p of data.products ?? []) {
          const img = p.image_front_url || p.image_url;
          addScored(img, `${p.product_name ?? ""} ${p.brands ?? ""} ${p.code ?? ""}`, 40);
        }
      }
    } catch {}
  }

  // 3. Verified Bing m="{...}" card extraction (strictly filtered by title/url relevance!)
  const bingQuery = fullNameQuery ? `${fullNameQuery} product pack` : barcode;
  try {
    const bingUrl = `https://www.bing.com/images/async?q=${encodeURIComponent(
      bingQuery
    )}&first=1&count=24&adlt=moderate`;
    const res = await fetch(bingUrl, {
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept-Language": "en-IN,en;q=0.9",
      },
    });
    if (res.ok) {
      const html = await res.text();
      for (const m of html.matchAll(/m="([^"]+)"/g)) {
        try {
          const jsonStr = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
          const obj = JSON.parse(jsonStr) as {
            murl?: string;
            t?: string;
            purl?: string;
          };
          addScored(obj.murl, `${obj.t ?? ""} ${obj.purl ?? ""}`, 20);
        } catch {
          // Ignore malformed metadata
        }
      }
    }
  } catch {}

  scored.sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const deduped: string[] = [];
  for (const item of scored) {
    if (!seen.has(item.url)) {
      seen.add(item.url);
      deduped.push(item.url);
    }
    if (deduped.length >= 6) break;
  }
  return deduped;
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
      const extra = await searchVerifiedProductImages({ barcode, name, brand }).catch(
        () => []
      );
      return {
        imageUrl: cached,
        source: "CATALOG_IMAGE",
        candidates: [cached, ...extra.filter((u) => u !== url)].slice(0, 5),
      };
    }
  }

  const hits = await searchVerifiedProductImages({ barcode, name, brand }).catch(
    () => []
  );

  for (const candidate of hits.slice(0, 4)) {
    const cached = await cacheExternalImageToLocal(candidate, keyHint);
    if (cached) {
      return {
        imageUrl: cached,
        source: "VERIFIED_IMAGE_SEARCH",
        candidates: [cached, ...hits.filter((u) => u !== candidate)].slice(0, 5),
      };
    }
  }

  if (hits.length > 0) {
    return {
      imageUrl: hits[0],
      source: "EXTERNAL_URL",
      candidates: hits.slice(0, 5),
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
