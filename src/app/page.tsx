import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Barcode,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  Layers,
  Mic,
  Phone,
  PlayCircle,
  Printer,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Store,
  UserCheck,
  Users,
  WifiOff,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { DesktopDownloadTrigger } from "@/components/DesktopSetupDownload";
import {
  buildFaqJsonLd,
  buildOrganizationJsonLd,
  buildSoftwareJsonLd,
  GLOBAL_INDIA_SEO_KEYWORDS,
  SEO_CATEGORIES,
  SEO_CITIES,
} from "@/lib/seo-india";
import {
  JsonLdScript,
  SeoFooter,
  SeoHeader,
} from "@/components/SeoDirectoryChrome";
import { SeoCitySearchBar } from "@/components/SeoCitySearchBar";
import { LandingInteractiveShowcase } from "@/components/LandingInteractiveShowcase";
import { LandingAuthButtons } from "@/components/LandingAuthButtons";
import { PosInquiryWidget } from "@/components/PosInquiryWidget";

export const metadata: Metadata = {
  title:
    "BillBadshah POS — GST Billing, Barcode Scanner, User Panel & All-India POS Software",
  description:
    "India's #1 multi-category GST billing software, mobile barcode scanner, direct UPI QR, offline POS, restaurant KOT, loose-weight Kirana POS & Customer User Panel across all 28 States & 8 UTs.",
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
      "What is inside the BillBadshah Customer / User Panel?",
    answer:
      "Customers sign in using their 10-digit mobile number on the Web User Panel (/user-panel) or Android App to browse active partner stores, place takeaway/delivery orders, download GST bills automatically linked to their number, check loyalty points, and settle Udhaar Khata dues via UPI.",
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
      "Yes. Configure your personal store UPI ID to display dynamic exact-amount UPI QR codes on counter & mobile scanner, auto-print the bill once paid, and record credit Udhaar bills with payment due-date reminders.",
  },
  {
    question: "How do I get customer support or book a demo anywhere in India?",
    answer: `Call our customer helpline at ${BRAND_CONFIG.supportPhone}, email ${BRAND_CONFIG.supportEmail}, or visit ${BRAND_CONFIG.websiteUrl}/login.`,
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      <JsonLdScript data={buildOrganizationJsonLd()} />
      <JsonLdScript data={buildSoftwareJsonLd()} />
      <JsonLdScript data={buildFaqJsonLd(HOME_FAQS)} />

      <SeoHeader />

      {/* 1. Flagship Marketing Hero */}
      <section className="relative z-20 border-b border-slate-800/80 bg-[#060B16] text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute left-1/2 top-0 h-[420px] w-[760px] -translate-x-1/2 rounded-full bg-emerald-500/15 blur-3xl" />
          <div className="absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-sky-500/12 blur-3xl" />
          <div className="absolute right-0 top-24 h-72 w-72 rounded-full bg-indigo-500/10 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-10 sm:px-6 lg:pb-18 lg:pt-14">
          {/* Top Centered Command Header */}
          <div className="mx-auto max-w-4xl text-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              Trusted by Retail, Kirana, Garment &amp; Restaurant Owners Across {SEO_CITIES.length}+ Indian Cities
            </div>

            <h1 className="text-3xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-[3.4rem]">
              Bill Every Customer{" "}
              <span className="bg-gradient-to-r from-emerald-400 via-teal-300 to-sky-300 bg-clip-text text-transparent">
                3x Faster
              </span>{" "}
              &mdash; Online or 100% Offline
            </h1>

            <p className="mx-auto max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Turn any Android phone into a wireless barcode scanner, print 80mm/58mm/A4 GST
              invoices, accept direct bank UPI QR payments, and run your billing counter smoothly
              without internet.
            </p>

            <div className="pt-1">
              <LandingAuthButtons variant="hero" align="center" />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 pt-1 text-xs font-semibold text-emerald-300">
              <span>&#10003; 100% Offline SQLite Desktop</span>
              <span>&#10003; Direct Bank UPI QR</span>
              <span>&#10003; 25-Day Expiry Alerts</span>
              <span>&#10003; Free Customer User Panel</span>
            </div>
          </div>

          {/* Highlighted Metrics Strip */}
          <div className="mx-auto mt-8 grid max-w-3xl grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { val: "16+", lbl: "Business Modes" },
              { val: "36", lbl: "States & UTs" },
              { val: `${SEO_CITIES.length}+`, lbl: "Indian Cities" },
              { val: "100%", lbl: "Offline Ready" },
            ].map((stat) => (
              <div
                key={stat.lbl}
                className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-center backdrop-blur-xs"
              >
                <div className="text-xl font-extrabold text-emerald-400">
                  {stat.val}
                </div>
                <div className="text-[11px] font-semibold text-slate-300">
                  {stat.lbl}
                </div>
              </div>
            ))}
          </div>

          {/* Directory Search Bar Positioned Above Showcase so Suggestions Float Cleanly Over UI */}
          <div className="relative z-40 mx-auto mt-8 max-w-4xl rounded-3xl border border-white/12 bg-slate-900/75 p-4 shadow-2xl backdrop-blur-md sm:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Find BillBadshah POS for Your City, State, or Business Category
              </div>
              <Link
                href="/billing-software"
                className="text-xs font-semibold text-slate-300 hover:text-emerald-300"
              >
                Explore All {SEO_CITIES.length}+ Locations &rarr;
              </Link>
            </div>
            <SeoCitySearchBar centered />
          </div>

          {/* Interactive Live Product Showcase Anchoring Bottom of Hero */}
          <div className="relative z-10 mx-auto mt-8 max-w-5xl">
            <LandingInteractiveShowcase />
          </div>
        </div>
      </section>

      {/* 2. Dual Ecosystem: Merchant POS vs Customer User Panel */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="text-center">
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            Two Powerful Portals · One Connected Platform
          </span>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
            Built for Store Owners, Staff Counters &amp; End Customers
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600">
            Whether you are billing 500 customers a day or letting your regulars track their own
            orders, digital bills, and Khata dues—both panels stay synced live.
          </p>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-2">
          <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-7 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                <Store className="h-4 w-4" />
                Merchant &amp; Staff POS Software
              </div>
              <h3 className="mt-3 text-2xl font-extrabold text-slate-900">
                Run Your Entire Shop, Restaurant, or Service Counter
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                {[
                  "Thermal 80mm, 58mm & branded A4 GST Tax Invoices with Store Logo",
                  "Loose-weight & rupee-based billing (e.g. ₹20 sugar = exact grams deducted)",
                  "Mobile Camera Wireless Scanner + Custom EAN-13 Hang-Tag Barcode Generator",
                  "Direct Merchant UPI QR with instant confirmation & auto-bill print",
                  "25-Day Expiry Alerts, Dead-Stock Capital Finder & Return/Exchange Desk",
                  "Offline SQLite + IndexedDB Mode with scheduled background Cron Sync",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-100 pt-5">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-xs font-extrabold text-white hover:bg-slate-800"
              >
                Open Merchant POS <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <DesktopDownloadTrigger variant="card" />
              <Link
                href="/billing-software"
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Explore Verticals
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-3xl border border-indigo-200 bg-gradient-to-br from-white to-indigo-50/40 p-7 shadow-xs">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-xs font-extrabold text-indigo-800">
                <Users className="h-4 w-4" />
                Customer / User Web &amp; App Panel
              </div>
              <h3 className="mt-3 text-2xl font-extrabold text-slate-900">
                Self-Service Orders, Digital Bills, Loyalty &amp; Khata Wallet
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                {[
                  "One-click mobile number Sign In or New Customer Registration",
                  "Explore nearby active BillBadshah stores across Kirana, Food, Medical & Services",
                  "Browse live store catalogs and place Delivery, Takeaway, or Dine-In orders",
                  "Automatic digital invoice history—every bill with your mobile number syncs here",
                  "Store-wise Loyalty Points, Visit History & Store Broadcast Notices",
                  "Check pending Udhaar Khata dues and pay directly via merchant UPI QR / Link",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 flex flex-wrap gap-3 border-t border-indigo-100 pt-5">
              <Link
                href="/user-panel"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-xs font-extrabold text-white hover:bg-indigo-700"
              >
                Launch Web User Panel <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <a
                href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-3 text-xs font-bold text-indigo-800 hover:bg-indigo-50"
              >
                Need Help? {BRAND_CONFIG.supportPhone}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Deep Feature Pillars */}
      <section id="features" className="border-y border-slate-200 bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              Engineered for Real Indian Counters
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Every Feature Needed to Beat Manual Billing &amp; Slow Legacy Software
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                icon: Printer,
                title: "80mm Thermal, 58mm & A4 GST",
                desc: "Customize shop logo, tagline, HSN/SAC tax breakup, MRP savings banner, and authorized signatory on every receipt.",
              },
              {
                icon: Barcode,
                title: "Wireless Phone Camera Scanner",
                desc: "Scan pair code once and turn any Android phone into a real-time counter scanner—plus generate & print EAN-13 barcode stickers.",
              },
              {
                icon: QrCode,
                title: "Personal UPI ID & Auto Print",
                desc: "Money settles 100% directly to your bank via your own UPI VPA. Tap payment received on phone and the counter prints instantly.",
              },
              {
                icon: BellRing,
                title: "25-Day Expiry & Dead Stock Alerts",
                desc: "Catch near-expiry batches 25 days ahead and identify slow-moving capital locked on shelves before losses happen.",
              },
              {
                icon: Mic,
                title: "Voice Billing & Loose Weight",
                desc: "Handle ₹20/₹30 customer requests in grams/kg or speak items hands-free with automatic GST calculation.",
              },
              {
                icon: WifiOff,
                title: "Offline SQLite + PWA + Cron Sync",
                desc: "Internet down? Keep billing at full speed. Queued bills and stock updates sync automatically when connectivity resumes.",
              },
              {
                icon: ChefHat,
                title: "Restaurant Tables, KDS & Swiggy/Zomato",
                desc: "Live kitchen display tickets (Preparing → Ready → Served), recipe raw-material deduction & day shift Z-Reports.",
              },
              {
                icon: Clock,
                title: "Udhaar Khata & Due Date Reminders",
                desc: "Track credit sales with expected collection dates, WhatsApp reminders & instant customer payment links.",
              },
              {
                icon: Layers,
                title: "Strict Category Role Permissions",
                desc: "Super Admin enables exact modules per business—so a Salon or Clinic never sees Kirana screens, and staff permissions stay locked.",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 transition hover:border-emerald-400 hover:bg-white hover:shadow-sm"
                >
                  <div className="inline-flex rounded-xl bg-emerald-600/10 p-2.5 text-emerald-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-3 text-base font-extrabold text-slate-900">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                    {item.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 4. 3-Step Launch & Plans */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <span className="text-xs font-extrabold uppercase tracking-wider text-indigo-700">
              Go Live in 5 Minutes
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900">
              How BillBadshah Works
            </h2>
            <div className="mt-5 space-y-4">
              {[
                {
                  step: "01",
                  title: "Choose Business Category & Setup Store",
                  desc: "Select Kirana, Garment, Restaurant, Medical, Salon, Clinic, or Service mode—all tax slabs & presets load automatically.",
                },
                {
                  step: "02",
                  title: "Add Stock or Services & Pair Phone Scanner",
                  desc: "Scan barcodes, fetch product photos automatically, or import bulk inventory via sheet.",
                },
                {
                  step: "03",
                  title: "Bill Fast, Print & Connect Customers",
                  desc: "Print 80mm/A4 GST bills, collect via UPI QR, and let customers track orders & bills on /user-panel.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="flex gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-950 text-xs font-extrabold text-emerald-400">
                    {s.step}
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-slate-900">
                      {s.title}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">{s.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-6 text-white shadow-xl lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                  Transparent Pricing · Zero Hidden Fees
                </span>
                <h2 className="mt-1 text-2xl font-extrabold">
                  Simple Software Plans for Every Shop Size
                </h2>
              </div>
              <Link
                href="/login"
                className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Start 7-Day Free Trial
              </Link>
            </div>

            <div className="mt-6 grid gap-4 sm:grid-cols-3">
              {[
                {
                  name: "Starter",
                  price: "Free / ₹999",
                  period: "per year",
                  tag: "Single Counter",
                  points: [
                    "GST & Non-GST Bills",
                    "Mobile Camera Scanner",
                    "Direct UPI QR & Khata",
                    "Web + Android App",
                  ],
                },
                {
                  name: "Retail & KOT Pro",
                  price: "₹2,999",
                  period: "per year",
                  tag: "Most Popular",
                  highlight: true,
                  points: [
                    "Unlimited Stock & Barcodes",
                    "Offline SQLite + Cron Sync",
                    "25-Day Expiry & Alerts",
                    "Customer User Panel Included",
                  ],
                },
                {
                  name: "Multi-Branch",
                  price: "₹5,999",
                  period: "per year",
                  tag: "Showrooms & Chains",
                  points: [
                    "Multi-Staff Permissions",
                    "Custom A4 Logo & Seal",
                    "GSTR-1 & P&L Reports",
                    "Dedicated Helpline Onboarding",
                  ],
                },
              ].map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col justify-between rounded-2xl border p-4 ${
                    plan.highlight
                      ? "border-emerald-400 bg-emerald-950/60"
                      : "border-slate-800 bg-slate-900/70"
                  }`}
                >
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      {plan.tag}
                    </div>
                    <div className="mt-1 text-base font-extrabold text-white">
                      {plan.name}
                    </div>
                    <div className="mt-2 flex items-baseline gap-1">
                      <span className="text-xl font-extrabold text-emerald-400">
                        {plan.price}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        /{plan.period}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1.5 text-xs text-slate-300">
                      {plan.points.map((pt) => (
                        <li key={pt} className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <Link
                    href="/login"
                    className={`mt-4 block rounded-xl py-2 text-center text-xs font-extrabold ${
                      plan.highlight
                        ? "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                        : "bg-slate-800 text-white hover:bg-slate-700"
                    }`}
                  >
                    Start 7-Day Free Trial
                  </Link>
                </div>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <UserCheck className="h-4 w-4 text-emerald-400" />
                <span>
                  24×7 Support Desk: <strong>{BRAND_CONFIG.supportEmail}</strong> ·{" "}
                  <strong>{BRAND_CONFIG.supportPhone}</strong>
                </span>
              </div>
              <Link
                href="/user-panel"
                className="font-bold text-emerald-300 hover:underline"
              >
                Try Customer User Panel →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 5. 2-Min Live Billing Demo Walkthrough + Indian Merchant Reviews */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8 space-y-8">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-5">
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
                <PlayCircle className="h-4 w-4" />
                2-Minute Live Counter Demo
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900">
                See How Mobile Scanner, 80mm Printer &amp; UPI QR Work Together
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Get a quick 2-minute live walkthrough from our onboarding team &mdash; book an
                instant WhatsApp screen demo, download the offline Windows PC installer, or start
                your free counter trial right now.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <a
                  href={BRAND_CONFIG.whatsappDemoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  <PlayCircle className="h-4 w-4" />
                  Watch 2-Min Live Demo on WhatsApp
                </a>
                <DesktopDownloadTrigger variant="demo" />
                <DesktopDownloadTrigger
                  variant="demo"
                  format="exe"
                  label="Direct .exe"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                />
                <a
                  href={BRAND_CONFIG.playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-100"
                >
                  Download Android App
                </a>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:col-span-7">
              {[
                {
                  step: "Step 1",
                  title: "Phone Camera Wireless Scan",
                  detail: "Scan barcode from Android phone or USB gun — instant item add to PC/laptop cart in 0.2s.",
                },
                {
                  step: "Step 2",
                  title: "Smart Qty, Grams & Voice Add",
                  detail: "Sell loose sugar by ₹20/250g or speak items hands-free with automatic GST & HSN calculation.",
                },
                {
                  step: "Step 3",
                  title: "Direct Store UPI QR",
                  detail: "Show exact bill amount QR on counter & paired phone app — 100% direct bank settlement.",
                },
                {
                  step: "Step 4",
                  title: "80mm/58mm Auto-Print + Offline",
                  detail: "Auto-cut thermal bill + customer bill link synced to /user-panel, even without internet.",
                },
              ].map((card) => (
                <div
                  key={card.step}
                  className="rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <span className="rounded-md bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold text-emerald-400">
                    {card.step}
                  </span>
                  <div className="mt-2 text-sm font-extrabold text-slate-900">
                    {card.title}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {card.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-7">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                  Real Indian Merchants
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Why Store Owners Switch to BillBadshah POS
                </h3>
              </div>
              <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 border border-amber-200">
                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                4.9 / 5 Merchant Rating
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  name: "Ramesh Patel",
                  shop: "Patel Supermart (Kirana), Surat",
                  quote:
                    "Rupee-based loose-weight billing and the phone camera barcode scanner cut our peak-hour checkout queue in half.",
                },
                {
                  name: "Neha Sharma",
                  shop: "Vastra Elegance (Garments), Jaipur",
                  quote:
                    "Custom size/color barcode hang-tags, 80mm thermal receipts, and digital invoices in the Customer User Panel are a huge hit.",
                },
                {
                  name: "Vikram Deshmukh",
                  shop: "Spice Route Cafe & Kitchen, Pune",
                  quote:
                    "Table KOT and the live kitchen display keep orders flowing, and offline mode runs non-stop with zero downtime.",
                },
                {
                  name: "Dr. Arvind Verma",
                  shop: "CarePlus Pharmacy, Indore",
                  quote:
                    "25-day expiry alerts and batch-level stock tracking completely stopped revenue losses from expired medicines on shelves.",
                },
              ].map((rev) => (
                <div
                  key={rev.name}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4"
                >
                  <div>
                    <div className="flex gap-0.5 text-amber-500">
                      {[0, 1, 2, 3, 4].map((n) => (
                        <Star key={n} className="h-3.5 w-3.5 fill-amber-400" />
                      ))}
                    </div>
                    <p className="mt-2.5 text-xs leading-relaxed text-slate-700">
                      &ldquo;{rev.quote}&rdquo;
                    </p>
                  </div>
                  <div className="mt-3 border-t border-slate-200 pt-2.5">
                    <div className="text-xs font-extrabold text-slate-900">
                      {rev.name}
                    </div>
                    <div className="text-[11px] font-medium text-slate-500">
                      {rev.shop}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. Hardware + Software Inquiry & Quote Builder */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6">
        <PosInquiryWidget sourcePage="/" />
      </section>

      {/* 6. All 16+ Industry & Service Verticals (SEO Hub) */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
              Every Retail &amp; Service Industry
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Specialized Billing Solutions Across 16+ Categories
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

      {/* 8. Support CTA + FAQs */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
                Dedicated India Onboarding
              </div>
              <h2 className="mt-3 text-xl font-extrabold text-slate-900">
                Need Demo, Printer Help or Custom Store Setup?
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Our team helps set up your catalog, thermal 80mm / barcode printer, merchant UPI QR
                ID, and mobile scanner pairing.
              </p>
              <div className="mt-5 space-y-2.5 text-xs font-bold">
                <a
                  href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-800 hover:bg-emerald-100"
                >
                  <Phone className="h-4 w-4" />
                  Helpline: {BRAND_CONFIG.supportPhone}
                </a>
                <a
                  href={`mailto:${BRAND_CONFIG.supportEmail}`}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 hover:bg-slate-100"
                >
                  <Smartphone className="h-4 w-4 text-indigo-600" />
                  Support Email: {BRAND_CONFIG.supportEmail}
                </a>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <Link
                href="/login"
                className="flex-1 rounded-xl bg-slate-950 py-2.5 text-center text-xs font-extrabold text-white hover:bg-slate-800"
              >
                Merchant Sign In
              </Link>
              <Link
                href="/user-panel"
                className="flex-1 rounded-xl bg-indigo-600 py-2.5 text-center text-xs font-extrabold text-white hover:bg-indigo-700"
              >
                Customer User Panel
              </Link>
            </div>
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
