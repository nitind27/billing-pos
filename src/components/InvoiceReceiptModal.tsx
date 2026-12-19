"use client";

import { useEffect, useRef, useState } from "react";
import {
  FileText,
  MessageSquare,
  Printer,
  Receipt,
  Smartphone,
  X,
} from "lucide-react";
import type { InvoiceDTO, StoreDTO } from "@/types/pos";
import { buildUpiLink, formatDateTime, formatINR } from "@/lib/format";
import { QrCodeImage } from "@/components/QrCodeImage";

interface InvoiceReceiptModalProps {
  invoice: InvoiceDTO | null;
  store: StoreDTO | null;
  autoPrint?: boolean;
  onAutoPrintComplete?: () => void;
  onClose: () => void;
}

export function InvoiceReceiptModal({
  invoice,
  store,
  autoPrint = false,
  onAutoPrintComplete,
  onClose,
}: InvoiceReceiptModalProps) {
  const [format, setFormat] = useState<"THERMAL" | "A4">("THERMAL");
  const [sendPhone, setSendPhone] = useState("");
  const [sendingChannel, setSendingChannel] = useState<
    "WHATSAPP" | "SMS" | null
  >(null);
  const [sendFeedback, setSendFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const printedInvoiceIdRef = useRef<string | null>(null);
  const onAutoPrintCompleteRef = useRef(onAutoPrintComplete);

  useEffect(() => {
    onAutoPrintCompleteRef.current = onAutoPrintComplete;
  }, [onAutoPrintComplete]);

  useEffect(() => {
    if (!invoice || !autoPrint) return;
    const invoiceId = invoice.id;
    const timer = window.setTimeout(() => {
      if (printedInvoiceIdRef.current === invoiceId) return;
      printedInvoiceIdRef.current = invoiceId;
      window.print();
      onAutoPrintCompleteRef.current?.();
    }, 350);
    return () => window.clearTimeout(timer);
  }, [invoice, autoPrint]);

  if (!invoice) return null;

  const targetPhone = sendPhone.trim() || invoice.customerPhone || "";

  async function handleSendReceipt(channel: "WHATSAPP" | "SMS") {
    if (!invoice) return;
    if (!targetPhone) {
      setSendFeedback({
        ok: false,
        text: "Enter customer mobile number below to send receipt.",
      });
      return;
    }
    setSendingChannel(channel);
    setSendFeedback(null);
    try {
      const res = await fetch("/api/pos/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          purpose: "INVOICE",
          invoiceId: invoice.id,
          phone: targetPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setSendFeedback({
          ok: false,
          text: data.error || `Failed to send ${channel}.`,
        });
        return;
      }
      if (data.status === "WA_LINK" && data.fallbackUrl) {
        window.open(data.fallbackUrl, "_blank", "noopener,noreferrer");
        setSendFeedback({
          ok: true,
          text: "Opened WhatsApp with formatted bill receipt.",
        });
      } else {
        setSendFeedback({
          ok: true,
          text: `${channel} receipt sent via ${data.provider}!`,
        });
      }
    } catch {
      setSendFeedback({
        ok: false,
        text: "Network error while sending receipt.",
      });
    } finally {
      setSendingChannel(null);
    }
  }

  const activeStore = invoice.store ?? store;
  const storeName = activeStore?.name ?? "VastraBill Store";
  const upiUri = activeStore?.upiId
    ? buildUpiLink({
        upiId: activeStore.upiId,
        upiName: activeStore.upiName || storeName,
        amount: invoice.grandTotal,
        invoiceNo: invoice.invoiceNo,
      })
    : "";

  const verifyQrData = JSON.stringify({
    inv: invoice.invoiceNo,
    store: storeName,
    total: invoice.grandTotal,
    date: invoice.createdAt,
  });

  const cgst = Number((invoice.taxAmount / 2).toFixed(2));
  const sgst = Number((invoice.taxAmount - cgst).toFixed(2));
  const totalQty = invoice.items.reduce((sum, i) => sum + i.qty, 0);
  const mrpSavings = Math.max(
    0,
    invoice.items.reduce(
      (sum, i) => sum + Math.max(0, i.mrp - i.unitPrice) * i.qty,
      0
    ) + invoice.discountAmount
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Action Bar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold">
                Invoice #{invoice.invoiceNo}
              </h3>
              <p className="text-[11px] text-slate-300">
                Petpooja / Vyapar style dual-format receipt
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setFormat("THERMAL")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition ${
                  format === "THERMAL"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <Receipt className="h-3.5 w-3.5" />
                80mm Thermal
              </button>
              <button
                type="button"
                onClick={() => setFormat("A4")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium transition ${
                  format === "A4"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-300 hover:text-white"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                A4 Tax Invoice
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print Bill
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* WhatsApp & SMS Receipt Share Strip */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs">
          <div className="flex items-center gap-2">
            <input
              type="tel"
              value={sendPhone}
              onChange={(e) => setSendPhone(e.target.value)}
              placeholder={
                invoice.customerPhone || "Customer mobile for WhatsApp / SMS"
              }
              className="w-48 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-emerald-600"
            />
            <button
              type="button"
              disabled={sendingChannel !== null}
              onClick={() => handleSendReceipt("WHATSAPP")}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-60"
            >
              <MessageSquare className="h-3.5 w-3.5" />
              {sendingChannel === "WHATSAPP" ? "Sending..." : "WhatsApp"}
            </button>
            <button
              type="button"
              disabled={sendingChannel !== null}
              onClick={() => handleSendReceipt("SMS")}
              className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer disabled:opacity-60"
            >
              <Smartphone className="h-3.5 w-3.5" />
              {sendingChannel === "SMS" ? "Sending..." : "SMS"}
            </button>
          </div>
          {sendFeedback && (
            <span
              className={`font-semibold ${
                sendFeedback.ok ? "text-emerald-700" : "text-rose-600"
              }`}
            >
              {sendFeedback.text}
            </span>
          )}
        </div>

        {/* Scrollable Preview Area */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6">
          <div id="printable-area">
            {format === "THERMAL" ? (
              /* 80mm Thermal Receipt (Petpooja Style) */
              <div className="mx-auto w-full max-w-[330px] rounded-md border border-slate-200 bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm print:max-w-[80mm] print:border-0 print:shadow-none">
                <div className="text-center border-b border-dashed border-slate-400 pb-2.5">
                  {activeStore?.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeStore.logoUrl}
                      alt={storeName}
                      className="mx-auto mb-1.5 h-12 w-12 rounded object-contain"
                    />
                  )}
                  {invoice.docType === "ESTIMATE" && (
                    <div className="mb-1 inline-block rounded border border-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase">
                      ESTIMATE / QUOTATION
                    </div>
                  )}
                  <div className="text-base font-bold uppercase tracking-wide">
                    {storeName}
                  </div>
                  {activeStore?.tagline && (
                    <div className="text-[9.5px] italic text-slate-600">
                      {activeStore.tagline}
                    </div>
                  )}
                  {activeStore?.address && (
                    <div className="text-[10px] text-slate-600">
                      {activeStore.address}
                      {activeStore.city ? `, ${activeStore.city}` : ""}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-700">
                    Ph: {activeStore?.phone || "-"}
                  </div>
                  {activeStore?.gstin && (
                    <div className="text-[10px] font-semibold">
                      GSTIN: {activeStore.gstin}
                    </div>
                  )}
                </div>

                <div className="border-b border-dashed border-slate-400 py-2 text-[10px]">
                  <div className="flex justify-between">
                    <span>
                      Bill No: <strong>{invoice.invoiceNo}</strong>
                    </span>
                    <span className="uppercase font-semibold">
                      {invoice.paymentMode}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Date: {formatDateTime(invoice.createdAt)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Customer: {invoice.customerName}</span>
                    {invoice.customerPhone && (
                      <span>{invoice.customerPhone}</span>
                    )}
                  </div>
                  {invoice.notes && (
                    <div className="mt-0.5 text-[9.5px] italic text-slate-600">
                      Note: {invoice.notes}
                    </div>
                  )}
                </div>

                <table className="w-full border-b border-dashed border-slate-400 py-1.5 text-[10px]">
                  <thead>
                    <tr className="border-b border-dashed border-slate-300 text-left">
                      <th className="py-1">Item</th>
                      <th className="py-1 text-center">Qty</th>
                      <th className="py-1 text-right">Rate</th>
                      <th className="py-1 text-right">Amt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item) => (
                      <tr key={item.id} className="align-top">
                        <td className="py-1 pr-1">
                          <div className="font-semibold leading-tight">
                            {item.productName}
                          </div>
                          {(item.size || item.color || item.packSize) && (
                            <div className="text-[9px] text-slate-500">
                              {[item.packSize, item.size, item.color]
                                .filter(Boolean)
                                .join(" / ")}
                            </div>
                          )}
                        </td>
                        <td className="py-1 text-center tabular-nums">
                          {item.qty}
                          {item.unit && item.unit !== "pcs" ? ` ${item.unit}` : ""}
                        </td>
                        <td className="py-1 text-right tabular-nums">
                          {item.unitPrice.toFixed(0)}
                        </td>
                        <td className="py-1 text-right font-semibold tabular-nums">
                          {item.lineTotal.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2 text-[10.5px]">
                  <div className="flex justify-between">
                    <span>Items: {invoice.items.length} (Qty: {totalQty})</span>
                    <span className="tabular-nums">
                      {formatINR(invoice.subtotal)}
                    </span>
                  </div>
                  {invoice.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Discount</span>
                      <span className="tabular-nums">
                        -{formatINR(invoice.discountAmount)}
                      </span>
                    </div>
                  )}
                  {invoice.taxAmount > 0 && (
                    <>
                      <div className="flex justify-between text-slate-600">
                        <span>CGST (Incl/Tax)</span>
                        <span className="tabular-nums">{formatINR(cgst)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>SGST (Incl/Tax)</span>
                        <span className="tabular-nums">{formatINR(sgst)}</span>
                      </div>
                    </>
                  )}
                  {invoice.roundOff !== 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span>Round Off</span>
                      <span className="tabular-nums">
                        {invoice.roundOff > 0 ? "+" : ""}
                        {invoice.roundOff.toFixed(2)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-300 pt-1 text-sm font-bold">
                    <span>NET PAYABLE</span>
                    <span className="tabular-nums">
                      {formatINR(invoice.grandTotal)}
                    </span>
                  </div>
                  {(invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") && (
                    <>
                      <div className="flex justify-between text-emerald-700 font-semibold">
                        <span>Paid Now</span>
                        <span className="tabular-nums">
                          {formatINR(invoice.paidAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between text-rose-700 font-bold">
                        <span>Balance Due ({invoice.paymentStatus})</span>
                        <span className="tabular-nums">
                          {formatINR(invoice.dueAmount)}
                        </span>
                      </div>
                    </>
                  )}
                  {mrpSavings > 0 && (
                    <div className="mt-1 rounded bg-emerald-50 px-1.5 py-1 text-center text-[10px] font-bold text-emerald-800">
                      YOU SAVED {formatINR(mrpSavings)} ON THIS BILL!
                    </div>
                  )}
                </div>

                {/* UPI or Verify QR */}
                <div className="flex flex-col items-center py-2.5 text-center">
                  {upiUri ? (
                    <>
                      <div className="text-[10px] font-bold uppercase mb-1">
                        Scan &amp; Pay via UPI
                      </div>
                      <QrCodeImage value={upiUri} size={96} alt="UPI Payment QR" />
                      <div className="mt-1 text-[9px] text-slate-600">
                        UPI ID: {activeStore?.upiId}
                      </div>
                    </>
                  ) : (
                    <>
                      <QrCodeImage value={verifyQrData} size={82} alt="Bill QR" />
                      <div className="mt-1 text-[9px] text-slate-500">
                        Digital Bill Verification QR
                      </div>
                    </>
                  )}
                  <p className="mt-2 text-[9.5px] leading-snug text-slate-600">
                    {activeStore?.footerNote ||
                      "Thank you for shopping with us!"}
                  </p>
                </div>
              </div>
            ) : (
              /* A4 Tax Invoice (Vyapar / EasyBill Style) */
              <div className="mx-auto w-full max-w-[740px] rounded-lg border border-slate-300 bg-white p-6 text-xs text-slate-900 shadow-sm print:border-slate-400 print:shadow-none">
                <div className="flex items-start justify-between border-b-2 border-slate-800 pb-4">
                  <div className="flex items-start gap-3">
                    {activeStore?.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeStore.logoUrl}
                        alt={storeName}
                        className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                      />
                    )}
                    <div>
                      <div className="inline-block rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                        {invoice.docType === "ESTIMATE"
                          ? "Quotation / Estimate"
                          : "Tax Invoice"}
                      </div>
                      <h2 className="mt-1.5 text-xl font-bold text-slate-900">
                        {storeName}
                      </h2>
                      {activeStore?.tagline && (
                        <p className="text-[11px] font-medium text-slate-500">
                          {activeStore.tagline}
                        </p>
                      )}
                      {activeStore?.address && (
                        <p className="text-slate-600">
                          {activeStore.address}
                          {activeStore.city ? `, ${activeStore.city}` : ""}
                          {activeStore.state ? `, ${activeStore.state}` : ""}
                        </p>
                      )}
                      <p className="mt-0.5 text-slate-700">
                        Phone: {activeStore?.phone || "-"}{" "}
                        {activeStore?.gstin && (
                          <span className="ml-3 font-semibold">
                            GSTIN: {activeStore.gstin}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900">
                      #{invoice.invoiceNo}
                    </div>
                    <div className="text-slate-600">
                      {formatDateTime(invoice.createdAt)}
                    </div>
                    <div className="mt-1 inline-block rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {invoice.status} · {invoice.paymentMode}
                    </div>
                  </div>
                </div>

                <div className="my-4 grid grid-cols-2 gap-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Bill To
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-slate-900">
                      {invoice.customerName}
                    </div>
                    {invoice.customerPhone && (
                      <div className="text-slate-600">
                        Phone: {invoice.customerPhone}
                      </div>
                    )}
                    {invoice.customerGstin && (
                      <div className="font-semibold text-slate-700">
                        GSTIN: {invoice.customerGstin}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Payment Summary
                    </div>
                    <div className="mt-0.5 text-slate-700">
                      Mode: <strong>{invoice.paymentMode}</strong>
                    </div>
                    {invoice.cashier?.name && (
                      <div className="text-slate-600">
                        Billed By: {invoice.cashier.name}
                      </div>
                    )}
                  </div>
                </div>

                <table className="w-full border-collapse border border-slate-300 text-xs">
                  <thead>
                    <tr className="bg-slate-900 text-white">
                      <th className="border border-slate-700 px-2.5 py-2 text-left">
                        #
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-left">
                        Garment / Product
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-center">
                        HSN
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-center">
                        Qty
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-right">
                        MRP
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-right">
                        Rate
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-right">
                        GST
                      </th>
                      <th className="border border-slate-700 px-2.5 py-2 text-right">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, idx) => (
                      <tr key={item.id} className="border-b border-slate-200">
                        <td className="border border-slate-200 px-2.5 py-2">
                          {idx + 1}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2">
                          <div className="font-semibold text-slate-900">
                            {item.productName}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {[
                              item.packSize ? `Pack: ${item.packSize}` : null,
                              item.size ? `Size: ${item.size}` : null,
                              item.color ? `Color: ${item.color}` : null,
                              item.barcode ? `BC: ${item.barcode}` : null,
                            ]
                              .filter(Boolean)
                              .join(" | ")}
                          </div>
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center">
                          {item.hsnCode || "-"}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-center font-medium tabular-nums">
                          {item.qty} {item.unit && item.unit !== "pcs" ? item.unit : ""}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-right text-slate-500 tabular-nums">
                          {formatINR(item.mrp)}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-right tabular-nums">
                          {formatINR(item.unitPrice)}
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-right tabular-nums">
                          {item.gstRate}%
                        </td>
                        <td className="border border-slate-200 px-2.5 py-2 text-right font-semibold tabular-nums">
                          {formatINR(item.lineTotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="mt-4 flex flex-col justify-between gap-4 sm:flex-row">
                  <div className="flex items-center gap-3 rounded-lg border border-slate-200 p-3">
                    <QrCodeImage
                      value={upiUri || verifyQrData}
                      size={88}
                      alt="Invoice QR"
                    />
                    <div className="text-[11px] text-slate-600">
                      <div className="font-bold text-slate-900">
                        {upiUri ? "Scan to Pay via UPI" : "Verified Digital Invoice"}
                      </div>
                      {activeStore?.upiId && <div>UPI ID: {activeStore.upiId}</div>}
                      {invoice.notes && (
                        <div className="mt-1 font-medium text-slate-700">
                          Note: {invoice.notes}
                        </div>
                      )}
                      <div className="mt-1 max-w-[230px]">
                        {activeStore?.footerNote}
                      </div>
                      {activeStore?.signatureText && (
                        <div className="mt-3 pt-2 border-t border-slate-300 text-[10px] font-bold text-slate-800">
                          Authorized Signatory: {activeStore.signatureText}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="w-full max-w-[260px] space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Subtotal</span>
                      <span className="font-medium tabular-nums">
                        {formatINR(invoice.subtotal)}
                      </span>
                    </div>
                    {invoice.discountAmount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>Discount</span>
                        <span className="tabular-nums">
                          -{formatINR(invoice.discountAmount)}
                        </span>
                      </div>
                    )}
                    {invoice.taxAmount > 0 && (
                      <>
                        <div className="flex justify-between text-slate-600">
                          <span>CGST</span>
                          <span className="tabular-nums">{formatINR(cgst)}</span>
                        </div>
                        <div className="flex justify-between text-slate-600">
                          <span>SGST</span>
                          <span className="tabular-nums">{formatINR(sgst)}</span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
                      <span>Grand Total</span>
                      <span className="tabular-nums">
                        {formatINR(invoice.grandTotal)}
                      </span>
                    </div>
                    {(invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") && (
                      <>
                        <div className="flex justify-between text-emerald-700 font-semibold">
                          <span>Amount Paid</span>
                          <span className="tabular-nums">
                            {formatINR(invoice.paidAmount)}
                          </span>
                        </div>
                        <div className="flex justify-between text-rose-700 font-bold">
                          <span>Balance Due ({invoice.paymentStatus})</span>
                          <span className="tabular-nums">
                            {formatINR(invoice.dueAmount)}
                          </span>
                        </div>
                      </>
                    )}
                    {mrpSavings > 0 && (
                      <div className="rounded bg-emerald-100/70 px-2 py-1 text-center text-[10.5px] font-bold text-emerald-800">
                        Total MRP Savings: {formatINR(mrpSavings)}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
