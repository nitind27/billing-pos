import { NextResponse } from "next/server";
import type { MessageChannel } from "@prisma/client";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  dispatchStoreMessage,
  formatInvoiceMessageText,
  formatReminderMessageText,
} from "@/lib/messaging";

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const channel: MessageChannel =
      body?.channel === "SMS" ? "SMS" : "WHATSAPP";
    const purpose = (
      ["INVOICE", "REMINDER", "TEST"].includes(body?.purpose)
        ? body.purpose
        : "TEST"
    ) as "INVOICE" | "REMINDER" | "TEST";

    const store = await prisma.store.findUnique({ where: { id: storeId } });
    if (!store) {
      return NextResponse.json({ error: "Store not found." }, { status: 404 });
    }

    let recipientPhone = String(body?.phone ?? "").trim();
    let recipientName = String(body?.name ?? "").trim() || null;
    let referenceNo: string | null = null;
    let messageBody = String(body?.message ?? "").trim();

    if (purpose === "INVOICE" && typeof body?.invoiceId === "string") {
      const invoice = await prisma.invoice.findFirst({
        where: { id: body.invoiceId, storeId },
        include: { items: true },
      });
      if (!invoice) {
        return NextResponse.json(
          { error: "Invoice not found." },
          { status: 404 }
        );
      }
      recipientPhone = recipientPhone || invoice.customerPhone || "";
      recipientName = recipientName || invoice.customerName;
      referenceNo = invoice.invoiceNo;
      if (!messageBody) {
        messageBody = formatInvoiceMessageText({
          storeName: store.name,
          storePhone: store.phone,
          upiId: store.upiId,
          invoiceNo: invoice.invoiceNo,
          customerName: invoice.customerName,
          grandTotal: Number(invoice.grandTotal),
          paidAmount: Number(invoice.paidAmount),
          dueAmount: Number(invoice.dueAmount),
          itemCount: invoice.items.length,
        });
      }
    } else if (purpose === "REMINDER" && typeof body?.customerId === "string") {
      const customer = await prisma.customer.findFirst({
        where: { id: body.customerId, storeId },
      });
      if (!customer) {
        return NextResponse.json(
          { error: "Customer not found." },
          { status: 404 }
        );
      }
      recipientPhone = recipientPhone || customer.phone;
      recipientName = recipientName || customer.name;
      referenceNo = "DUE-REMINDER";
      if (!messageBody) {
        messageBody = formatReminderMessageText({
          storeName: store.name,
          storePhone: store.phone,
          upiId: store.upiId,
          customerName: customer.name,
          balanceDue: Number(customer.balanceDue),
        });
      }
    } else if (!messageBody) {
      messageBody = `Test message from ${store.name} (${store.phone}). Your ${channel} gateway is connected properly!`;
      referenceNo = "TEST";
    }

    const result = await dispatchStoreMessage({
      storeId,
      channel,
      recipientPhone,
      recipientName,
      purpose,
      referenceNo,
      body: messageBody,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 422 });
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Failed to dispatch message.";
    return NextResponse.json({ error: msg, ok: false }, { status: 400 });
  }
}
