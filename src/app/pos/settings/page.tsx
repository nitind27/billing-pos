import { requirePosContext } from "@/lib/pos-context";
import { prisma } from "@/lib/prisma";
import { StoreSettingsClient } from "@/components/StoreSettingsClient";

function maskSecret(val: string | null): string {
  if (!val) return "";
  if (val.length <= 6) return "••••••";
  return `${val.slice(0, 3)}••••••${val.slice(-3)}`;
}

export default async function PosSettingsPage() {
  const { store } = await requirePosContext();

  const [msgConfig, logs] = await Promise.all([
    prisma.storeMessagingConfig.upsert({
      where: { storeId: store.id },
      update: {},
      create: { storeId: store.id },
    }),
    prisma.messageLog.findMany({
      where: { storeId: store.id },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
  ]);

  return (
    <StoreSettingsClient
      initialStore={store}
      initialMessaging={{
        whatsappEnabled: msgConfig.whatsappEnabled,
        whatsappProvider: msgConfig.whatsappProvider,
        whatsappPhoneId: msgConfig.whatsappPhoneId ?? "",
        whatsappToken: "",
        hasWhatsappToken: Boolean(msgConfig.whatsappToken),
        whatsappTokenPreview: maskSecret(msgConfig.whatsappToken),
        whatsappWebhookUrl: msgConfig.whatsappWebhookUrl ?? "",
        whatsappTemplate: msgConfig.whatsappTemplate ?? "",
        smsEnabled: msgConfig.smsEnabled,
        smsProvider: msgConfig.smsProvider,
        smsApiKey: "",
        hasSmsApiKey: Boolean(msgConfig.smsApiKey),
        smsApiKeyPreview: maskSecret(msgConfig.smsApiKey),
        smsSenderId: msgConfig.smsSenderId ?? "",
        smsTemplateId: msgConfig.smsTemplateId ?? "",
        smsWebhookUrl: msgConfig.smsWebhookUrl ?? "",
        autoSendInvoiceWhatsapp: msgConfig.autoSendInvoiceWhatsapp,
        autoSendInvoiceSms: msgConfig.autoSendInvoiceSms,
      }}
      initialLogs={logs.map((l) => ({
        id: l.id,
        channel: l.channel,
        provider: l.provider,
        recipientPhone: l.recipientPhone,
        recipientName: l.recipientName,
        purpose: l.purpose,
        referenceNo: l.referenceNo,
        body: l.body,
        status: l.status,
        errorMessage: l.errorMessage,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  );
}
