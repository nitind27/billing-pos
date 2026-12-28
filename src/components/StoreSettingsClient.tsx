"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Crown,
  History,
  MessageSquare,
  Save,
  Send,
  Settings,
  Smartphone,
} from "lucide-react";
import type { MessageLogDTO, StoreDTO } from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";

interface MessagingFormState {
  whatsappEnabled: boolean;
  whatsappProvider: string;
  whatsappPhoneId: string;
  whatsappToken: string;
  hasWhatsappToken: boolean;
  whatsappTokenPreview: string;
  whatsappWebhookUrl: string;
  whatsappTemplate: string;
  smsEnabled: boolean;
  smsProvider: string;
  smsApiKey: string;
  hasSmsApiKey: boolean;
  smsApiKeyPreview: string;
  smsSenderId: string;
  smsTemplateId: string;
  smsWebhookUrl: string;
  autoSendInvoiceWhatsapp: boolean;
  autoSendInvoiceSms: boolean;
}

interface StoreSettingsClientProps {
  initialStore: StoreDTO;
  initialMessaging: MessagingFormState;
  initialLogs: MessageLogDTO[];
}

export function StoreSettingsClient({
  initialStore,
  initialMessaging,
  initialLogs,
}: StoreSettingsClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"STORE" | "MESSAGING" | "LOGS">("STORE");

  const [form, setForm] = useState({
    name: initialStore.name,
    phone: initialStore.phone,
    altPhone: initialStore.altPhone ?? "",
    address: initialStore.address ?? "",
    city: initialStore.city ?? "",
    state: initialStore.state ?? "",
    gstin: initialStore.gstin ?? "",
    defaultHsn: initialStore.defaultHsn ?? "",
    upiId: initialStore.upiId ?? "",
    upiName: initialStore.upiName ?? initialStore.name,
    footerNote: initialStore.footerNote ?? "",
    gstEnabled: initialStore.gstEnabled,
    taxInclusive: initialStore.taxInclusive,
    showUpiQrOnScanner: initialStore.showUpiQrOnScanner,
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Messaging Gateway state
  const [msgForm, setMsgForm] =
    useState<MessagingFormState>(initialMessaging);
  const [savingMsg, setSavingMsg] = useState(false);
  const [msgNotice, setMsgNotice] = useState<string | null>(null);
  const [msgError, setMsgError] = useState<string | null>(null);

  // Test send & Logs
  const [testPhone, setTestPhone] = useState(initialStore.phone);
  const [sendingTest, setSendingTest] = useState<"WHATSAPP" | "SMS" | null>(
    null
  );
  const [logs, setLogs] = useState<MessageLogDTO[]>(initialLogs);

  async function refreshLogs() {
    const res = await fetch("/api/pos/messages");
    if (res.ok) {
      const data = await res.json();
      setLogs(data.logs);
    }
  }

  async function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const res = await fetch("/api/pos/store", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update settings.");
        return;
      }
      setSavedMsg("Store billing & invoice settings saved!");
      router.refresh();
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveMessaging(e: React.FormEvent) {
    e.preventDefault();
    setSavingMsg(true);
    setMsgNotice(null);
    setMsgError(null);
    try {
      const res = await fetch("/api/pos/messaging-config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(msgForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsgError(data.error || "Failed to save messaging configuration.");
        return;
      }
      setMsgForm(data.config);
      setMsgNotice("WhatsApp & SMS gateway settings saved!");
    } catch {
      setMsgError("Network error while saving messaging settings.");
    } finally {
      setSavingMsg(false);
    }
  }

  async function handleTestSend(channel: "WHATSAPP" | "SMS") {
    if (!testPhone.trim()) return;
    setSendingTest(channel);
    setMsgNotice(null);
    setMsgError(null);
    try {
      const res = await fetch("/api/pos/messages/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          purpose: "TEST",
          phone: testPhone.trim(),
        }),
      });
      const data = await res.json();
      await refreshLogs();
      if (!res.ok || !data.ok) {
        setMsgError(data.error || `${channel} test failed.`);
        return;
      }
      if (data.status === "WA_LINK" && data.fallbackUrl) {
        window.open(data.fallbackUrl, "_blank", "noopener,noreferrer");
        setMsgNotice(
          "Opened Click-to-WhatsApp link (configure Meta Cloud API or Webhook above for direct automated background sends)."
        );
      } else {
        setMsgNotice(`${channel} test message sent via ${data.provider}!`);
      }
    } catch {
      setMsgError("Network error while sending test message.");
    } finally {
      setSendingTest(null);
    }
  }

  const plan = initialStore.plan;
  const expiryText = initialStore.planExpiresAt
    ? new Date(initialStore.planExpiresAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "No expiry";

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              Store, Subscription &amp; Messaging Settings
            </h1>
            <p className="text-xs text-slate-500">
              Manage store GST/UPI profile, view subscription plan, and connect your own WhatsApp &amp; SMS gateways
            </p>
          </div>

          <div className="flex rounded-xl border border-slate-200 bg-white p-1 text-xs shadow-xs">
            <button
              type="button"
              onClick={() => setTab("STORE")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                tab === "STORE"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Store &amp; Plan
            </button>
            <button
              type="button"
              onClick={() => setTab("MESSAGING")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                tab === "MESSAGING"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              WhatsApp &amp; SMS
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("LOGS");
                refreshLogs();
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                tab === "LOGS"
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Logs ({logs.length})
            </button>
          </div>
        </div>

        {/* Active Subscription Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-indigo-600 p-2 text-white">
              <Crown className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <span>Plan: {plan?.name || "Standard"}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    initialStore.subscriptionStatus === "ACTIVE"
                      ? "bg-emerald-100 text-emerald-800"
                      : initialStore.subscriptionStatus === "TRIAL"
                      ? "bg-amber-100 text-amber-800"
                      : "bg-rose-100 text-rose-800"
                  }`}
                >
                  {initialStore.subscriptionStatus}
                </span>
              </div>
              <div className="text-[11px] text-slate-600">
                Valid until <strong>{expiryText}</strong> ·{" "}
                {plan
                  ? `${formatINR(plan.price)} / ${plan.durationDays}d · WhatsApp: ${
                      plan.allowWhatsapp ? "Included" : "Locked"
                    } · SMS: ${plan.allowSms ? "Included" : "Locked"}`
                  : "Contact Super Admin to manage plan"}
              </div>
            </div>
          </div>
        </div>

        {tab === "STORE" && (
          <form
            onSubmit={handleSaveStore}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs text-xs"
          >
            {savedMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-800 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {savedMsg}
              </div>
            )}
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Store Display Name
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Store Phone (Primary)
                </label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, phone: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Alternative Phone Number (Printed on Bills)
                </label>
                <input
                  value={form.altPhone}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, altPhone: e.target.value }))
                  }
                  placeholder="Optional second helpline / WhatsApp no."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Default Store HSN / SAC Code (Printed on Bills)
                </label>
                <input
                  value={form.defaultHsn}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      defaultHsn: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="e.g. 6204, 2106, 9963"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-emerald-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">
                  Address (Printed on Bills)
                </label>
                <input
                  value={form.address}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, address: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  City
                </label>
                <input
                  value={form.city}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, city: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  GSTIN
                </label>
                <input
                  value={form.gstin}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      gstin: e.target.value.toUpperCase(),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  UPI ID (Generates Invoice Payment QR)
                </label>
                <input
                  value={form.upiId}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, upiId: e.target.value }))
                  }
                  placeholder="yourshop@okaxis"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  UPI Payee Name
                </label>
                <input
                  value={form.upiName}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, upiName: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block font-semibold text-slate-700">
                  Receipt Footer Note
                </label>
                <textarea
                  rows={2}
                  value={form.footerNote}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, footerNote: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-5 border-t border-slate-100 pt-3">
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.gstEnabled}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, gstEnabled: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                Enable GST Tax Calculation
              </label>
              <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.taxInclusive}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, taxInclusive: e.target.checked }))
                  }
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                Prices are GST Inclusive (Retail MRP Mode)
              </label>
              <label className="flex items-start gap-2 cursor-pointer font-medium text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.showUpiQrOnScanner}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      showUpiQrOnScanner: e.target.checked,
                    }))
                  }
                  className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
                />
                <span>
                  <span className="font-bold text-slate-900">
                    Show Store UPI Payment QR on Mobile Scanner App
                  </span>
                  <span className="block text-[11px] text-slate-500">
                    When enabled, selecting UPI QR on Billing generates a QR directly for your Store UPI ID above with countdown timer and opens it on the paired phone app. When unchecked, UPI stays physical-only on counter.
                  </span>
                  {form.showUpiQrOnScanner && !form.upiId.trim() && (
                    <span className="mt-0.5 block text-[11px] font-semibold text-amber-700">
                      Please enter your Store UPI ID above so QR codes can receive payments directly.
                    </span>
                  )}
                </span>
              </label>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Store Settings"}
              </button>
            </div>
          </form>
        )}

        {tab === "MESSAGING" && (
          <form onSubmit={handleSaveMessaging} className="space-y-4 text-xs">
            {msgNotice && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-800 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                {msgNotice}
              </div>
            )}
            {msgError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-rose-700">
                {msgError}
              </div>
            )}

            {/* Own WhatsApp Gateway Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5 text-emerald-600" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      WhatsApp Business API (Your Own Account)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Connect Meta WhatsApp Cloud API or any custom webhook, or use zero-cost Click-to-WhatsApp links
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={msgForm.whatsappEnabled}
                    onChange={(e) =>
                      setMsgForm((m) => ({
                        ...m,
                        whatsappEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Enable API
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    WhatsApp Provider
                  </label>
                  <select
                    value={msgForm.whatsappProvider}
                    onChange={(e) =>
                      setMsgForm((m) => ({
                        ...m,
                        whatsappProvider: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                  >
                    <option value="META_CLOUD">
                      Meta WhatsApp Cloud API (Official)
                    </option>
                    <option value="CUSTOM_WEBHOOK">
                      Custom Webhook (Interakt / WATI / AiSensy / UltraMsg)
                    </option>
                    <option value="WA_LINK">
                      Click-to-WhatsApp Link (No API Key Needed)
                    </option>
                  </select>
                </div>

                {msgForm.whatsappProvider === "META_CLOUD" && (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Meta Phone Number ID
                    </label>
                    <input
                      value={msgForm.whatsappPhoneId}
                      onChange={(e) =>
                        setMsgForm((m) => ({
                          ...m,
                          whatsappPhoneId: e.target.value,
                        }))
                      }
                      placeholder="e.g. 102938475610293"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                )}

                {msgForm.whatsappProvider === "CUSTOM_WEBHOOK" && (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Webhook POST Endpoint URL
                    </label>
                    <input
                      value={msgForm.whatsappWebhookUrl}
                      onChange={(e) =>
                        setMsgForm((m) => ({
                          ...m,
                          whatsappWebhookUrl: e.target.value,
                        }))
                      }
                      placeholder="https://api.yourprovider.com/send"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                )}

                {msgForm.whatsappProvider !== "WA_LINK" && (
                  <>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">
                        Access Token / API Key{" "}
                        {msgForm.hasWhatsappToken && (
                          <span className="text-emerald-600">
                            (Saved: {msgForm.whatsappTokenPreview})
                          </span>
                        )}
                      </label>
                      <input
                        type="password"
                        value={msgForm.whatsappToken}
                        onChange={(e) =>
                          setMsgForm((m) => ({
                            ...m,
                            whatsappToken: e.target.value,
                          }))
                        }
                        placeholder={
                          msgForm.hasWhatsappToken
                            ? "Leave blank to keep existing token"
                            : "Paste your permanent token"
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700">
                        Approved Template Name (Optional)
                      </label>
                      <input
                        value={msgForm.whatsappTemplate}
                        onChange={(e) =>
                          setMsgForm((m) => ({
                            ...m,
                            whatsappTemplate: e.target.value,
                          }))
                        }
                        placeholder="Leave blank for direct text message"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                      />
                    </div>
                  </>
                )}
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={msgForm.autoSendInvoiceWhatsapp}
                  onChange={(e) =>
                    setMsgForm((m) => ({
                      ...m,
                      autoSendInvoiceWhatsapp: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-emerald-600"
                />
                Automatically send WhatsApp bill when customer mobile number is entered at checkout
              </label>
            </div>

            {/* Own SMS Gateway Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-5 w-5 text-indigo-600" />
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      SMS Gateway (Your Own Account)
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Supports Fast2SMS, MSG91 (DLT), Twilio, or any custom HTTP SMS API
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={msgForm.smsEnabled}
                    onChange={(e) =>
                      setMsgForm((m) => ({
                        ...m,
                        smsEnabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-indigo-600"
                  />
                  Enable SMS
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    SMS Provider
                  </label>
                  <select
                    value={msgForm.smsProvider}
                    onChange={(e) =>
                      setMsgForm((m) => ({
                        ...m,
                        smsProvider: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                  >
                    <option value="FAST2SMS">Fast2SMS (India)</option>
                    <option value="MSG91">MSG91 (DLT Flow)</option>
                    <option value="TWILIO">Twilio SMS</option>
                    <option value="CUSTOM_WEBHOOK">Custom HTTP SMS API</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    API Key / Auth Token{" "}
                    {msgForm.hasSmsApiKey && (
                      <span className="text-emerald-600">
                        (Saved: {msgForm.smsApiKeyPreview})
                      </span>
                    )}
                  </label>
                  <input
                    type="password"
                    value={msgForm.smsApiKey}
                    onChange={(e) =>
                      setMsgForm((m) => ({ ...m, smsApiKey: e.target.value }))
                    }
                    placeholder={
                      msgForm.hasSmsApiKey
                        ? "Leave blank to keep existing key"
                        : msgForm.smsProvider === "TWILIO"
                        ? "ACCOUNT_SID:AUTH_TOKEN"
                        : "Paste your SMS API key"
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Sender ID / From Number
                  </label>
                  <input
                    value={msgForm.smsSenderId}
                    onChange={(e) =>
                      setMsgForm((m) => ({ ...m, smsSenderId: e.target.value }))
                    }
                    placeholder="e.g. VSTRBL or +15551234567"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>

                {msgForm.smsProvider === "CUSTOM_WEBHOOK" ? (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      SMS Webhook URL
                    </label>
                    <input
                      value={msgForm.smsWebhookUrl}
                      onChange={(e) =>
                        setMsgForm((m) => ({
                          ...m,
                          smsWebhookUrl: e.target.value,
                        }))
                      }
                      placeholder="https://api.yoursms.com/send"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      DLT Template ID (If Required)
                    </label>
                    <input
                      value={msgForm.smsTemplateId}
                      onChange={(e) =>
                        setMsgForm((m) => ({
                          ...m,
                          smsTemplateId: e.target.value,
                        }))
                      }
                      placeholder="Optional template ID"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 pt-1 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={msgForm.autoSendInvoiceSms}
                  onChange={(e) =>
                    setMsgForm((m) => ({
                      ...m,
                      autoSendInvoiceSms: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-indigo-600"
                />
                Automatically send SMS receipt when customer mobile number is entered at checkout
              </label>
            </div>

            {/* Save + Live Test Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="tel"
                  value={testPhone}
                  onChange={(e) => setTestPhone(e.target.value)}
                  placeholder="Test Mobile Number"
                  className="w-40 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold outline-none"
                />
                <button
                  type="button"
                  disabled={sendingTest !== null}
                  onClick={() => handleTestSend("WHATSAPP")}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingTest === "WHATSAPP" ? "Sending..." : "Test WhatsApp"}
                </button>
                <button
                  type="button"
                  disabled={sendingTest !== null}
                  onClick={() => handleTestSend("SMS")}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingTest === "SMS" ? "Sending..." : "Test SMS"}
                </button>
              </div>

              <button
                type="submit"
                disabled={savingMsg}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 cursor-pointer"
              >
                <Save className="h-4 w-4" />
                {savingMsg ? "Saving..." : "Save Gateway Credentials"}
              </button>
            </div>
          </form>
        )}

        {tab === "LOGS" && (
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Channel / Provider</th>
                  <th className="px-4 py-3">Recipient</th>
                  <th className="px-4 py-3">Purpose</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-slate-900">
                        {l.channel}
                      </span>
                      <div className="text-[10px] text-slate-500">
                        {l.provider}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {l.recipientPhone}
                      </div>
                      {l.recipientName && (
                        <div className="text-[10px] text-slate-500">
                          {l.recipientName}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {l.purpose}
                      {l.referenceNo ? ` (${l.referenceNo})` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          l.status === "SENT"
                            ? "bg-emerald-50 text-emerald-700"
                            : l.status === "WA_LINK"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-[240px] truncate text-[11px] text-slate-500">
                      {l.errorMessage || l.body}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {logs.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-500">
                No WhatsApp or SMS messages sent yet.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
