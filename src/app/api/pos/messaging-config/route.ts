import { NextResponse } from "next/server";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

function maskSecret(val: string | null): string {
  if (!val) return "";
  if (val.length <= 6) return "••••••";
  return `${val.slice(0, 3)}••••••${val.slice(-3)}`;
}

export async function GET() {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const config = await prisma.storeMessagingConfig.upsert({
    where: { storeId },
    update: {},
    create: { storeId },
  });

  return NextResponse.json({
    config: {
      whatsappEnabled: config.whatsappEnabled,
      whatsappProvider: config.whatsappProvider,
      whatsappPhoneId: config.whatsappPhoneId ?? "",
      whatsappToken: "",
      hasWhatsappToken: Boolean(config.whatsappToken),
      whatsappTokenPreview: maskSecret(config.whatsappToken),
      whatsappWebhookUrl: config.whatsappWebhookUrl ?? "",
      whatsappTemplate: config.whatsappTemplate ?? "",
      smsEnabled: config.smsEnabled,
      smsProvider: config.smsProvider,
      smsApiKey: "",
      hasSmsApiKey: Boolean(config.smsApiKey),
      smsApiKeyPreview: maskSecret(config.smsApiKey),
      smsSenderId: config.smsSenderId ?? "",
      smsTemplateId: config.smsTemplateId ?? "",
      smsWebhookUrl: config.smsWebhookUrl ?? "",
      autoSendInvoiceWhatsapp: config.autoSendInvoiceWhatsapp,
      autoSendInvoiceSms: config.autoSendInvoiceSms,
    },
  });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (session.role === "CASHIER") {
    return NextResponse.json(
      { error: "Only store owner or Super Admin can update messaging settings." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    const updated = await prisma.storeMessagingConfig.upsert({
      where: { storeId },
      create: {
        storeId,
        whatsappEnabled: Boolean(body.whatsappEnabled),
        whatsappProvider: String(body.whatsappProvider || "META_CLOUD"),
        whatsappPhoneId: String(body.whatsappPhoneId || "").trim() || null,
        whatsappToken: String(body.whatsappToken || "").trim() || null,
        whatsappWebhookUrl:
          String(body.whatsappWebhookUrl || "").trim() || null,
        whatsappTemplate: String(body.whatsappTemplate || "").trim() || null,
        smsEnabled: Boolean(body.smsEnabled),
        smsProvider: String(body.smsProvider || "FAST2SMS"),
        smsApiKey: String(body.smsApiKey || "").trim() || null,
        smsSenderId: String(body.smsSenderId || "").trim() || null,
        smsTemplateId: String(body.smsTemplateId || "").trim() || null,
        smsWebhookUrl: String(body.smsWebhookUrl || "").trim() || null,
        autoSendInvoiceWhatsapp: Boolean(body.autoSendInvoiceWhatsapp),
        autoSendInvoiceSms: Boolean(body.autoSendInvoiceSms),
      },
      update: {
        ...(typeof body.whatsappEnabled === "boolean"
          ? { whatsappEnabled: body.whatsappEnabled }
          : {}),
        ...(typeof body.whatsappProvider === "string"
          ? { whatsappProvider: body.whatsappProvider }
          : {}),
        ...(typeof body.whatsappPhoneId === "string"
          ? { whatsappPhoneId: body.whatsappPhoneId.trim() || null }
          : {}),
        ...(typeof body.whatsappToken === "string" && body.whatsappToken.trim()
          ? { whatsappToken: body.whatsappToken.trim() }
          : {}),
        ...(typeof body.whatsappWebhookUrl === "string"
          ? { whatsappWebhookUrl: body.whatsappWebhookUrl.trim() || null }
          : {}),
        ...(typeof body.whatsappTemplate === "string"
          ? { whatsappTemplate: body.whatsappTemplate.trim() || null }
          : {}),
        ...(typeof body.smsEnabled === "boolean"
          ? { smsEnabled: body.smsEnabled }
          : {}),
        ...(typeof body.smsProvider === "string"
          ? { smsProvider: body.smsProvider }
          : {}),
        ...(typeof body.smsApiKey === "string" && body.smsApiKey.trim()
          ? { smsApiKey: body.smsApiKey.trim() }
          : {}),
        ...(typeof body.smsSenderId === "string"
          ? { smsSenderId: body.smsSenderId.trim() || null }
          : {}),
        ...(typeof body.smsTemplateId === "string"
          ? { smsTemplateId: body.smsTemplateId.trim() || null }
          : {}),
        ...(typeof body.smsWebhookUrl === "string"
          ? { smsWebhookUrl: body.smsWebhookUrl.trim() || null }
          : {}),
        ...(typeof body.autoSendInvoiceWhatsapp === "boolean"
          ? { autoSendInvoiceWhatsapp: body.autoSendInvoiceWhatsapp }
          : {}),
        ...(typeof body.autoSendInvoiceSms === "boolean"
          ? { autoSendInvoiceSms: body.autoSendInvoiceSms }
          : {}),
      },
    });

    return NextResponse.json({
      config: {
        whatsappEnabled: updated.whatsappEnabled,
        whatsappProvider: updated.whatsappProvider,
        whatsappPhoneId: updated.whatsappPhoneId ?? "",
        whatsappToken: "",
        hasWhatsappToken: Boolean(updated.whatsappToken),
        whatsappTokenPreview: maskSecret(updated.whatsappToken),
        whatsappWebhookUrl: updated.whatsappWebhookUrl ?? "",
        whatsappTemplate: updated.whatsappTemplate ?? "",
        smsEnabled: updated.smsEnabled,
        smsProvider: updated.smsProvider,
        smsApiKey: "",
        hasSmsApiKey: Boolean(updated.smsApiKey),
        smsApiKeyPreview: maskSecret(updated.smsApiKey),
        smsSenderId: updated.smsSenderId ?? "",
        smsTemplateId: updated.smsTemplateId ?? "",
        smsWebhookUrl: updated.smsWebhookUrl ?? "",
        autoSendInvoiceWhatsapp: updated.autoSendInvoiceWhatsapp,
        autoSendInvoiceSms: updated.autoSendInvoiceSms,
      },
    });
  } catch (error) {
    console.error("Update messaging config error:", error);
    return NextResponse.json(
      { error: "Failed to save messaging settings." },
      { status: 500 }
    );
  }
}
