import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Barcode,
  CheckCircle2,
  MapPin,
  Mic,
  Phone,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareJsonLd,
  GLOBAL_INDIA_SEO_KEYWORDS,
  SEO_CATEGORIES,
  SEO_CITIES,
  SEO_STATES,
  TOP_SEO_CITY_SLUGS,
} from "@/lib/seo-india";
import {
  JsonLdScript,
  SeoFooter,
  SeoHeader,
} from "@/components/SeoDirectoryChrome";
import { SeoCitySearchBar } from "@/components/SeoCitySearchBar";

export const metadata: Metadata = {
  title:
    "BillBadshah POS — Best GST Billing, Barcode & Service POS Software in India",
  description:
    "Pan-India GST billing software, mobile camera barcode scanner, restaurant KOT, kirana loose-weight POS, medical expiry alerts, UPI QR, offline billing & Khata ledger across every state and city in India.",
  keywords: GLOBAL_INDIA_SEO_KEYWORDS,
  alternates: {
    canonical: "/",
  },
};

const HOME_FAQS = [
  {
    question:
      "Which businesses and services can use BillBadshah POS billing software in India?",
    answer:
      "BillBadshah supports every retail and service business across India including Kirana & supermarkets, clothing/saree showrooms, restaurants, cafes, hotels, mithai & bakeries, pharmacies/medical stores, electronics/IMEI shops, salons & spas, doctor clinics & pathology labs, repair garages, hardware & paint dealers, jewellers, gyms, laundries, coaching institutes, and service agencies.",
  },
  {
    question:
      "Does BillBadshah work offline without internet and across mobile + PC?",
    answer:
      "Yes. BillBadshah runs as an installable Desktop/Mobile PWA and native Android app with local SQLite/IndexedDB storage, automatic background cron sync, wireless mobile camera barcode scanning paired to your PC counter, and thermal 80mm or A4 GST invoice printing.",
  },
  {
    question:
      "Can I collect UPI payments directly to my own merchant UPI ID and manage Udhaar Khata?",
    answer:
      "Yes. You can configure your own store UPI ID to show instant dynamic UPI QR codes with the exact bill amount on the counter and mobile screen, record cash/card/split/credit Udhaar bills with due-date reminders, and track every customer's balance.",
  },
  {
    question: "How do I get support or a live demo in my Indian city?",
    answer: `You can call our support helpline at ${BRAND_CONFIG.supportPhone}, email ${BRAND_CONFIG.supportEmail}, or sign in directly at ${BRAND_CONFIG.websiteUrl}/login from anywhere in India.`,
  },
];

export default function HomePage() {
  const topCities = TOP_SEO_CITY_SLUGS.map((slug) =>
    SEO_CITIES.find((c) => c.slug === slug)
  ).filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      <JsonLdScript data={buildOrganizationJsonLd()} />
      <JsonLdScript data={buildSoftwareJsonLd()} />
      <JsonLdScript data={buildFaqJsonLd(HOME_FAQS)} />

      <SeoHeader />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Pan-India POS · All 28 States &amp; 8 UTs · 16+ Retail &amp; Service Verticals
              </div>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
                India&rsquo;s Smartest{" "}
                <span className="text-emerald-400">GST Billing, Barcode</span> &amp;
                All-Service POS Software
              </h1>

              <p className="max-w-2xl text-base leading-relaxed text-slate-300">
                Built for Indian Dukaandars, Showrooms, Restaurants &amp; Service Providers. Print
                80mm thermal &amp; A4 GST bills, scan barcodes via phone camera, collect direct UPI
                QR payments, track loose weights, expiry alerts &amp; Udhaar Khata—online or 100%
                offline.
              </p>

              <SeoCitySearchBar />

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg transition hover:bg-emerald-400"
                >
                  Launch Software / Sign In
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/billing-software"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-bold text-white transition hover:bg-slate-800"
                >
                  Browse All Cities &amp; Verticals
                </Link>
                <a
                  href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm font-bold text-emerald-300 hover:bg-emerald-500/20"
                >
                  <Phone className="h-4 w-4" />
                  {BRAND_CONFIG.supportPhone}
                </a>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-5">
              {[
                {
                  icon: Barcode,
                  title: "Mobile & USB Barcode",
                  desc: "Pair phone camera wirelessly to PC billing with zero reload + print hang-tags.",
                },
                {
                  icon: QrCode,
                  title: "Direct Merchant UPI QR",
                  desc: "Show exact-amount UPI QR on screen & mobile; confirm & auto-print bill.",
                },
                {
                  icon: WifiOff,
                  title: "100% Offline Ready",
                  desc: "SQLite + IndexedDB cache with scheduled cron sync when internet returns.",
                },
                {
                  icon: Mic,
                  title: "Voice & Loose Billing",
                  desc: "Speak Hinglish items or bill ₹20/₹30 sugar/rice with exact gram deduction.",
                },
                {
                  icon: Smartphone,
                  title: "Customer User App",
                  desc: "Customers view stores, orders, digital bills, Khata dues & loyalty points.",
                },
                {
                  icon: ShieldCheck,
                  title: "Strict Category Mode",
                  desc: "Super Admin enables exact features needed for Kirana, Cafe, Salon, Clinic or Repair.",
                },
              ].map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                  >
                    <Icon className="h-5 w-5 text-emerald-400" />
                    <h2 className="mt-2 text-sm font-bold text-white">
                      {feat.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">
                      {feat.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* All Business & Service Categories */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              Every Industry &amp; Service Covered
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Billing POS &amp; Service Software for Every Business in India
            </h2>
          </div>
          <Link
            href="/billing-software"
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            View Complete Pan-India Directory →
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SEO_CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/billing-software/${cat.slug}`}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    {cat.hsnSample.split(" ")[0]} GST Ready
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                </div>
                <h3 className="mt-3 text-base font-extrabold text-slate-900 group-hover:text-emerald-700">
                  {cat.shortName}
                </h3>
                <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-slate-600">
                  {cat.description}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-1">
                {cat.searchAliases.slice(0, 3).map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* States & Major Cities Grid */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
                Metro, Tier-2 &amp; Tier-3 Coverage
              </span>
              <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
                Billing Software Across All 28 States &amp; 8 Union Territories
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {SEO_STATES.length} States/UTs · {SEO_CITIES.length}+ Indian Business Hubs
            </span>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {SEO_STATES.map((st) => (
              <Link
                key={st.slug}
                href={`/billing-software/${st.slug}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
              >
                <span className="truncate">{st.name}</span>
                <span className="ml-1 shrink-0 rounded bg-white px-1.5 py-0.5 text-[10px] text-slate-500">
                  {st.code}
                </span>
              </Link>
            ))}
          </div>

          <h3 className="mt-10 text-base font-extrabold text-slate-900">
            Popular Cities Using BillBadshah POS
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {topCities.map((city) => (
              <Link
                key={city.slug}
                href={`/billing-software/${city.slug}`}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
              >
                <MapPin className="h-3 w-3 text-emerald-600" />
                POS in {city.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Feature Checklist + FAQs */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <h2 className="text-xl font-extrabold text-slate-900">
              Complete Retail &amp; Service Stack
            </h2>
            <p className="mt-1.5 text-xs text-slate-600">
              Everything required by modern Indian shops, eateries, clinics &amp; service teams:
            </p>
            <ul className="mt-4 space-y-2.5 text-xs font-medium text-slate-700">
              {[
                "GST & Non-GST Bills (80mm Thermal, 58mm & A4 PDF)",
                "Wireless Mobile Camera Scanner -> Live PC Billing Cart",
                "Batch Expiry Tracking (25-Day Alert) & Dead Stock Finder",
                "Loose Weight / Amount Billing (₹20, ₹30, grams, kg, ltr)",
                "Table Management, Live Kitchen KDS & Online Orders",
                "Customer Udhaar Khata, Payment Due Dates & Alerts",
                "Purchase Bills, Cashbook Expenses, Day Close Z-Report",
                "Customer Android Portal (Bills, Orders, Loyalty, Khata)",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <h2 className="text-xl font-extrabold text-slate-900">
              Frequently Asked Questions
            </h2>
            <div className="space-y-3">
              {HOME_FAQS.map((faq) => (
                <div
                  key={faq.question}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {faq.question}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {faq.answer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <SeoFooter />
    </div>
  );
}
