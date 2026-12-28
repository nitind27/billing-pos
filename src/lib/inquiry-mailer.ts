import { BRAND_CONFIG } from "@/lib/brand";
import type { SalesInquiryDTO } from "@/lib/inquiry-server";
import { normalizePhone } from "@/lib/messaging";
import { prisma } from "@/lib/prisma";
import { getSmtpConfig, sendSmtpEmail } from "@/lib/smtp-mailer";

function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function resolveAdminNotificationEmail(): Promise<string | null> {
  const envEmail = process.env.INQUIRY_NOTIFY_EMAIL?.trim().toLowerCase();
  if (envEmail && envEmail.includes("@")) return envEmail;

  try {
    const admin = await prisma.user.findFirst({
      where: { role: "SUPER_ADMIN", isActive: true },
      orderBy: { createdAt: "asc" },
      select: { email: true },
    });
    if (admin?.email) return admin.email.trim().toLowerCase();
  } catch {
    // Fallback below if DB lookup unavailable
  }

  const smtp = getSmtpConfig();
  if (smtp?.user && smtp.user.includes("@")) return smtp.user.trim().toLowerCase();
  if (smtp?.fromEmail && smtp.fromEmail.includes("@")) {
    return smtp.fromEmail.trim().toLowerCase();
  }
  return BRAND_CONFIG.supportEmail;
}

export async function sendInquiryAlertEmail(
  inquiry: SalesInquiryDTO,
  baseUrl?: string
): Promise<{ ok: boolean; recipient: string | null; error?: string }> {
  const recipient = await resolveAdminNotificationEmail();
  if (!recipient) {
    return { ok: false, recipient: null, error: "No admin email resolved." };
  }

  const origin = (
    baseUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    BRAND_CONFIG.websiteUrl
  ).replace(/\/+$/, "");
  const adminInboxUrl = `${origin}/admin/inquiries`;
  const waPhone = normalizePhone(inquiry.phone);
  const waReplyText = encodeURIComponent(
    `Namaste ${inquiry.name}! Thank you for contacting ${BRAND_CONFIG.appName} (${BRAND_CONFIG.websiteLabel}) regarding ${inquiry.itemsInterested.join(", ")}. Let's schedule your quick live demo & quote!`
  );
  const waUrl = `https://wa.me/${waPhone}?text=${waReplyText}`;

  const locationText =
    [inquiry.city, inquiry.state].filter(Boolean).join(", ") || "Not specified";
  const createdLabel = new Date(inquiry.createdAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  const subject = `New POS Lead #${inquiry.inquiryNo}: ${inquiry.name} (${inquiry.businessType}${
    inquiry.city ? ` - ${inquiry.city}` : ""
  }) | ${BRAND_CONFIG.name}`;

  const plainText = [
    `NEW SALES / HARDWARE INQUIRY RECEIVED`,
    `=====================================`,
    `Inquiry No   : #${inquiry.inquiryNo}`,
    `Received At  : ${createdLabel}`,
    `Customer     : ${inquiry.name}`,
    `Business     : ${inquiry.businessName || "Not provided"}`,
    `Category     : ${inquiry.businessType}`,
    `Mobile Phone : +91 ${inquiry.phone}`,
    `Email        : ${inquiry.email || "Not provided"}`,
    `City / State : ${locationText}`,
    `Counters/Qty : ${inquiry.quantityNote || "1 Counter Setup"}`,
    `Interested In: ${inquiry.itemsInterested.join(", ")}`,
    `Source Page  : ${inquiry.sourcePage || "/"}`,
    ``,
    `Requirement / Message:`,
    inquiry.message || "(No extra notes)",
    ``,
    `Quick Actions:`,
    `- Reply on WhatsApp: ${waUrl}`,
    `- Open Super Admin Inquiries: ${adminInboxUrl}`,
  ].join("\n");

  const esc = escapeHtml;
  const itemPills = inquiry.itemsInterested
    .map(
      (item) =>
        `<span style="display:inline-block;margin:3px 5px 3px 0;padding:4px 10px;border-radius:999px;background:#ecfdf5;border:1px solid #a7f3d0;color:#065f46;font-size:11.5px;font-weight:700;">${esc(
          item
        )}</span>`
    )
    .join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>New POS Lead #${esc(inquiry.inquiryNo)}</title>
</head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background:#f1f5f9;">
    <tr>
      <td align="center">
        <table role="presentation" width="620" cellspacing="0" cellpadding="0" style="max-width:620px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
          <tr>
            <td style="background:#0f172a;padding:22px 26px;border-bottom:4px solid #059669;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <div style="font-size:18px;font-weight:800;color:#ffffff;">${esc(
                      BRAND_CONFIG.appName
                    )} — New Lead Alert</div>
                    <div style="margin-top:3px;font-size:12px;color:#a7f3d0;">Inquiry #${esc(
                      inquiry.inquiryNo
                    )} &middot; ${esc(createdLabel)}</div>
                  </td>
                  <td align="right" style="vertical-align:top;">
                    <span style="display:inline-block;background:#f59e0b;color:#0f172a;font-size:11px;font-weight:800;padding:5px 11px;border-radius:999px;">NEW INQUIRY</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <tr>
            <td style="padding:22px 26px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #e2e8f0;font-size:13px;">
                <tr style="background:#f8fafc;">
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;width:36%;">Customer Name</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:800;color:#0f172a;">${esc(
                    inquiry.name
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Business / Shop Name</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;">${esc(
                    inquiry.businessName || "Not provided"
                  )}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Mobile / WhatsApp</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:800;">
                    <a href="tel:+91${esc(inquiry.phone)}" style="color:#059669;text-decoration:none;">+91 ${esc(
                      inquiry.phone
                    )}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Email Address</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${esc(
                    inquiry.email || "Not provided"
                  )}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Category</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    inquiry.businessType
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">City &amp; State</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    locationText
                  )}</td>
                </tr>
                <tr style="background:#f8fafc;">
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;">Counter / Quantity</td>
                  <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#0f172a;">${esc(
                    inquiry.quantityNote || "1 Counter Setup"
                  )}</td>
                </tr>
                <tr>
                  <td style="padding:10px 14px;color:#64748b;">Source Page</td>
                  <td style="padding:10px 14px;color:#475569;">${esc(
                    inquiry.sourcePage || "/"
                  )}</td>
                </tr>
              </table>

              <div style="margin-top:16px;">
                <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.5px;color:#64748b;margin-bottom:6px;">Requested Software / POS Hardware</div>
                <div>${itemPills}</div>
              </div>

              ${
                inquiry.message
                  ? `<div style="margin-top:16px;padding:12px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
                      <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#64748b;margin-bottom:4px;">Requirement Message</div>
                      <div style="font-size:13px;line-height:1.55;color:#1e293b;">${esc(
                        inquiry.message
                      )}</div>
                    </div>`
                  : ""
              }

              <div style="margin-top:20px;">
                <a href="${esc(
                  waUrl
                )}" style="display:inline-block;margin-right:8px;margin-bottom:8px;background:#059669;color:#ffffff;font-size:12.5px;font-weight:700;padding:11px 18px;border-radius:10px;text-decoration:none;">WhatsApp Customer &rarr;</a>
                <a href="${esc(
                  adminInboxUrl
                )}" style="display:inline-block;margin-bottom:8px;background:#0f172a;color:#ffffff;font-size:12.5px;font-weight:700;padding:11px 18px;border-radius:10px;text-decoration:none;">Open Super Admin Inbox</a>
              </div>
            </td>
          </tr>

          <tr>
            <td style="background:#0f172a;padding:14px 26px;font-size:11.5px;color:#94a3b8;">
              Automated Lead Notification from <strong style="color:#ffffff;">${esc(
                BRAND_CONFIG.websiteLabel
              )}</strong> &middot; Saved in Super Admin &rarr; Inquiries
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const mailRes = await sendSmtpEmail({
    to: recipient,
    subject,
    text: plainText,
    html,
  });

  // Also send a polite confirmation to the lead if they shared their email
  if (mailRes.ok && inquiry.email) {
    await sendSmtpEmail({
      to: inquiry.email,
      subject: `Thank you for contacting ${BRAND_CONFIG.appName} (#${inquiry.inquiryNo})`,
      text: `Namaste ${inquiry.name},\n\nWe received your inquiry (#${inquiry.inquiryNo}) for ${inquiry.itemsInterested.join(", ")}. Our team will call or WhatsApp you shortly on +91 ${inquiry.phone}.\n\nSupport: ${BRAND_CONFIG.supportPhone} | ${BRAND_CONFIG.supportEmail}\nWebsite: ${BRAND_CONFIG.websiteUrl}`,
      html: `<div style="font-family:Arial,sans-serif;padding:20px;background:#f8fafc;border-radius:12px;border:1px solid #e2e8f0;max-width:540px;">
        <h2 style="margin:0 0 8px;color:#059669;">Inquiry Received — #${esc(inquiry.inquiryNo)}</h2>
        <p style="margin:0 0 12px;color:#334155;">Namaste <strong>${esc(inquiry.name)}</strong>, thank you for contacting <strong>${esc(BRAND_CONFIG.appName)}</strong>. Our team will reach out shortly on <strong>+91 ${esc(inquiry.phone)}</strong> with your demo &amp; pricing details.</p>
        <p style="margin:0;font-size:12px;color:#64748b;">Need urgent setup? Call/WhatsApp <strong>${esc(BRAND_CONFIG.supportPhone)}</strong></p>
      </div>`,
    }).catch(() => null);
  }

  return { ok: mailRes.ok, recipient, error: mailRes.error };
}
