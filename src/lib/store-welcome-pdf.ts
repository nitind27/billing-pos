import zlib from "node:zlib";

export interface StoreWelcomePdfParams {
  storeName: string;
  storeSlug: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  phone: string;
  categoryLabel: string;
  invoicePrefix: string;
  city?: string | null;
  state?: string | null;
  address?: string | null;
  gstin?: string | null;
  upiId?: string | null;
  gstEnabled: boolean;
  taxInclusive: boolean;
  planName: string;
  subscriptionStatus: string;
  planExpiresAtLabel: string;
  maxProducts?: number;
  maxBillsPerMonth?: number;
  enabledModules: string[];
  loginUrl: string;
  posUrl: string;
  websiteUrl: string;
  supportEmail: string;
  supportPhone: string;
  issuedAtLabel: string;
}

function toPdfSafeAscii(raw: string): string {
  return String(raw ?? "")
    .replace(/₹/g, "Rs. ")
    .replace(/[•·]/g, "-")
    .replace(/[—–]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/✓/g, "YES")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfLiteral(raw: string): string {
  return toPdfSafeAscii(raw)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapWords(text: string, maxChars: number): string[] {
  const clean = toPdfSafeAscii(text);
  if (!clean) return ["-"];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function rgbFill(r: number, g: number, b: number): string {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} rg`;
}

function rgbStroke(r: number, g: number, b: number): string {
  return `${(r / 255).toFixed(3)} ${(g / 255).toFixed(3)} ${(b / 255).toFixed(3)} RG`;
}

/**
 * Generates an executive, zero-dependency A4 Welcome Kit PDF containing full
 * store setup, subscription, login credentials, and quick-start instructions.
 */
export function generateStoreWelcomePdf(params: StoreWelcomePdfParams): Buffer {
  const ops: string[] = [];
  const W = 595.28;
  const H = 841.89;
  const M = 36;
  const CW = W - M * 2;

  const drawRect = (
    x: number,
    yTop: number,
    w: number,
    h: number,
    fill?: [number, number, number],
    stroke?: [number, number, number],
    lineWidth = 0.8
  ) => {
    const yBottom = H - yTop - h;
    ops.push("q");
    if (fill) ops.push(rgbFill(...fill));
    if (stroke) {
      ops.push(`${lineWidth.toFixed(2)} w`);
      ops.push(rgbStroke(...stroke));
    }
    ops.push(
      `${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${
        fill && stroke ? "B" : fill ? "f" : "S"
      }`
    );
    ops.push("Q");
  };

  const drawLine = (
    x1: number,
    yTop1: number,
    x2: number,
    yTop2: number,
    stroke: [number, number, number],
    lineWidth = 0.75
  ) => {
    ops.push("q");
    ops.push(`${lineWidth.toFixed(2)} w`);
    ops.push(rgbStroke(...stroke));
    ops.push(
      `${x1.toFixed(2)} ${(H - yTop1).toFixed(2)} m ${x2.toFixed(2)} ${(H - yTop2).toFixed(2)} l S`
    );
    ops.push("Q");
  };

  const drawText = (
    text: string,
    x: number,
    yTop: number,
    opts?: {
      bold?: boolean;
      size?: number;
      color?: [number, number, number];
      alignRight?: boolean;
    }
  ) => {
    const safe = escapePdfLiteral(text);
    const size = opts?.size ?? 10;
    const font = opts?.bold ? "/F2" : "/F1";
    const color = opts?.color ?? [15, 23, 42];
    let drawX = x;
    if (opts?.alignRight) {
      // Approximate Helvetica glyph width (~0.52 * fontSize per char) for crisp right alignment
      const estW = toPdfSafeAscii(text).length * size * 0.51;
      drawX = x - estW;
    }
    ops.push("BT");
    ops.push(`${font} ${size.toFixed(1)} Tf`);
    ops.push(rgbFill(...color));
    ops.push(`${drawX.toFixed(2)} ${(H - yTop).toFixed(2)} Td`);
    ops.push(`(${safe}) Tj`);
    ops.push("ET");
  };

  // 1. Top Dark Slate Header Banner + Emerald Accent Strip
  drawRect(0, 0, W, 94, [15, 23, 42]);
  drawRect(0, 94, W, 4, [5, 150, 105]);

  drawText("BILLBADSHAH POS", M, 34, {
    bold: true,
    size: 20,
    color: [255, 255, 255],
  });
  drawText(
    "Cloud GST Billing, Inventory, Barcode & Mobile POS Platform",
    M,
    52,
    { size: 9.5, color: [167, 243, 208] }
  );
  drawText(params.websiteUrl, M, 70, {
    bold: true,
    size: 9,
    color: [203, 213, 225],
  });

  drawRect(W - M - 178, 22, 178, 22, [5, 150, 105]);
  drawText("STORE ACTIVATION KIT", W - M - 166, 36.5, {
    bold: true,
    size: 9.5,
    color: [255, 255, 255],
  });
  drawText(`Issued: ${params.issuedAtLabel}`, W - M, 62, {
    size: 8.5,
    color: [203, 213, 225],
    alignRight: true,
  });
  drawText(`Store ID: ${params.storeSlug}`, W - M, 76, {
    bold: true,
    size: 8.5,
    color: [255, 255, 255],
    alignRight: true,
  });

  let y = 116;

  // 2. Greeting Card
  drawRect(M, y, CW, 56, [240, 253, 244], [167, 243, 208], 1);
  drawText(
    `Welcome to BillBadshah POS, ${params.ownerName}!`,
    M + 14,
    y + 21,
    { bold: true, size: 13, color: [6, 78, 59] }
  );
  drawText(
    `Your workspace "${params.storeName}" (${params.categoryLabel}) is LIVE and ready for billing.`,
    M + 14,
    y + 40,
    { size: 9.5, color: [15, 118, 110] }
  );

  y += 72;

  // 3. Login Credentials Highlight Box
  drawRect(M, y, CW, 24, [15, 23, 42]);
  drawText("1. LOGIN CREDENTIALS & PORTAL LINKS (CONFIDENTIAL)", M + 12, y + 16, {
    bold: true,
    size: 9.5,
    color: [255, 255, 255],
  });
  y += 24;

  drawRect(M, y, CW, 98, [248, 250, 252], [203, 213, 225], 0.9);
  const colMid = M + CW / 2;

  drawText("Web & PWA Login URL", M + 12, y + 18, {
    bold: true,
    size: 8.5,
    color: [100, 116, 139],
  });
  drawText(params.loginUrl, M + 12, y + 32, {
    bold: true,
    size: 10.5,
    color: [5, 150, 105],
  });

  drawText("POS Billing Dashboard", colMid + 12, y + 18, {
    bold: true,
    size: 8.5,
    color: [100, 116, 139],
  });
  drawText(params.posUrl, colMid + 12, y + 32, {
    bold: true,
    size: 10,
    color: [30, 41, 59],
  });

  drawLine(M + 10, y + 43, W - M - 10, y + 43, [226, 232, 240]);

  drawText("Registered Login Email ID", M + 12, y + 58, {
    bold: true,
    size: 8.5,
    color: [100, 116, 139],
  });
  drawText(params.ownerEmail, M + 12, y + 73, {
    bold: true,
    size: 11,
    color: [15, 23, 42],
  });

  drawText("Login Password", colMid + 12, y + 58, {
    bold: true,
    size: 8.5,
    color: [100, 116, 139],
  });
  drawText(params.ownerPassword, colMid + 12, y + 73, {
    bold: true,
    size: 11,
    color: [180, 83, 9],
  });

  drawText(
    "Tip: Please update your password after first sign-in via POS -> Settings -> My Profile.",
    M + 12,
    y + 90,
    { size: 8, color: [100, 116, 139] }
  );

  y += 116;

  // 4. Store Profile & Subscription Details Table
  drawRect(M, y, CW, 24, [30, 41, 59]);
  drawText("2. STORE PROFILE & SUBSCRIPTION SUMMARY", M + 12, y + 16, {
    bold: true,
    size: 9.5,
    color: [255, 255, 255],
  });
  y += 24;

  const fullAddress =
    [params.address, params.city, params.state].filter(Boolean).join(", ") ||
    "Not specified (set in Settings)";
  const gstSummary = params.gstEnabled
    ? `Enabled (${params.taxInclusive ? "GST Inclusive" : "GST Added"})${
        params.gstin ? ` | GSTIN: ${params.gstin}` : ""
      }`
    : "Disabled (Composition / Non-GST)";

  const detailRows: Array<[string, string, string, string]> = [
    ["Business / Store Name", params.storeName, "Owner Name", params.ownerName],
    ["Industry Vertical", params.categoryLabel, "Registered Mobile", params.phone],
    ["Bill / Invoice Prefix", params.invoicePrefix, "Store UPI ID", params.upiId || "Not set yet"],
    [
      "Subscription Plan",
      `${params.planName} (${params.subscriptionStatus})`,
      "Plan Valid Until",
      params.planExpiresAtLabel,
    ],
    [
      "Plan Quotas",
      `${(params.maxProducts ?? 5000).toLocaleString()} SKUs / ${(
        params.maxBillsPerMonth ?? 25000
      ).toLocaleString()} bills/mo`,
      "GST Configuration",
      gstSummary,
    ],
  ];

  const rowH = 32;
  const tableH = detailRows.length * rowH + 34;
  drawRect(M, y, CW, tableH, [255, 255, 255], [203, 213, 225], 0.9);
  drawLine(colMid, y, colMid, y + detailRows.length * rowH, [226, 232, 240]);

  detailRows.forEach(([l1, v1, l2, v2], idx) => {
    const ry = y + idx * rowH;
    if (idx % 2 === 1) {
      drawRect(M + 0.5, ry + 0.5, CW - 1, rowH - 1, [248, 250, 252]);
    }
    drawText(l1, M + 10, ry + 12, { size: 7.8, color: [100, 116, 139] });
    drawText(v1.slice(0, 38), M + 10, ry + 24, {
      bold: true,
      size: 9,
      color: [15, 23, 42],
    });
    drawText(l2, colMid + 10, ry + 12, { size: 7.8, color: [100, 116, 139] });
    drawText(v2.slice(0, 38), colMid + 10, ry + 24, {
      bold: true,
      size: 9,
      color: [15, 23, 42],
    });
    drawLine(M, ry + rowH, W - M, ry + rowH, [226, 232, 240]);
  });

  const addrTop = y + detailRows.length * rowH;
  drawText("Store Address", M + 10, addrTop + 12, {
    size: 7.8,
    color: [100, 116, 139],
  });
  drawText(wrapWords(fullAddress, 88)[0] || fullAddress, M + 10, addrTop + 25, {
    bold: true,
    size: 9,
    color: [15, 23, 42],
  });

  y += tableH + 16;

  // 5. Enabled Modules Box
  drawRect(M, y, CW, 24, [30, 41, 59]);
  drawText("3. ENABLED MODULES & BILLING CAPABILITIES", M + 12, y + 16, {
    bold: true,
    size: 9.5,
    color: [255, 255, 255],
  });
  y += 24;

  const modulesText =
    params.enabledModules.length > 0
      ? params.enabledModules.join("  |  ")
      : "POS Billing, Inventory & Stock, Invoices, Customer Management, GST Reports";
  const modLines = wrapWords(modulesText, 88).slice(0, 4);
  const modBoxH = Math.max(46, modLines.length * 14 + 18);
  drawRect(M, y, CW, modBoxH, [248, 250, 252], [203, 213, 225], 0.9);
  modLines.forEach((ln, idx) => {
    drawText(ln, M + 12, y + 18 + idx * 14, {
      size: 8.8,
      color: [30, 41, 59],
    });
  });

  y += modBoxH + 16;

  // 6. Quick Start Steps
  drawRect(M, y, CW, 24, [5, 150, 105]);
  drawText("4. QUICK START CHECKLIST (GET LIVE IN 5 MINUTES)", M + 12, y + 16, {
    bold: true,
    size: 9.5,
    color: [255, 255, 255],
  });
  y += 24;

  const steps = [
    `1. Open ${params.loginUrl} on Desktop, Laptop, or Mobile browser and sign in with your email & password.`,
    "2. Go to Settings to upload your Shop Logo, confirm Store UPI ID (for bill QR), and select 58mm / 80mm / A4 print.",
    "3. Connect any USB Barcode Scanner or install the BillBadshah Mobile Scanner App from your POS header.",
    "4. Add your products/stock and start billing -- PWA offline mode keeps billing working even without internet.",
  ];
  const stepsBoxH = steps.length * 18 + 14;
  drawRect(M, y, CW, stepsBoxH, [255, 255, 255], [203, 213, 225], 0.9);
  steps.forEach((st, idx) => {
    drawText(st, M + 12, y + 18 + idx * 18, {
      size: 8.7,
      color: [30, 41, 59],
    });
  });

  // 7. Footer Banner
  drawRect(0, H - 46, W, 46, [15, 23, 42]);
  drawText(
    `Need Help? Support Email: ${params.supportEmail}   |   Helpline: ${params.supportPhone}`,
    M,
    H - 25,
    { bold: true, size: 9, color: [167, 243, 208] }
  );
  drawText(
    "Powered by BillBadshah POS — Automated Onboarding Kit",
    W - M,
    H - 12,
    { size: 8, color: [148, 163, 184], alignRight: true }
  );

  const rawStream = Buffer.from(ops.join("\n"), "latin1");
  const compressed = zlib.deflateSync(rawStream);

  const objects: Buffer[] = [
    Buffer.from("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n", "latin1"),
    Buffer.from("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n", "latin1"),
    Buffer.from(
      `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W.toFixed(2)} ${H.toFixed(
        2
      )}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
      "latin1"
    ),
    Buffer.from(
      "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
      "latin1"
    ),
    Buffer.from(
      "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
      "latin1"
    ),
    Buffer.concat([
      Buffer.from(
        `6 0 obj\n<< /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`,
        "latin1"
      ),
      compressed,
      Buffer.from("\nendstream\nendobj\n", "latin1"),
    ]),
  ];

  const chunks: Buffer[] = [];
  const header = Buffer.from("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n", "latin1");
  chunks.push(header);

  let offset = header.length;
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(offset);
    chunks.push(obj);
    offset += obj.length;
  }

  const xrefOffset = offset;
  const xrefLines = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i <= objects.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  chunks.push(Buffer.from(xrefLines.join(""), "latin1"));
  chunks.push(Buffer.from(trailer, "latin1"));
  return Buffer.concat(chunks);
}
