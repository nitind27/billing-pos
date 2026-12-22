import type { ProductDTO } from "@/types/pos";

export type VoiceAction =
  | {
      type: "ADD_PRODUCT";
      productId?: string;
      name: string;
      qty: number;
      unit: string;
      unitPrice?: number;
      gstRate?: number;
      matchedCatalog: boolean;
    }
  | {
      type: "SET_GST";
      targetName: string | null; // null => last cart item or all items
      gstRate: number;
    }
  | {
      type: "SET_DISCOUNT";
      discountType: "FLAT" | "PERCENT";
      value: number;
    }
  | {
      type: "REMOVE_ITEM";
      targetName: string;
    }
  | {
      type: "CLEAR_BILL";
    }
  | {
      type: "SET_CUSTOMER";
      name: string;
      phone?: string;
    }
  | {
      type: "SET_PAYMENT";
      mode: "CASH" | "UPI" | "CARD" | "CREDIT";
    };

const DEVANAGARI_DIGITS: Record<string, string> = {
  "०": "0",
  "१": "1",
  "२": "2",
  "३": "3",
  "४": "4",
  "५": "5",
  "६": "6",
  "७": "7",
  "८": "8",
  "९": "9",
};

const WORD_NUMBERS: Record<string, number> = {
  ek: 1,
  one: 1,
  a: 1,
  do: 2,
  two: 2,
  teen: 3,
  tin: 3,
  three: 3,
  char: 4,
  chaar: 4,
  four: 4,
  paanch: 5,
  panch: 5,
  five: 5,
  chhah: 6,
  cheh: 6,
  chhe: 6,
  six: 6,
  saat: 7,
  sat: 7,
  seven: 7,
  aath: 8,
  ath: 8,
  eight: 8,
  nau: 9,
  no: 9,
  nine: 9,
  das: 10,
  ten: 10,
  gyarah: 11,
  eleven: 11,
  barah: 12,
  twelve: 12,
  pandrah: 15,
  fifteen: 15,
  bees: 20,
  twenty: 20,
  pachees: 25,
  pachis: 25,
  twentyfive: 25,
  tees: 30,
  thirty: 30,
  chalis: 40,
  forty: 40,
  pachas: 50,
  fifty: 50,
  saath: 60,
  sixty: 60,
  sattar: 70,
  seventy: 70,
  assi: 80,
  eighty: 80,
  nabbe: 90,
  ninety: 90,
  sau: 100,
  hundred: 100,
  aadha: 0.5,
  adha: 0.5,
  half: 0.5,
  paav: 0.25,
  quarter: 0.25,
  sava: 1.25,
  dedh: 1.5,
  dhai: 2.5,
};

const UNIT_ALIASES: Record<string, string> = {
  kg: "kg",
  kilo: "kg",
  kilos: "kg",
  kilogram: "kg",
  kilograms: "kg",
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  ltr: "ltr",
  liter: "ltr",
  liters: "ltr",
  litre: "ltr",
  litres: "ltr",
  ml: "ml",
  pc: "pcs",
  pcs: "pcs",
  piece: "pcs",
  pieces: "pcs",
  nag: "pcs",
  pack: "pack",
  packs: "pack",
  packet: "pack",
  packets: "pack",
  box: "box",
  boxes: "box",
  bottle: "btl",
  btl: "btl",
  dozen: "dozen",
  plate: "plate",
  plates: "plate",
  cup: "cup",
  cups: "cup",
  strip: "strip",
  strips: "strip",
};

const PRICE_FILLERS = new Set([
  "ru",
  "rs",
  "rupee",
  "rupees",
  "rupay",
  "rupaya",
  "rupaye",
  "inr",
  "per",
  "ka",
  "ki",
  "ke",
  "rate",
  "wala",
  "wali",
  "me",
  "mein",
  "se",
  "pe",
  "par",
  "add",
  "karo",
  "kare",
  "kar",
  "do",
  "de",
  "daalo",
  "dalo",
  "lagao",
  "laga",
  "banao",
  "please",
  "item",
  "bill",
]);

function normalizeText(raw: string): string {
  let out = raw.toLowerCase();
  for (const [dv, en] of Object.entries(DEVANAGARI_DIGITS)) {
    out = out.replaceAll(dv, en);
  }
  out = out
    .replace(/₹/g, " rs ")
    .replace(/\b(percent|pratishat|प्रतिशत|taka)\b/gi, "%")
    .replace(/\s+/g, " ")
    .trim();
  const tokens = out.split(" ").map((tok) => {
    const clean = tok.replace(/[^a-z0-9.%@-]/g, "");
    if (clean in WORD_NUMBERS && tok !== "a" && tok !== "no") {
      return String(WORD_NUMBERS[clean]);
    }
    return tok;
  });
  return tokens.join(" ").replace(/\s+/g, " ").trim();
}

export function phoneticMatchText(a: string, b: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .replace(/v/g, "w")
      .replace(/ph/g, "f")
      .replace(/aa/g, "a")
      .replace(/ee/g, "i")
      .replace(/oo/g, "u");
  const na = norm(a);
  const nb = norm(b);
  if (!na || !nb) return false;
  return na.includes(nb) || nb.includes(na);
}

function titleCase(str: string): string {
  return str
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function findBestCatalogProduct(
  nameQuery: string,
  catalog: ProductDTO[]
): ProductDTO | null {
  const q = nameQuery.trim().toLowerCase();
  if (!q || catalog.length === 0) return null;

  const qTokens = q.split(/\s+/).filter((w) => w.length >= 2);
  let best: { p: ProductDTO; score: number } | null = null;

  for (const p of catalog) {
    if (p.stockQty <= 0) continue;
    const pName = p.name.toLowerCase();
    const pBrand = (p.brand ?? "").toLowerCase();
    if (pName === q) return p;

    let score = 0;
    if (pName.includes(q) || phoneticMatchText(pName, q)) score += 60;
    if (q.includes(pName)) score += 50;
    for (const t of qTokens) {
      if (pName.includes(t) || phoneticMatchText(pName, t)) score += 25;
      else if (pBrand.includes(t)) score += 10;
    }
    if (score >= 25 && (!best || score > best.score)) {
      best = { p, score };
    }
  }
  return best?.p ?? null;
}

function parseSingleClause(
  clauseRaw: string,
  catalog: ProductDTO[]
): VoiceAction | null {
  const norm = normalizeText(clauseRaw);
  if (!norm) return null;

  if (/\b(clear bill|reset bill|naya bill|new bill|cancel all)\b/i.test(norm)) {
    return { type: "CLEAR_BILL" };
  }

  // Payment mode command
  if (/^(cash|upi|qr|card|credit|udhaar)(\s+payment|\s+bill)?$/i.test(norm)) {
    const m = norm.includes("upi") || norm.includes("qr")
      ? "UPI"
      : norm.includes("card")
      ? "CARD"
      : norm.includes("credit") || norm.includes("udhaar")
      ? "CREDIT"
      : "CASH";
    return { type: "SET_PAYMENT", mode: m };
  }

  // Remove item command
  const removeMatch = norm.match(/^(?:remove|delete|hatao|hataye|nikalo)\s+(.+)$/i);
  if (removeMatch && !norm.includes("gst")) {
    return { type: "REMOVE_ITEM", targetName: removeMatch[1].trim() };
  }

  // Customer command: "customer Rahul 9876543210"
  const custMatch = norm.match(/^customer\s+(.+)$/i);
  if (custMatch) {
    const phoneMatch = custMatch[1].match(/(\d{10})/);
    const phone = phoneMatch ? phoneMatch[1] : undefined;
    const name = custMatch[1].replace(/\d{10}/g, "").trim() || "Walk-in Customer";
    return { type: "SET_CUSTOMER", name: titleCase(name), phone };
  }

  // Discount command: "discount 50" or "10% discount"
  if (/\bdiscount\b/i.test(norm)) {
    const pctMatch = norm.match(/(\d+(?:\.\d+)?)\s*%/);
    if (pctMatch) {
      return {
        type: "SET_DISCOUNT",
        discountType: "PERCENT",
        value: Number(pctMatch[1]),
      };
    }
    const numMatch = norm.match(/(\d+(?:\.\d+)?)/);
    if (numMatch) {
      return {
        type: "SET_DISCOUNT",
        discountType: "FLAT",
        value: Number(numMatch[1]),
      };
    }
  }

  // Standalone GST command (not paired with item qty/price in same clause)
  if (
    /\bgst\b/i.test(norm) &&
    !/\b(per|rs|ru|rupee|rupees|rupaye|kg|kilo|gm|gram|ltr|pcs|pack|box|dozen)\b/i.test(
      norm
    )
  ) {
    const removeGst = /\b(hatao|hataye|remove|zero|0)\b/i.test(norm);
    const rateMatch = norm.match(/(\d+(?:\.\d+)?)\s*%?\s*gst|gst\s*(\d+(?:\.\d+)?)\s*%?/i);
    const rate = removeGst
      ? 0
      : rateMatch
      ? Number(rateMatch[1] ?? rateMatch[2])
      : 5;

    const cleanedTarget = norm
      .replace(/(\d+(?:\.\d+)?)\s*%?/g, " ")
      .replace(/\bgst\b/g, " ")
      .replace(/\b(me|mein|par|pe|on|in|for|add|kare|karo|lagao|lagaye|laga|hatao|hataye|remove|do|de|please|item|ko)\b/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    return {
      type: "SET_GST",
      targetName: cleanedTarget.length >= 2 ? cleanedTarget : null,
      gstRate: Number.isFinite(rate) ? Math.min(28, Math.max(0, rate)) : 5,
    };
  }

  // Product command: extract inline GST + explicit rate ("10 ru per kg") + qty + unit + product name
  let working = norm;
  let inlineGst: number | undefined;
  const inlineGstMatch = working.match(
    /(?:(\d+(?:\.\d+)?)\s*%?\s*gst|gst\s*(\d+(?:\.\d+)?)\s*%?)/i
  );
  if (inlineGstMatch) {
    inlineGst = Math.min(
      28,
      Math.max(0, Number(inlineGstMatch[1] ?? inlineGstMatch[2] ?? 0))
    );
    working = working.replace(inlineGstMatch[0], " ").replace(/\s+/g, " ").trim();
  }
  let explicitPrice: number | undefined;

  // Rate pattern e.g. "10 ru per kg", "10 rupees/kg", "rate 50", "@ 45", "50 rs"
  const pricePatterns = [
    /(?:@|rate|rs\.?|rupees?|rupaye?|rupay|ru)\s*(\d+(?:\.\d+)?)(?:\s*(?:per|\/)\s*[a-z]+)?/i,
    /(\d+(?:\.\d+)?)\s*(?:rs\.?|rupees?|rupaye?|rupay|ru)(?:\s*(?:per|\/)\s*[a-z]+)?/i,
    /(?:per|\/)\s*[a-z]+\s*(\d+(?:\.\d+)?)/i,
  ];

  for (const pat of pricePatterns) {
    const m = working.match(pat);
    if (m && Number(m[1]) > 0) {
      explicitPrice = Number(m[1]);
      working = working.replace(m[0], " ").replace(/\s+/g, " ").trim();
      break;
    }
  }

  // Quantity + unit pattern: "5 kg", "500 g", "2 pack", "2.5 ltr", or leading number "2 colgate"
  let qty = 1;
  let unit = "pcs";
  let matchedQty = false;

  const qtyUnitRegex = new RegExp(
    `(\\d+(?:\\.\\d+)?)\\s*(${Object.keys(UNIT_ALIASES).join("|")})\\b`,
    "i"
  );
  const quMatch = working.match(qtyUnitRegex);
  if (quMatch) {
    qty = Math.max(0.05, Number(quMatch[1]) || 1);
    unit = UNIT_ALIASES[quMatch[2].toLowerCase()] ?? "pcs";
    // Convert "500 g" into 0.5 kg only if rate was per kg, else keep unit="g"
    working = working.replace(quMatch[0], " ").replace(/\s+/g, " ").trim();
    matchedQty = true;
  } else {
    const numOnlyMatch = working.match(/(?:^|\s)(\d+(?:\.\d+)?)(?:\s|$)/);
    if (numOnlyMatch) {
      const candidateNum = Number(numOnlyMatch[1]);
      if (candidateNum > 0 && candidateNum <= 500) {
        qty = candidateNum;
        working = working.replace(numOnlyMatch[0], " ").replace(/\s+/g, " ").trim();
        matchedQty = true;
      }
    }
  }

  // Clean remaining filler words to isolate product name
  const nameWords = working
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9-]/g, ""))
    .filter((w) => w.length > 0 && !PRICE_FILLERS.has(w) && !(w in UNIT_ALIASES));

  const cleanName = nameWords.join(" ").trim();
  if (!cleanName && !matchedQty) return null;
  if (!cleanName) return null;

  const catalogMatch = findBestCatalogProduct(cleanName, catalog);
  if (catalogMatch) {
    return {
      type: "ADD_PRODUCT",
      productId: catalogMatch.id,
      name: catalogMatch.name,
      qty,
      unit: matchedQty && quMatch ? unit : catalogMatch.unit,
      unitPrice: explicitPrice ?? catalogMatch.sellingPrice,
      gstRate: inlineGst ?? catalogMatch.gstRate,
      matchedCatalog: true,
    };
  }

  return {
    type: "ADD_PRODUCT",
    name: titleCase(cleanName),
    qty,
    unit,
    unitPrice: explicitPrice,
    gstRate: inlineGst,
    matchedCatalog: false,
  };
}

export function parseVoiceBillingTranscript(
  transcript: string,
  catalog: ProductDTO[]
): VoiceAction[] {
  const cleaned = transcript.trim();
  if (!cleaned) return [];

  const clauses = cleaned
    .split(/\s*(?:,|\band\b|\baur\b|\bphir\b|\bnext\b|\bplus\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const actions: VoiceAction[] = [];
  for (const clause of clauses) {
    const act = parseSingleClause(clause, catalog);
    if (act) actions.push(act);
  }
  return actions;
}
