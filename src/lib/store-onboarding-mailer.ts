import { BRAND_CONFIG } from "@/lib/brand";
import { normalizePhone } from "@/lib/messaging";
import { getSmtpConfig, sendSmtpEmail } from "@/lib/smtp-mailer";
import {
  generateStoreWelcomePdf,
  type StoreWelcomePdfParams,
} from "@/lib/store-welcome-pdf";
import type { BusinessCategoryFeatures } from "@/types/pos";

export interface StoreOnboardingInput {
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
  planExpiresAt: Date | null;
  maxProducts?: number;
  maxBillsPerMonth?: number;
  features: BusinessCategoryFeatures;
  baseUrl?: string;
}

export interface StoreOnboardingDispatchResult {
  smtpConfigured: boolean;
  emailSent: boolean;
  emailProvider: string;
  emailError: string | null;
  smsConfigured: boolean;
  smsSent: boolean;
  smsProvider: string | null;
  smsError: string | null;
  smsText: string;
  whatsappUrl: string;
  pdfFilename: string;
  recipientEmail: string;
  recipientPhone: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function collectEnabledModuleLabels(f: BusinessCategoryFeatures): string[] {
  const list: string[] = [
    "POS Fast Billing & Invoices",
    "Stock & Low-Stock Alerts",
    "GST & Tax Summary Reports",
  ];
  if (f.enableBarcodeTags) list.push("Barcode & QR Tag Printing");
  if (f.enableVoiceBilling) list.push("Voice Billing Assistant");
  if (f.enableCreditLedger) list.push("Customer Credit / Udhaar Ledger");
  if (f.enablePurchases) list.push("Purchases & Supplier Ledger");
  if (f.enableReturnExchange) list.push("Returns & Exchange");
  if (f.enableCrmLoyalty) list.push("CRM, Loyalty & Coupons");
  if (f.enableShiftClose) list.push("Day Close & Cash Register");
  if (f.enableExpenses) list.push("Expense Tracker");
  if (f.enableTablesKot) list.push("Tables / Bays & KOT");
  if (f.enableKdsKitchen) list.push("KDS Live Queue");
  if (f.enableOnlineOrders) list.push("Online & Delivery Orders");
  if (f.enableRecipes) list.push("Recipes & BOM Costing");
  if (f.hasExpiryBatch) list.push("Expiry & Batch Tracking");
  if (f.hasLooseWeight) list.push("Loose Weight / Price Billing");
  if (f.hasSizeColor) list.push("Size & Color Matrix");
  if (f.hasSerialImei) list.push("Serial / IMEI Warranty");
  return list;
}

export function buildStoreWelcomeSmsText(params: {
  storeName: string;
  ownerName: string;
  ownerEmail: string;
  ownerPassword: string;
  planName: string;
  loginUrl: string;
}): string {
  return [
    `Welcome to ${BRAND_CONFIG.appName}, ${params.ownerName}!`,
    `Store "${params.storeName}" (${params.planName}) is now ACTIVE.`,
    `Login URL: ${params.loginUrl}`,
    `Email: ${params.ownerEmail}`,
    `Password: ${params.ownerPassword}`,
    `Full PDF Welcome Kit sent to your email. Support: ${BRAND_CONFIG.supportPhone}`,
  ].join("\n");
}

function buildStoreWelcomeEmailHtml(
  pdfData: StoreWelcomePdfParams,
  smsText: string
): string {
  const esc = escapeHtml;
  const addressLine =
    [pdfData.address, pdfData.city, pdfData.state].filter(Boolean).join(", ") ||
    "Configure in Settings -> Store Profile";
  const gstLabel = pdfData.gstEnabled
    ? `Enabled (${pdfData.taxInclusive ? "GST Inclusive" : "GST Added"})${
        pdfData.gstin ? ` - ${pdfData.gstin}` : ""
      }`
    : "Non-GST / Composition";

  const moduleBadges = pdfData.enabledModules
    .map(
      (m) =>
        `<span style="display:inline-block;margin:3px 4px 3px 0;padding:4px 10px;border-radius:999px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:11px;font-weight:600;">${esc(
          m
        )}</span>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>Welcome to ${esc(BRAND_CONFIG.appName)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          <!-- Top Brand Banner -->
          <tr>
            <td style="background:#0f172a;padding:24px 28px;border-bottom:4px solid #059669;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size:20px;font-weight:800;letter-spacing:0.3px;color:#ffffff;">${esc(
                      BRAND_CONFIG.appName
                    )}</div>
                    <div style="margin-top:4px;font-size:12px;color:#a7f3d0;">Multi-Category GST Billing, Inventory &amp; Barcode POS</div>
                  </td>
                  <td align="right" style="vertical-align:top;">
                    <span style="display:inline-block;background:#059669;color:#ffffff;font-size:11px;font-weight:700;padding:6px 12px;border-radius:999px;">STORE ACTIVATED</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Greeting -->
          <tr>
            <td style="padding:26px 28px 16px;">
              <h1 style="margin:0;font-size:20px;font-weight:800;color:#0f172a;">Welcome, ${esc(
                pdfData.ownerName
              )}!</h1>
              <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#334155;">
                Your store workspace <strong>${esc(
                  pdfData.storeName
                )}</strong> (${esc(
    pdfData.categoryLabel
  )}) has been created and activated by our platform team. Below are your official login credentials, subscription summary, and attached <strong>PDF Welcome Kit</strong>.
              </p>
            </td>
          </tr>

          <!-- Login Credentials Box -->
          <tr>
            <td style="padding:4px 28px 20px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0fdf4;border:1.5px solid #6ee7b7;border-radius:12px;">
                <tr>
                  <td style="padding:18px 20px;">
                    <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.8px;color:#065f46;">Official Login Credentials</div>
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:12px;font-size:13px;">
                      <tr>
                        <td style="padding:5px 0;color:#475569;width:150px;">Login Portal URL:</td>
                        <td style="padding:5px 0;font-weight:700;"><a href="${esc(
                          pdfData.loginUrl
                        )}" style="color:#059669;text-decoration:none;">${esc(
    pdfData.loginUrl
  )}</a></td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#475569;">POS Workspace:</td>
                        <td style="padding:5px 0;font-weight:600;"><a href="${esc(
                          pdfData.posUrl
                        )}" style="color:#0f172a;text-decoration:none;">${esc(
    pdfData.posUrl
  )}</a></td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#475569;">Login Email ID:</td>
                        <td style="padding:5px 0;font-weight:800;color:#0f172a;">${esc(
                          pdfData.ownerEmail
                        )}</td>
                      </tr>
                      <tr>
                        <td style="padding:5px 0;color:#475569;">Temporary Password:</td>
                        <td style="padding:5px 0;"><code style="background:#ffffff;border:1px solid #cbd5e1;padding:3px 8px;border-radius:6px;font-weight:800;color:#b45309;font-size:13px;">${esc(
                          pdfData.ownerPassword
                        )}</code></td>
                      </tr>
                    </table>
                    <div style="margin-top:16px;">
                      <a href="${esc(
                        pdfData.loginUrl
                      )}" style="display:inline-block;background:#059669;color:#ffffff;font-size:13px;font-weight:700;padding:11px 22px;border-radius:10px;text-decoration:none;">Sign In to Your Store &rarr;</a>
                    </div>
                    <p style="margin:12px 0 0;font-size:11.5px;color:#475569;">
                      Security Note: We recommend changing this password after your first sign-in under <strong>Settings &rarr; My Profile</strong>.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Store Details Table -->
          <tr>
            <td style="padding:0 28px 20px;">
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;color:#475569;margin-bottom:8px;">Store &amp; Subscription Details</div>
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;font-size:12.5px;border:1px solid #e2e8f0;border-radius:10px;">
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;width:36%;">Store Name</td>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${esc(
                    pdfData.storeName
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">Business Category</td>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    pdfData.categoryLabel
                  )}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">Subscription Plan</td>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#065f46;">${esc(
                    pdfData.planName
                  )} (${esc(pdfData.subscriptionStatus)}) &middot; Valid till ${esc(
    pdfData.planExpiresAtLabel
  )}</td>
                </tr>
                <tr>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">Registered Phone</td>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    pdfData.phone
                  )}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">Invoice Prefix &amp; UPI</td>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    pdfData.invoicePrefix
                  )} &middot; UPI: ${esc(pdfData.upiId || "Not set")}</td>
                </tr>
                <tr>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;">GST Configuration</td>
                  <td style="padding:9px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    gstLabel
                  )}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:9px 12px;color:#64748b;">Store Address</td>
                  <td style="padding:9px 12px;font-weight:600;color:#0f172a;">${esc(
                    addressLine
                  )}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Enabled Modules -->
          <tr>
            <td style="padding:0 28px 20px;">
              <div style="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:0.6px;color:#475569;margin-bottom:8px;">Enabled Modules in Your Workspace</div>
              <div>${moduleBadges}</div>
            </td>
          </tr>

          <!-- PDF Attachment Notice -->
          <tr>
            <td style="padding:0 28px 22px;">
              <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:12px 16px;font-size:12.5px;color:#1e3a8a;">
                <strong>Attached PDF Welcome Kit:</strong> Save the attached PDF file (<strong>BillBadshah-Welcome-${esc(
                  pdfData.storeSlug
                )}.pdf</strong>) for offline access to your credentials, plan quotas, and quick-start checklist.
              </div>
            </td>
          </tr>

          <!-- SMS Summary Reference -->
          <tr>
            <td style="padding:0 28px 22px;">
              <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;margin-bottom:6px;">Quick Reference Summary</div>
              <pre style="margin:0;white-space:pre-wrap;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;line-height:1.5;color:#334155;">${esc(
                smsText
              )}</pre>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="background:#0f172a;padding:18px 28px;color:#cbd5e1;font-size:12px;">
              <div style="font-weight:700;color:#ffffff;">${esc(
                BRAND_CONFIG.appName
              )} Support Desk</div>
              <div style="margin-top:4px;">
                Email: <a href="mailto:${esc(
                  BRAND_CONFIG.supportEmail
                )}" style="color:#6ee7b7;text-decoration:none;">${esc(
    BRAND_CONFIG.supportEmail
  )}</a> &middot;
                Phone: <a href="tel:${esc(
                  BRAND_CONFIG.supportPhoneTel
                )}" style="color:#6ee7b7;text-decoration:none;">${esc(
    BRAND_CONFIG.supportPhone
  )}</a> &middot;
                Web: <a href="${esc(
                  BRAND_CONFIG.websiteUrl
                )}" style="color:#6ee7b7;text-decoration:none;">${esc(
    BRAND_CONFIG.websiteLabel
  )}</a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendPlatformOnboardingSms(params: {
  phone: string;
  body: string;
}): Promise<{
  configured: boolean;
  sent: boolean;
  provider: string | null;
  error: string | null;
}> {
  const apiKey = (process.env.PLATFORM_SMS_API_KEY || "").trim();
  const provider = (process.env.PLATFORM_SMS_PROVIDER || "FAST2SMS")
    .trim()
    .toUpperCase();
  const senderId = (process.env.PLATFORM_SMS_SENDER_ID || "BLBDSH").trim();
  const templateId = (process.env.PLATFORM_SMS_TEMPLATE_ID || "").trim();

  if (!apiKey) {
    return {
      configured: false,
      sent: false,
      provider: null,
      error: null,
    };
  }

  const intlPhone = normalizePhone(params.phone);
  const local10 =
    intlPhone.startsWith("91") && intlPhone.length === 12
      ? intlPhone.slice(2)
      : intlPhone;

  try {
    if (provider === "MSG91") {
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        signal: AbortSignal.timeout(6000),
        headers: {
          authkey: apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          template_id: templateId || undefined,
          sender: senderId || undefined,
          short_url: "0",
          mobiles: intlPhone,
          message: params.body,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.type === "error") {
        return {
          configured: true,
          sent: false,
          provider: "MSG91",
          error: json?.message || `MSG91 HTTP ${res.status}`,
        };
      }
      return { configured: true, sent: true, provider: "MSG91", error: null };
    }

    // Default: FAST2SMS
    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      signal: AbortSignal.timeout(6000),
      headers: {
        authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "q",
        message: params.body,
        language: "english",
        flash: 0,
        numbers: local10,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.return === false) {
      return {
        configured: true,
        sent: false,
        provider: "FAST2SMS",
        error: json?.message || `Fast2SMS HTTP ${res.status}`,
      };
    }
    return { configured: true, sent: true, provider: "FAST2SMS", error: null };
  } catch (err) {
    return {
      configured: true,
      sent: false,
      provider,
      error: err instanceof Error ? err.message : "SMS network error",
    };
  }
}

export async function sendStoreOnboardingNotifications(
  input: StoreOnboardingInput
): Promise<StoreOnboardingDispatchResult> {
  const origin = (
    input.baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    BRAND_CONFIG.websiteUrl
  ).replace(/\/+$/, "");
  const loginUrl = `${origin}/login`;
  const posUrl = `${origin}/pos`;

  const planExpiresAtLabel = input.planExpiresAt
    ? input.planExpiresAt.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Lifetime / Custom";

  const issuedAtLabel = new Date().toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const pdfData: StoreWelcomePdfParams = {
    storeName: input.storeName,
    storeSlug: input.storeSlug,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    ownerPassword: input.ownerPassword,
    phone: input.phone,
    categoryLabel: input.categoryLabel,
    invoicePrefix: input.invoicePrefix,
    city: input.city,
    state: input.state,
    address: input.address,
    gstin: input.gstin,
    upiId: input.upiId,
    gstEnabled: input.gstEnabled,
    taxInclusive: input.taxInclusive,
    planName: input.planName,
    subscriptionStatus: input.subscriptionStatus,
    planExpiresAtLabel,
    maxProducts: input.maxProducts,
    maxBillsPerMonth: input.maxBillsPerMonth,
    enabledModules: collectEnabledModuleLabels(input.features),
    loginUrl,
    posUrl,
    websiteUrl: BRAND_CONFIG.websiteUrl,
    supportEmail: BRAND_CONFIG.supportEmail,
    supportPhone: BRAND_CONFIG.supportPhone,
    issuedAtLabel,
  };

  const smsText = buildStoreWelcomeSmsText({
    storeName: input.storeName,
    ownerName: input.ownerName,
    ownerEmail: input.ownerEmail,
    ownerPassword: input.ownerPassword,
    planName: input.planName,
    loginUrl,
  });

  const intlPhone = normalizePhone(input.phone);
  const whatsappUrl = `https://wa.me/${intlPhone}?text=${encodeURIComponent(smsText)}`;

  const pdfFilename = `BillBadshah-Welcome-${input.storeSlug}.pdf`;
  const pdfBuffer = generateStoreWelcomePdf(pdfData);

  const subject = `Welcome to ${BRAND_CONFIG.appName} — "${input.storeName}" Activated (Login Details & PDF Kit)`;
  const html = buildStoreWelcomeEmailHtml(pdfData, smsText);
  const plainText = [
    `Welcome to ${BRAND_CONFIG.appName}, ${input.ownerName}!`,
    ``,
    `Your store "${input.storeName}" (${input.categoryLabel}) is now LIVE.`,
    ``,
    `--- LOGIN CREDENTIALS ---`,
    `Login URL: ${loginUrl}`,
    `POS URL: ${posUrl}`,
    `Email ID: ${input.ownerEmail}`,
    `Password: ${input.ownerPassword}`,
    ``,
    `--- SUBSCRIPTION & STORE INFO ---`,
    `Plan: ${input.planName} (${input.subscriptionStatus}) | Valid Till: ${planExpiresAtLabel}`,
    `Invoice Prefix: ${input.invoicePrefix} | Mobile: ${input.phone}`,
    `UPI ID: ${input.upiId || "Not set"} | GSTIN: ${input.gstin || "Not set"}`,
    ``,
    `Your complete Store Activation Kit PDF (${pdfFilename}) is attached to this email.`,
    ``,
    `Support: ${BRAND_CONFIG.supportEmail} | ${BRAND_CONFIG.supportPhone} | ${BRAND_CONFIG.websiteUrl}`,
  ].join("\n");

  const smtpCfg = getSmtpConfig();

  const [emailRes, smsRes] = await Promise.all([
    sendSmtpEmail({
      to: input.ownerEmail,
      subject,
      text: plainText,
      html,
      attachments: [
        {
          filename: pdfFilename,
          contentType: "application/pdf",
          content: pdfBuffer,
        },
      ],
    }),
    sendPlatformOnboardingSms({
      phone: input.phone,
      body: smsText,
    }),
  ]);

  return {
    smtpConfigured: Boolean(smtpCfg),
    emailSent: emailRes.ok,
    emailProvider: emailRes.provider,
    emailError: emailRes.error ?? null,
    smsConfigured: smsRes.configured,
    smsSent: smsRes.sent,
    smsProvider: smsRes.provider,
    smsError: smsRes.error,
    smsText,
    whatsappUrl,
    pdfFilename,
    recipientEmail: input.ownerEmail,
    recipientPhone: input.phone,
  };
}
