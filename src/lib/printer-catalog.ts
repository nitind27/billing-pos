export type PrinterProtocol = "ESCPOS" | "TSPL" | "ZPL";
export type PrinterMode = "RAW" | "GDI";
export type PrinterCategory = "RECEIPT" | "LABEL" | "DUAL_MODE";

export interface PrinterModelProfile {
  id: string;
  brand: string;
  modelName: string;
  aliases: string[];
  /** Uppercase "VID:PID" hex pairs like "04B8:0202" or VID-only "04B8" */
  usbVidPids: string[];
  category: PrinterCategory;
  protocol: PrinterProtocol;
  recommendedMode: PrinterMode;
  paperWidthMm: 56 | 72;
  baudRate: number;
  windowsDriverCandidates: string[];
  officialDriverUrl: string;
  supportsInboxRawDriver: boolean;
  setupNotes: string;
}

export const PRINTER_MODEL_CATALOG: PrinterModelProfile[] = [
  {
    id: "periperi-4barcode-2054",
    brand: "PeriPeri / 4BARCODE",
    modelName: "PeriPeri / 4BARCODE 4B-2054 / 4B-2084",
    aliases: ["periperi", "peri peri", "4barcode", "4b-2054", "4b-2084", "4b-2054l", "4b-2054m", "4b-2054n", "ezd"],
    usbVidPids: ["0FE6:811E", "2D84"],
    category: "DUAL_MODE",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["4BARCODE 4B-2054", "4BARCODE", "Generic / Text Only"],
    officialDriverUrl: "https://www.4barcode.com/download",
    supportsInboxRawDriver: true,
    setupNotes: "Supports both 80mm plain bill rolls (ESC mode) and gap barcode stickers (EZD/TSPL mode). Use RAW mode for instant zero-gap billing.",
  },
  {
    id: "peripage-mini",
    brand: "PeriPage",
    modelName: "PeriPage A6 / A40 / P2 Thermal",
    aliases: ["peripage", "a6", "a40", "p2", "mini thermal"],
    usbVidPids: ["09C5:0200", "2D84:0001"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["PeriPage", "POS-58", "Generic / Text Only"],
    officialDriverUrl: "https://www.ileadtek.com/en/download.html",
    supportsInboxRawDriver: true,
    setupNotes: "58mm compact thermal printer. Works via USB or Bluetooth BLE (pair once from POS Printer Setup).",
  },
  {
    id: "xprinter-xp58",
    brand: "Xprinter",
    modelName: "Xprinter XP-58IIH / XP-58IIZ / XP-58IIL",
    aliases: ["xp-58", "xp58", "xp-58iih", "xp-58iiz", "xp-58iil", "xp-58c", "xprinter 58"],
    usbVidPids: ["0483:5740", "0483:5743", "1FC9:2016", "0416:5011"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["XP-58", "POS-58", "Xprinter XP-58", "Generic / Text Only"],
    officialDriverUrl: "https://www.xprintertech.com/drivers-2",
    supportsInboxRawDriver: true,
    setupNotes: "58mm 2-inch receipt printer. Windows Inbox Generic/Text RAW driver works out of the box at 9600 baud or USB001.",
  },
  {
    id: "xprinter-xp80",
    brand: "Xprinter",
    modelName: "Xprinter XP-80C / XP-Q200 / XP-N160I / XP-80T",
    aliases: ["xp-80", "xp80", "xp-80c", "xp-80t", "xp-q200", "xp-q80", "xp-n160i", "xp-v320n", "xprinter 80"],
    usbVidPids: ["0483:5743", "1FC9:2016", "0FE6:811E", "20D1"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["XP-80", "XP-80C", "POS-80", "Xprinter XP-80", "Generic / Text Only"],
    officialDriverUrl: "https://www.xprintertech.com/drivers-2",
    supportsInboxRawDriver: true,
    setupNotes: "80mm 3-inch auto-cutter receipt printer. Auto-binds cleanly via RAW ESC/POS on USB00x.",
  },
  {
    id: "xprinter-label-365b",
    brand: "Xprinter",
    modelName: "Xprinter XP-365B / XP-420B / XP-460B Label",
    aliases: ["xp-365b", "xp-370b", "xp-420b", "xp-460b", "xp-d4601b", "xp-235b"],
    usbVidPids: ["20D1:7008", "0483:5740", "1FC9:2016"],
    category: "DUAL_MODE",
    protocol: "TSPL",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["Xprinter XP-365B", "Xprinter XP-420B", "4BARCODE", "Generic / Text Only"],
    officialDriverUrl: "https://www.xprintertech.com/drivers-2",
    supportsInboxRawDriver: true,
    setupNotes: "Dual TSPL/ESC-POS barcode & receipt printer. Supports direct gap label printing and 80mm bills.",
  },
  {
    id: "tvs-rp3200",
    brand: "TVS Electronics",
    modelName: "TVS-E RP 3200 / RP 3200 Plus / RP 3160 / RP 3230",
    aliases: ["tvs", "tvse", "rp-3200", "rp 3200", "rp3200", "rp-3160", "rp3160", "rp-3220", "rp-3230", "rp-45", "rp45"],
    usbVidPids: ["0FE6:811E", "1FC9:2016", "0483:5743", "0416:5011"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["TVS RP 3200", "RP 3200", "TVS-E RP-3160", "POS-80", "Generic / Text Only"],
    officialDriverUrl: "https://www.tvs-e.in/downloads/",
    supportsInboxRawDriver: true,
    setupNotes: "80mm high-speed Indian counter thermal printer. Works plug-and-play in RAW ESC/POS mode.",
  },
  {
    id: "tvs-lp46",
    brand: "TVS Electronics",
    modelName: "TVS-E LP 46 / LP 46 Neo / LP 46 Lite",
    aliases: ["lp-46", "lp 46", "lp46", "lp-46 neo", "lp-46 lite", "tvs label"],
    usbVidPids: ["1203", "0FE6"],
    category: "LABEL",
    protocol: "TSPL",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["TVS LP 46", "LP 46 Neo", "TSC TTP-244", "Generic / Text Only"],
    officialDriverUrl: "https://www.tvs-e.in/downloads/",
    supportsInboxRawDriver: true,
    setupNotes: "TSPL barcode sticker & garment hang-tag printer.",
  },
  {
    id: "epson-tm-t82",
    brand: "Epson",
    modelName: "Epson TM-T82 / TM-T82II / TM-T82III / TM-T82X / TM-T88",
    aliases: ["epson", "tm-t82", "tmt82", "tm-t82ii", "tm-t82iii", "tm-t82x", "tm-t88", "tm-m30", "tm-u220"],
    usbVidPids: ["04B8:0202", "04B8:0E15", "04B8:0E28", "04B8"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 38400,
    windowsDriverCandidates: ["EPSON TM-T82", "EPSON TM-T82II", "EPSON TM-T88", "Generic / Text Only"],
    officialDriverUrl: "https://download.epson-biz.com/modules/pos/index.php?page=soft",
    supportsInboxRawDriver: true,
    setupNotes: "Industry-standard 80mm ESC/POS printer. Connects in RAW mode automatically.",
  },
  {
    id: "everycom-ec58",
    brand: "Everycom",
    modelName: "Everycom EC-58 / EC-5802 / EC-5890",
    aliases: ["everycom", "ec-58", "ec58", "ec-5802", "ec-5890", "everycom 58"],
    usbVidPids: ["0416:5011", "0483:5740", "1A86:7523"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["Everycom EC-58", "POS-58", "POS58", "Generic / Text Only"],
    officialDriverUrl: "https://everycom.in/pages/drivers-manuals",
    supportsInboxRawDriver: true,
    setupNotes: "58mm thermal printer (USB & Virtual COM). Supports immediate RAW ESC/POS printing.",
  },
  {
    id: "everycom-ec80",
    brand: "Everycom",
    modelName: "Everycom EC-80 / EC-801 / EC-80U / EC-260",
    aliases: ["ec-80", "ec80", "ec-801", "ec-80u", "ec-260", "everycom 80"],
    usbVidPids: ["0483:5743", "1FC9:2016", "0FE6:811E"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["Everycom EC-80", "POS-80", "Generic / Text Only"],
    officialDriverUrl: "https://everycom.in/pages/drivers-manuals",
    supportsInboxRawDriver: true,
    setupNotes: "80mm auto-cutter thermal printer. Ready for instant RAW ESC/POS checkout receipts.",
  },
  {
    id: "rongta-rp80-rp58",
    brand: "Rongta",
    modelName: "Rongta RP58 / RP80 / RP326 / RP327 / RP335",
    aliases: ["rongta", "rp58", "rp-58", "rp80", "rp-80", "rp326", "rp-326", "rp327", "rp335", "rp400", "rp410"],
    usbVidPids: ["0FE6:811E", "0483:5743"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["RONGTA 80mm", "RONGTA 58mm", "RP326", "POS-80", "Generic / Text Only"],
    officialDriverUrl: "https://www.rongtatech.com/download",
    supportsInboxRawDriver: true,
    setupNotes: "Supports 58mm/80mm ESC/POS receipts. For RP58, set paper width to 58mm (2 inch roll).",
  },
  {
    id: "gprinter-gp",
    brand: "Gprinter",
    modelName: "Gprinter GP-58 / GP-80160 / GP-1324D / GP-1924D",
    aliases: ["gprinter", "gp-58", "gp58", "gp-80", "gp-80160", "gp-80250", "gp-1324", "gp-1924", "gp-2120"],
    usbVidPids: ["0471:0055", "0483:5740", "1FC9:2016"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["Gprinter GP-80", "Gprinter GP-58", "GP-1324D", "Generic / Text Only"],
    officialDriverUrl: "https://en.gprinter.com/download/",
    supportsInboxRawDriver: true,
    setupNotes: "Compatible with both GP-58/80 ESC-POS receipt and GP-1324 TSPL barcode series.",
  },
  {
    id: "rugtek-pos",
    brand: "Rugtek",
    modelName: "Rugtek RP58 / RP80 / RP326 / BP02 / BP03",
    aliases: ["rugtek", "rp326-use", "bp02", "bp03", "rugtek rp58", "rugtek rp80"],
    usbVidPids: ["0483:5743", "0FE6:811E"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["Rugtek RP326", "Rugtek RP80", "Rugtek RP58", "Generic / Text Only"],
    officialDriverUrl: "https://www.rugtek.com/downloads/",
    supportsInboxRawDriver: true,
    setupNotes: "Popular Indian retail counter thermal printer. Connects in RAW ESC/POS mode.",
  },
  {
    id: "hoin-hop",
    brand: "HOIN",
    modelName: "HOIN HOP-H58 / HOP-E58 / HOP-H801 / HOP-E802",
    aliases: ["hoin", "hop-h58", "hop-e58", "hop-h801", "hop-e802", "hop-hl80", "hop58", "hop80"],
    usbVidPids: ["0483:5740", "1FC9:2016", "28E9:0289"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["HOIN", "POS-58", "POS-80", "Generic / Text Only"],
    officialDriverUrl: "https://www.hoinprinter.com/download",
    supportsInboxRawDriver: true,
    setupNotes: "58mm / 80mm compact counter & Bluetooth thermal series.",
  },
  {
    id: "retsol-rtp",
    brand: "RETSOL",
    modelName: "RETSOL RTP-80 / RTP-81 / RTP-82 / RBP-58 / LP-452",
    aliases: ["retsol", "rtp-80", "rtp-81", "rtp-82", "rbp-58", "lp-452", "rtp80", "rtp82"],
    usbVidPids: ["0FE6:811E", "0483:5743"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["RETSOL RTP-80", "RETSOL RTP-82", "POS-80", "Generic / Text Only"],
    officialDriverUrl: "https://www.retsol.in/downloads",
    supportsInboxRawDriver: true,
    setupNotes: "80mm thermal POS & LP barcode series. Works directly over USB RAW queue.",
  },
  {
    id: "tsc-te244",
    brand: "TSC",
    modelName: "TSC TE244 / TTP-244 Pro / TDP-247",
    aliases: ["tsc", "te244", "te-244", "ttp-244", "ttp244", "tdp-247", "ta210"],
    usbVidPids: ["1203:0174", "1203:0141", "1203"],
    category: "LABEL",
    protocol: "TSPL",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["TSC TE244", "TSC TTP-244 Pro", "Generic / Text Only"],
    officialDriverUrl: "https://www.tscprinters.com/EN/support",
    supportsInboxRawDriver: true,
    setupNotes: "Dedicated TSPL barcode hang-tag and sticker label printer.",
  },
  {
    id: "shreyans-pos",
    brand: "Shreyans",
    modelName: "Shreyans SRS-58 / SRS-80 / SRS-588",
    aliases: ["shreyans", "srs-58", "srs-80", "srs-588", "srs58", "srs80"],
    usbVidPids: ["0416:5011", "0483:5740", "1A86:7523"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["Shreyans", "POS-58", "POS-80", "Generic / Text Only"],
    officialDriverUrl: "https://www.shreyanspos.com/downloads/",
    supportsInboxRawDriver: true,
    setupNotes: "Budget 58mm & 80mm Indian billing printer. Auto-binds cleanly via Generic/Text RAW driver.",
  },
  {
    id: "posiflex-pp",
    brand: "Posiflex",
    modelName: "Posiflex PP-6900 / PP-8800 / AURA",
    aliases: ["posiflex", "pp-6900", "pp-8800", "aura", "pp6900", "pp8800"],
    usbVidPids: ["0D3A", "0525"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["Posiflex PP6900", "Posiflex PP8800", "Generic / Text Only"],
    officialDriverUrl: "https://www.posiflex.com/en-global/Download",
    supportsInboxRawDriver: true,
    setupNotes: "Commercial 80mm POS counter printer.",
  },
  {
    id: "goojprt-mpt",
    brand: "GOOJPRT / Generic Mini",
    modelName: "GOOJPRT PT-210 / MTP-2 / MTP-3 / ZJ-58",
    aliases: ["goojprt", "pt-210", "pt210", "mtp-2", "mtp-3", "zj-58", "zj58", "zj-80", "blackcopper", "gobbler", "kpc-58"],
    usbVidPids: ["0416:5011", "0483:5740", "1A86:7523", "10C4:EA60", "067B:2303"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["POS-58", "ZJ-58", "BlackCopper", "Generic / Text Only"],
    officialDriverUrl: "https://billbadshah.in",
    supportsInboxRawDriver: true,
    setupNotes: "58mm portable/USB ESC-POS printer. Supports both USB Virtual COM (CH340/CP210x) and USB001.",
  },
  {
    id: "generic-pos58",
    brand: "Generic USB Thermal",
    modelName: "POS-58 / 58mm Generic USB Thermal Printer",
    aliases: ["pos-58", "pos58", "58mm", "5890", "thermal 58", "usb58"],
    usbVidPids: ["0416:5011", "0483:5740", "28E9:0289"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 56,
    baudRate: 9600,
    windowsDriverCandidates: ["POS-58", "POS58", "Generic / Text Only"],
    officialDriverUrl: "https://billbadshah.in",
    supportsInboxRawDriver: true,
    setupNotes: "Universal 58mm ESC/POS profile — installs automatically with Windows built-in RAW driver.",
  },
  {
    id: "generic-pos80",
    brand: "Generic USB Thermal",
    modelName: "POS-80 / 80mm Generic USB Thermal Printer",
    aliases: ["pos-80", "pos80", "80mm", "thermal 80", "usb80"],
    usbVidPids: ["0483:5743", "1FC9:2016", "0FE6:811E"],
    category: "RECEIPT",
    protocol: "ESCPOS",
    recommendedMode: "RAW",
    paperWidthMm: 72,
    baudRate: 115200,
    windowsDriverCandidates: ["POS-80", "POS80", "Generic / Text Only"],
    officialDriverUrl: "https://billbadshah.in",
    supportsInboxRawDriver: true,
    setupNotes: "Universal 80mm ESC/POS profile — installs automatically with Windows built-in RAW driver.",
  },
];

export interface CatalogMatchResult {
  matched: PrinterModelProfile;
  confidence: "EXACT_VID_PID" | "EXACT_MODEL" | "FUZZY" | "FALLBACK";
  alternatives: PrinterModelProfile[];
}

function normalizeToken(val: string): string {
  return val.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function matchPrinterCatalog(opts: {
  query?: string | null;
  vid?: string | null;
  pid?: string | null;
  printerName?: string | null;
}): CatalogMatchResult {
  const cleanVid = (opts.vid || "").replace(/^0x/i, "").toUpperCase().trim();
  const cleanPid = (opts.pid || "").replace(/^0x/i, "").toUpperCase().trim();
  const vidPid = cleanVid && cleanPid ? `${cleanVid}:${cleanPid}` : "";
  const rawSearch = [opts.query, opts.printerName]
    .filter((s): s is string => Boolean(s && s.trim()))
    .join(" ")
    .trim();
  const qLower = rawSearch.toLowerCase();
  const qNorm = normalizeToken(rawSearch);

  const scored: Array<{ profile: PrinterModelProfile; score: number; reason: CatalogMatchResult["confidence"] }> = [];

  for (const profile of PRINTER_MODEL_CATALOG) {
    let score = 0;
    let reason: CatalogMatchResult["confidence"] = "FUZZY";

    if (vidPid && profile.usbVidPids.some((v) => v.toUpperCase() === vidPid)) {
      score += 120;
      reason = "EXACT_VID_PID";
    } else if (cleanVid && profile.usbVidPids.some((v) => v.toUpperCase() === cleanVid || v.toUpperCase().startsWith(`${cleanVid}:`))) {
      score += 55;
    }

    if (qNorm.length >= 2) {
      const modelNorm = normalizeToken(profile.modelName);
      const brandNorm = normalizeToken(profile.brand);
      if (modelNorm === qNorm || profile.aliases.some((a) => normalizeToken(a) === qNorm)) {
        score += 110;
        reason = "EXACT_MODEL";
      } else {
        for (const alias of profile.aliases) {
          const aliasNorm = normalizeToken(alias);
          if (!aliasNorm) continue;
          if (qLower.includes(alias.toLowerCase()) || qNorm.includes(aliasNorm)) {
            score += 65 + Math.min(25, aliasNorm.length * 2);
          } else if (aliasNorm.includes(qNorm) || modelNorm.includes(qNorm)) {
            score += 45;
          }
        }
        if (brandNorm.includes(qNorm) || qNorm.includes(brandNorm)) {
          score += 35;
        }
        const tokens = qLower.split(/[\s\-_/]+/).filter((t) => t.length >= 2);
        for (const t of tokens) {
          if (
            profile.modelName.toLowerCase().includes(t) ||
            profile.brand.toLowerCase().includes(t) ||
            profile.aliases.some((a) => a.toLowerCase().includes(t))
          ) {
            score += 15;
          }
        }
      }
    }

    if (score > 0) {
      scored.push({ profile, score, reason });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  if (scored.length > 0) {
    return {
      matched: scored[0].profile,
      confidence: scored[0].reason,
      alternatives: scored.slice(0, 8).map((s) => s.profile),
    };
  }

  const wants58 = /58|56|2\s*in/i.test(rawSearch);
  const fallback =
    PRINTER_MODEL_CATALOG.find((p) => p.id === (wants58 ? "generic-pos58" : "generic-pos80")) ??
    PRINTER_MODEL_CATALOG[PRINTER_MODEL_CATALOG.length - 1];

  return {
    matched: fallback,
    confidence: "FALLBACK",
    alternatives: PRINTER_MODEL_CATALOG.slice(0, 8),
  };
}
