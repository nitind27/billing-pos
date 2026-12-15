import type { MessageChannel, MessageStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { formatINR } from "@/lib/format";

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function formatInvoiceMessageText(params: {
  storeName: string;
  storePhone: string;
  upiId?: string | null;
  invoiceNo: string;
  customerName: string;
  grandTotal: number;
  paidAmount: number;
  dueAmount: number;
  itemCount: number;
}): string {
  const {
    storeName,
    storePhone,
    upiId,
    invoiceNo,
    customerName,
    grandTotal,
    paidAmount,
    dueAmount,
    itemCount,
  } = params;

  const lines = [
    `Hello ${customerName},`,
    `Thank you for shopping at *${storeName}*!`,
    `Invoice: *#${invoiceNo}* (${itemCount} items)`,
    `Total Bill: *${formatINR(grandTotal)}*`,
  ];

  if (dueAmount > 0) {
    lines.push(`Paid Now: ${formatINR(paidAmount)}`);
    lines.push(`Balance Due: *${formatINR(dueAmount)}*`);
  } else {
    lines.push(`Payment Status: PAID (${formatINR(paidAmount)})`);
  }

  if (upiId) {
    lines.push(`UPI ID: ${upiId}`);
  }
  lines.push(`Store Contact: ${storePhone}`);
  return lines.join("\n");
}

export function formatReminderMessageText(params: {
  storeName: string;
  storePhone: string;
  upiId?: string | null;
  customerName: string;
  balanceDue: number;
}): string {
  const { storeName, storePhone, upiId, customerName, balanceDue } = params;
  const lines = [
    `Hello ${customerName},`,
    `Friendly payment reminder from *${storeName}*.`,
    `Your current balance due is *${formatINR(balanceDue)}*.`,
  ];
  if (upiId) {
    lines.push(`You can pay conveniently via UPI ID: ${upiId}`);
  }
  lines.push(`Questions? Call us at ${storePhone}. Thank you!`);
  return lines.join("\n");
}

export interface DispatchResult {
  ok: boolean;
  status: MessageStatus;
  provider: string;
  fallbackUrl?: string;
  error?: string;
  logId: string;
}

export async function dispatchStoreMessage(params: {
  storeId: string;
  channel: MessageChannel;
  recipientPhone: string;
  recipientName?: string | null;
  purpose: "INVOICE" | "REMINDER" | "TEST";
  referenceNo?: string | null;
  body: string;
}): Promise<DispatchResult> {
  const {
    storeId,
    channel,
    recipientPhone,
    recipientName,
    purpose,
    referenceNo,
    body,
  } = params;

  const store = await prisma.store.findUnique({
    where: { id: storeId },
    include: { plan: true, messagingConfig: true },
  });

  if (!store) {
    throw new Error("Store not found.");
  }

  if (
    store.subscriptionStatus === "EXPIRED" ||
    store.subscriptionStatus === "SUSPENDED"
  ) {
    throw new Error(
      `Store subscription is ${store.subscriptionStatus.toLowerCase()}. Please renew your plan.`
    );
  }

  if (channel === "WHATSAPP" && store.plan && !store.plan.allowWhatsapp) {
    throw new Error(
      `Your current plan (${store.plan.name}) does not include WhatsApp messaging. Upgrade plan from Super Admin.`
    );
  }
  if (channel === "SMS" && store.plan && !store.plan.allowSms) {
    throw new Error(
      `Your current plan (${store.plan.name}) does not include SMS messaging. Upgrade plan from Super Admin.`
    );
  }

  const intlPhone = normalizePhone(recipientPhone);
  if (intlPhone.length < 10) {
    throw new Error("Valid customer mobile number is required.");
  }

  const cfg = store.messagingConfig;

  if (channel === "WHATSAPP") {
    const provider = cfg?.whatsappProvider || "WA_LINK";

    // Meta WhatsApp Cloud API
    if (
      cfg?.whatsappEnabled &&
      provider === "META_CLOUD" &&
      cfg.whatsappPhoneId &&
      cfg.whatsappToken
    ) {
      try {
        const metaPayload = cfg.whatsappTemplate
          ? {
              messaging_product: "whatsapp",
              to: intlPhone,
              type: "template",
              template: {
                name: cfg.whatsappTemplate,
                language: { code: "en" },
              },
            }
          : {
              messaging_product: "whatsapp",
              to: intlPhone,
              type: "text",
              text: { body },
            };

        const res = await fetch(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(cfg.whatsappPhoneId)}/messages`,
          {
            method: "POST",
            signal: AbortSignal.timeout(6000),
            headers: {
              Authorization: `Bearer ${cfg.whatsappToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(metaPayload),
          }
        );

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const errMsg =
            json?.error?.message || `Meta API HTTP ${res.status}`;
          const log = await prisma.messageLog.create({
            data: {
              storeId,
              channel: "WHATSAPP",
              provider: "META_CLOUD",
              recipientPhone: intlPhone,
              recipientName: recipientName ?? null,
              purpose,
              referenceNo: referenceNo ?? null,
              body,
              status: "FAILED",
              errorMessage: errMsg,
            },
          });
          return {
            ok: false,
            status: "FAILED",
            provider: "META_CLOUD",
            error: errMsg,
            logId: log.id,
          };
        }

        const log = await prisma.messageLog.create({
          data: {
            storeId,
            channel: "WHATSAPP",
            provider: "META_CLOUD",
            recipientPhone: intlPhone,
            recipientName: recipientName ?? null,
            purpose,
            referenceNo: referenceNo ?? null,
            body,
            status: "SENT",
          },
        });
        return { ok: true, status: "SENT", provider: "META_CLOUD", logId: log.id };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Network error";
        const log = await prisma.messageLog.create({
          data: {
            storeId,
            channel: "WHATSAPP",
            provider: "META_CLOUD",
            recipientPhone: intlPhone,
            recipientName: recipientName ?? null,
            purpose,
            referenceNo: referenceNo ?? null,
            body,
            status: "FAILED",
            errorMessage: errMsg,
          },
        });
        return {
          ok: false,
          status: "FAILED",
          provider: "META_CLOUD",
          error: errMsg,
          logId: log.id,
        };
      }
    }

    // Custom WhatsApp HTTP Webhook / Gateway
    if (
      cfg?.whatsappEnabled &&
      provider === "CUSTOM_WEBHOOK" &&
      cfg.whatsappWebhookUrl
    ) {
      try {
        const res = await fetch(cfg.whatsappWebhookUrl, {
          method: "POST",
          signal: AbortSignal.timeout(6000),
          headers: {
            "Content-Type": "application/json",
            ...(cfg.whatsappToken
              ? { Authorization: `Bearer ${cfg.whatsappToken}` }
              : {}),
          },
          body: JSON.stringify({
            phone: intlPhone,
            message: body,
            recipientName,
            purpose,
            referenceNo,
          }),
        });

        const ok = res.ok;
        const errMsg = ok ? null : `Webhook HTTP ${res.status}`;
        const log = await prisma.messageLog.create({
          data: {
            storeId,
            channel: "WHATSAPP",
            provider: "CUSTOM_WEBHOOK",
            recipientPhone: intlPhone,
            recipientName: recipientName ?? null,
            purpose,
            referenceNo: referenceNo ?? null,
            body,
            status: ok ? "SENT" : "FAILED",
            errorMessage: errMsg,
          },
        });
        return {
          ok,
          status: ok ? "SENT" : "FAILED",
          provider: "CUSTOM_WEBHOOK",
          error: errMsg ?? undefined,
          logId: log.id,
        };
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "Webhook error";
        const log = await prisma.messageLog.create({
          data: {
            storeId,
            channel: "WHATSAPP",
            provider: "CUSTOM_WEBHOOK",
            recipientPhone: intlPhone,
            recipientName: recipientName ?? null,
            purpose,
            referenceNo: referenceNo ?? null,
            body,
            status: "FAILED",
            errorMessage: errMsg,
          },
        });
        return {
          ok: false,
          status: "FAILED",
          provider: "CUSTOM_WEBHOOK",
          error: errMsg,
          logId: log.id,
        };
      }
    }

    // Zero-config Click-to-WhatsApp Deep Link fallback
    const fallbackUrl = `https://wa.me/${intlPhone}?text=${encodeURIComponent(body)}`;
    const log = await prisma.messageLog.create({
      data: {
        storeId,
        channel: "WHATSAPP",
        provider: "WA_LINK",
        recipientPhone: intlPhone,
        recipientName: recipientName ?? null,
        purpose,
        referenceNo: referenceNo ?? null,
        body,
        status: "WA_LINK",
      },
    });
    return {
      ok: true,
      status: "WA_LINK",
      provider: "WA_LINK",
      fallbackUrl,
      logId: log.id,
    };
  }

  // SMS Channel
  if (!cfg?.smsEnabled) {
    throw new Error(
      "SMS Gateway is disabled. Enable and configure your SMS API key in Settings -> Messaging."
    );
  }

  const smsProvider = cfg.smsProvider || "FAST2SMS";
  const local10 = intlPhone.startsWith("91") && intlPhone.length === 12
    ? intlPhone.slice(2)
    : intlPhone;

  try {
    let ok = false;
    let errMsg: string | undefined;

    if (smsProvider === "FAST2SMS") {
      if (!cfg.smsApiKey) {
        throw new Error("Fast2SMS API Key is missing in Settings.");
      }
      const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        signal: AbortSignal.timeout(6000),
        headers: {
          authorization: cfg.smsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "q",
          message: body,
          language: "english",
          flash: 0,
          numbers: local10,
        }),
      });
      const json = await res.json().catch(() => ({}));
      ok = res.ok && json?.return !== false;
      if (!ok) {
        errMsg = json?.message || `Fast2SMS HTTP ${res.status}`;
      }
    } else if (smsProvider === "MSG91") {
      if (!cfg.smsApiKey) {
        throw new Error("MSG91 Auth Key is missing in Settings.");
      }
      const res = await fetch("https://control.msg91.com/api/v5/flow/", {
        method: "POST",
        signal: AbortSignal.timeout(6000),
        headers: {
          authkey: cfg.smsApiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          template_id: cfg.smsTemplateId || undefined,
          sender: cfg.smsSenderId || undefined,
          short_url: "0",
          mobiles: intlPhone,
          message: body,
        }),
      });
      const json = await res.json().catch(() => ({}));
      ok = res.ok && json?.type !== "error";
      if (!ok) errMsg = json?.message || `MSG91 HTTP ${res.status}`;
    } else if (smsProvider === "TWILIO") {
      // Expected format in smsApiKey: "ACCOUNT_SID:AUTH_TOKEN"
      const [sid, token] = (cfg.smsApiKey || "").split(":");
      if (!sid || !token || !cfg.smsSenderId) {
        throw new Error(
          "For Twilio, enter 'ACCOUNT_SID:AUTH_TOKEN' in API Key and your Twilio From Number in Sender ID."
        );
      }
      const form = new URLSearchParams({
        To: `+${intlPhone}`,
        From: cfg.smsSenderId,
        Body: body,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
        {
          method: "POST",
          signal: AbortSignal.timeout(6000),
          headers: {
            Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );
      const json = await res.json().catch(() => ({}));
      ok = res.ok;
      if (!ok) errMsg = json?.message || `Twilio HTTP ${res.status}`;
    } else {
      // CUSTOM_WEBHOOK
      if (!cfg.smsWebhookUrl) {
        throw new Error("Custom SMS Webhook URL is missing in Settings.");
      }
      const res = await fetch(cfg.smsWebhookUrl, {
        method: "POST",
        signal: AbortSignal.timeout(6000),
        headers: {
          "Content-Type": "application/json",
          ...(cfg.smsApiKey
            ? { Authorization: `Bearer ${cfg.smsApiKey}` }
            : {}),
        },
        body: JSON.stringify({
          phone: intlPhone,
          message: body,
          senderId: cfg.smsSenderId,
          templateId: cfg.smsTemplateId,
          purpose,
          referenceNo,
        }),
      });
      ok = res.ok;
      if (!ok) errMsg = `SMS Webhook HTTP ${res.status}`;
    }

    const log = await prisma.messageLog.create({
      data: {
        storeId,
        channel: "SMS",
        provider: smsProvider,
        recipientPhone: intlPhone,
        recipientName: recipientName ?? null,
        purpose,
        referenceNo: referenceNo ?? null,
        body,
        status: ok ? "SENT" : "FAILED",
        errorMessage: errMsg ?? null,
      },
    });

    return {
      ok,
      status: ok ? "SENT" : "FAILED",
      provider: smsProvider,
      error: errMsg,
      logId: log.id,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "SMS send error";
    const log = await prisma.messageLog.create({
      data: {
        storeId,
        channel: "SMS",
        provider: smsProvider,
        recipientPhone: intlPhone,
        recipientName: recipientName ?? null,
        purpose,
        referenceNo: referenceNo ?? null,
        body,
        status: "FAILED",
        errorMessage: errMsg,
      },
    });
    return {
      ok: false,
      status: "FAILED",
      provider: smsProvider,
      error: errMsg,
      logId: log.id,
    };
  }
}
