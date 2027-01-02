"use client";

import { useState } from "react";
import {
  Barcode,
  Check,
  CheckCircle2,
  Cpu,
  MessageSquare,
  Monitor,
  PackageCheck,
  Phone,
  Printer,
  Send,
  Sparkles,
  Tag,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";

interface HardwareItem {
  id: string;
  label: string;
  badge: string;
  subtitle: string;
  specs: string;
  icon: typeof Monitor;
}

const HARDWARE_CATALOG: HardwareItem[] = [
  {
    id: "BillBadshah POS Software",
    label: "BillBadshah POS Software",
    badge: "Software + App",
    subtitle: "Web + Android App + Customer User Panel + Offline SQLite",
    specs: "GST, KOT, UPI QR, Khata & Expiry Alerts",
    icon: Cpu,
  },
  {
    id: "Touch POS Billing Machine",
    label: "Touch POS Billing Machine",
    badge: "Counter Terminal",
    subtitle: "Fast Touch Billing Terminal (Windows / Android Dual Screen)",
    specs: "Pre-loaded BillBadshah POS + Cash Drawer Port",
    icon: Monitor,
  },
  {
    id: "80mm / 58mm Thermal Printer",
    label: "80mm / 58mm Thermal Printer",
    badge: "Receipt Printer",
    subtitle: "High-speed Auto-Cutter USB + Bluetooth / LAN Billing Printer",
    specs: "Zero ink · Instant GST & KOT slips",
    icon: Printer,
  },
  {
    id: "2D / 1D Barcode Scanner",
    label: "2D / 1D Barcode Scanner",
    badge: "Wired / Wireless",
    subtitle: "Omnidirectional / Handheld Gun for Product Barcodes & UPI",
    specs: "Plug & play + Phone Camera Wireless Pairing",
    icon: Barcode,
  },
  {
    id: "Barcode Sticker & Hang-Tag Printer",
    label: "Barcode Tag / Label Printer",
    badge: "Tag Printer",
    subtitle: "Thermal Sticker Printer for Garment Tags & Shelf Labels",
    specs: "Prints SKU, MRP, Size & Store Name",
    icon: Tag,
  },
  {
    id: "Complete Dukaan Hardware + Software Combo",
    label: "All-in-One POS Combo Kit",
    badge: "Best Value",
    subtitle: "Touch POS Machine + 80mm Printer + Scanner + Full Software",
    specs: "Plug & bill ready · Pan-India delivery + setup",
    icon: PackageCheck,
  },
];

const BUSINESS_TYPES = [
  "Grocery / Kirana & Supermarket",
  "Clothing, Saree & Garment Showroom",
  "Restaurant, Cafe & Cloud Kitchen",
  "Medical Store & Pharmacy",
  "Sweet Shop & Bakery",
  "Electronics & Mobile Showroom",
  "Hardware, Paint & Sanitary",
  "Stationery, Books & Office Supplies",
  "Salon, Spa & Beauty Studio",
  "Clinic, OPD & Pathology Lab",
  "Auto Garage & Repair Workshop",
  "Jewellery & Hallmark Showroom",
  "Service / Coaching / Multi-Store",
];

export function PosInquiryWidget({ sourcePage = "/" }: { sourcePage?: string }) {
  const [selected, setSelected] = useState<string[]>([
    "All-in-One POS Combo Kit",
    "BillBadshah POS Software",
  ]);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [email, setEmail] = useState("");
  const [businessType, setBusinessType] = useState(BUSINESS_TYPES[0]);
  const [quantityNote, setQuantityNote] = useState("1 Counter Setup");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    inquiryNo: string;
    name: string;
    phone: string;
    itemsInterested: string[];
    city: string | null;
  } | null>(null);

  function toggleItem(label: string) {
    setSelected((prev) =>
      prev.includes(label)
        ? prev.length > 1
          ? prev.filter((x) => x !== label)
          : prev
        : [...prev, label]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          businessName,
          phone,
          email,
          city,
          state: stateName,
          businessType,
          itemsInterested: selected,
          quantityNote,
          message,
          sourcePage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to send inquiry.");
        return;
      }
      setSubmitted(data.inquiry);
    } catch {
      setError("Network error submitting inquiry. Please call our helpline.");
    } finally {
      setSubmitting(false);
    }
  }

  const whatsappText = submitted
    ? encodeURIComponent(
        `Hi BillBadshah Team, my Inquiry Ref is ${submitted.inquiryNo}.\nName: ${submitted.name}\nPhone: ${submitted.phone}\nCity: ${submitted.city || "India"}\nInterested In: ${submitted.itemsInterested.join(", ")}\nPlease share hardware + POS software quotation.`
      )
    : "";

  return (
    <section
      id="inquiry"
      className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 px-6 py-7 text-white sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Complete POS Hardware + Billing Software Quote
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              POS Machine, Barcode Scanner, Thermal Printer &amp; Software Inquiry
            </h2>
            <p className="max-w-2xl text-xs text-slate-300 sm:text-sm">
              Choose the billing hardware &amp; software bundle you need for your shop, restaurant,
              medical, or service counter—get best Pan-India delivery price &amp; live setup demo.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-slate-950 hover:bg-emerald-400"
            >
              <Phone className="h-4 w-4" />
              {BRAND_CONFIG.supportPhone}
            </a>
          </div>
        </div>
      </div>

      <div className="grid gap-6 p-4 sm:gap-8 sm:p-8 lg:grid-cols-12">
        {/* Left: Interactive Hardware & Software Bundle Selector */}
        <div className="space-y-4 lg:col-span-6">
          <div className="flex items-center justify-between">
            <div className="text-sm font-extrabold text-slate-900">
              1. Select Products &amp; Hardware Needed
            </div>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              {selected.length} Selected
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {HARDWARE_CATALOG.map((item) => {
              const Icon = item.icon;
              const isSelected = selected.includes(item.label);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.label)}
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition cursor-pointer ${
                    isSelected
                      ? "border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                      : "border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-white"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div
                        className={`rounded-xl p-2 ${
                          isSelected
                            ? "bg-emerald-600 text-white"
                            : "bg-white text-slate-700 border border-slate-200"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          isSelected
                            ? "bg-emerald-600 text-white"
                            : "bg-slate-200/80 text-slate-600"
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" />}
                        {item.badge}
                      </span>
                    </div>
                    <div className="mt-3 text-sm font-extrabold text-slate-900">
                      {item.label}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                      {item.subtitle}
                    </p>
                  </div>
                  <div className="mt-2.5 border-t border-slate-200/70 pt-2 text-[10px] font-bold text-emerald-700">
                    {item.specs}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-950 p-4 text-xs text-slate-300">
            <div className="font-extrabold text-white">
              Included With Every Hardware + POS Order:
            </div>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>Pre-configured GST &amp; Printer Setup</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>Phone Scanner &amp; UPI QR Linking</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>All-India Courier Dispatch</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>Live Onboarding &amp; Helpline Support</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Callback & Quotation Form */}
        <div className="lg:col-span-6">
          {submitted ? (
            <div className="flex h-full flex-col justify-between rounded-2xl border border-emerald-200 bg-emerald-50/60 p-6">
              <div className="space-y-3">
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                  Inquiry Submitted · Ref #{submitted.inquiryNo}
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900">
                  Thank you, {submitted.name}!
                </h3>
                <p className="text-sm text-slate-700">
                  Our POS hardware &amp; software specialist will contact you shortly on{" "}
                  <strong>{submitted.phone}</strong> with the best combo quote and live demo.
                </p>

                <div className="rounded-xl border border-emerald-200 bg-white p-4 text-xs">
                  <div className="font-bold text-slate-800">Selected Package Items:</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {submitted.itemsInterested.map((it) => (
                      <span
                        key={it}
                        className="rounded-lg bg-emerald-100 px-2.5 py-1 font-bold text-emerald-800"
                      >
                        {it}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-2.5">
                <div className="flex flex-wrap gap-2.5">
                  <a
                    href={`https://wa.me/918735995467?text=${whatsappText}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-xs font-extrabold text-white hover:bg-emerald-700"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Send Instantly on WhatsApp
                  </a>
                  <a
                    href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                  >
                    <Phone className="h-4 w-4 text-emerald-600" />
                    Call Now
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(null);
                    setMessage("");
                  }}
                  className="w-full text-center text-xs font-bold text-slate-600 hover:underline cursor-pointer"
                >
                  Submit Another Inquiry
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6"
            >
              <div>
                <div className="text-sm font-extrabold text-slate-900">
                  2. Enter Your Contact &amp; Shop Details
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {selected.map((item) => (
                    <span
                      key={item}
                      className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Your Full Name *
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Rajesh Patel"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mobile / WhatsApp Number *
                  </label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit number"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Shop / Business Name
                  </label>
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="e.g. Patel Supermart"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Business Category
                  </label>
                  <select
                    value={businessType}
                    onChange={(e) => setBusinessType(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                  >
                    {BUSINESS_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    City
                  </label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Surat, Jaipur, Patna"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    State &amp; Counter Quantity
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State"
                      className="w-1/2 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm outline-none focus:border-emerald-600"
                    />
                    <select
                      value={quantityNote}
                      onChange={(e) => setQuantityNote(e.target.value)}
                      className="w-1/2 rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-xs font-semibold outline-none focus:border-emerald-600"
                    >
                      <option value="1 Counter Setup">1 Counter</option>
                      <option value="2-5 Counters">2-5 Counters</option>
                      <option value="6+ Branches / Wholesale">6+ Branches</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Email (Optional) &amp; Requirement Note
                </label>
                <div className="space-y-2">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email for PDF quotation (optional)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                  <textarea
                    rows={2}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="e.g. Need 80mm thermal printer + wireless scanner + Kirana POS setup with delivery..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                <Send className="h-4 w-4" />
                {submitting
                  ? "Submitting Inquiry..."
                  : "Get Free Price Quote & Hardware Demo"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
