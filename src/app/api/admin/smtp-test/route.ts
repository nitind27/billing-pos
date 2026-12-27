import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { BRAND_CONFIG } from "@/lib/brand";
import { getSmtpConfig, sendSmtpEmail } from "@/lib/smtp-mailer";
import { generateStoreWelcomePdf } from "@/lib/store-welcome-pdf";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const cfg = getSmtpConfig();
  return NextResponse.json({
    configured: Boolean(cfg),
    host: cfg?.host || process.env.SMTP_HOST || "smtp.gmail.com",
    port: cfg?.port || Number(process.env.SMTP_PORT || "465"),
    user: cfg?.user || "",
    fromEmail: cfg?.fromEmail || "",
  });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session || session.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const cfg = getSmtpConfig();
  if (!cfg) {
    return NextResponse.json(
      {
        error:
          "SMTP credentials are missing in .env. Please add SMTP_USER and SMTP_PASS (Gmail App Password) and restart the app.",
      },
      { status: 400 }
    );
  }

  const body = await request.json().catch(() => ({}));
  const testTo =
    typeof body?.to === "string" && body.to.trim()
      ? body.to.trim().toLowerCase()
      : session.email;

  const samplePdf = generateStoreWelcomePdf({
    storeName: "BillBadshah SMTP Verification Store",
    storeSlug: "smtp-test",
    ownerName: session.name,
    ownerEmail: testTo,
    ownerPassword: "DemoPassword@123",
    phone: BRAND_CONFIG.supportPhone,
    categoryLabel: "Multi-Category POS",
    invoicePrefix: "BBP",
    city: "India",
    gstEnabled: true,
    taxInclusive: true,
    planName: "Retail Pro",
    subscriptionStatus: "ACTIVE",
    planExpiresAtLabel: "30 Days Trial",
    maxProducts: 5000,
    maxBillsPerMonth: 25000,
    enabledModules: [
      "POS Fast Billing & Invoices",
      "Barcode & QR Tag Printing",
      "Voice Billing Assistant",
      "Customer Credit / Udhaar Ledger",
    ],
    loginUrl: `${BRAND_CONFIG.websiteUrl}/login`,
    posUrl: `${BRAND_CONFIG.websiteUrl}/pos`,
    websiteUrl: BRAND_CONFIG.websiteUrl,
    supportEmail: BRAND_CONFIG.supportEmail,
    supportPhone: BRAND_CONFIG.supportPhone,
    issuedAtLabel: new Date().toLocaleDateString("en-IN"),
  });

  const res = await sendSmtpEmail({
    to: testTo,
    subject: `${BRAND_CONFIG.appName} — SMTP & PDF Welcome Kit Test Passed`,
    text: `Hello ${session.name},\n\nYour ${BRAND_CONFIG.appName} SMTP mail system (${cfg.host}:${cfg.port}) is working properly. A sample Store Onboarding PDF is attached.\n\nSupport: ${BRAND_CONFIG.supportEmail}`,
    html: `<div style="font-family:Arial,sans-serif;padding:20px;background:#f8fafc;border-radius:12px;border:1px solid #cbd5e1;">
      <h2 style="margin:0 0 8px;color:#059669;">${BRAND_CONFIG.appName} SMTP Test Successful</h2>
      <p style="margin:0 0 12px;color:#334155;">Hello <strong>${session.name}</strong>, your SMTP server (<strong>${cfg.host}:${cfg.port}</strong>) and attached Store Welcome Kit PDF delivery are working properly.</p>
      <p style="margin:0;font-size:12px;color:#64748b;">Every new store created in Super Admin will now receive this formatted email + PDF automatically.</p>
    </div>`,
    attachments: [
      {
        filename: "BillBadshah-SMTP-Test-Kit.pdf",
        contentType: "application/pdf",
        content: samplePdf,
      },
    ],
  });

  if (!res.ok) {
    return NextResponse.json(
      { error: res.error || "SMTP send failed." },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    message: `Test email + sample PDF sent to ${testTo} via ${res.provider}`,
  });
}
