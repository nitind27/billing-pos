import Link from "next/link";
import { ChevronDown, Download, Globe, Mail, MapPin, Monitor, Phone, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { FloatingWhatsAppButton } from "@/components/FloatingWhatsAppButton";
import { LandingAuthButtons } from "@/components/LandingAuthButtons";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  SEO_CATEGORIES,
  SEO_CITIES,
  SEO_STATES,
  TOP_SEO_CITY_SLUGS,
} from "@/lib/seo-india";

export function JsonLdScript({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

export function SeoHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 text-white backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/">
          <BrandLogo
            sizeClass="h-10 w-10"
            showWordmark
            wordmarkSize="text-lg"
            subtitle="All-India GST Billing & Service POS"
          />
        </Link>

        <nav className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:gap-3">
          <Link
            href="/billing-software"
            className="rounded-lg px-2.5 py-1.5 text-slate-200 transition hover:bg-slate-800"
          >
            All Categories &amp; Cities
          </Link>
          <Link
            href="/user-panel"
            className="rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1.5 text-indigo-200 transition hover:bg-indigo-500/25"
          >
            User Panel
          </Link>
          <Link
            href="/inquiry"
            className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-amber-200 transition hover:bg-amber-500/25"
          >
            POS Hardware Inquiry
          </Link>
          <Link
            href="/billing-software/gst-billing-software-india"
            className="hidden rounded-lg px-2.5 py-1.5 text-slate-300 transition hover:bg-slate-800 sm:inline-block"
          >
            GST Billing
          </Link>
          <Link
            href="/billing-software/service-billing-software-india"
            className="hidden rounded-lg px-2.5 py-1.5 text-slate-300 transition hover:bg-slate-800 md:inline-block"
          >
            Service Billing
          </Link>
          <Link
            href="/privacy-policy"
            className="hidden rounded-lg px-2.5 py-1.5 text-slate-300 transition hover:bg-slate-800 lg:inline-block"
          >
            Privacy
          </Link>
          <a
            href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
            className="hidden items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-emerald-300 hover:bg-slate-800 md:inline-flex"
          >
            <Phone className="h-3.5 w-3.5" />
            {BRAND_CONFIG.supportPhone}
          </a>
          <LandingAuthButtons variant="header" />
        </nav>
      </div>
    </header>
  );
}

export function SeoFooter() {
  const topCities = TOP_SEO_CITY_SLUGS.map((slug) =>
    SEO_CITIES.find((c) => c.slug === slug)
  ).filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <>
      <footer className="border-t border-slate-800 bg-slate-950 text-slate-300">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="grid gap-8 md:grid-cols-4">
            <div className="space-y-3">
              <BrandLogo
                sizeClass="h-10 w-10"
                showWordmark
                wordmarkSize="text-base"
                subtitle="billbadshah.in"
              />
              <p className="text-xs leading-relaxed text-slate-400">
                Pan-India GST billing, barcode scanner, offline POS, restaurant KOT, medical batch expiry, and all-service invoicing software across 28 States &amp; 8 Union Territories.
              </p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={BRAND_CONFIG.desktopSetupUrl}
                  download={BRAND_CONFIG.desktopSetupFileName}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-extrabold text-sky-200 transition hover:bg-sky-500/25"
                >
                  <Monitor className="h-4 w-4 text-sky-300" />
                  <span>Windows PC Setup (.exe)</span>
                </a>
                <a
                  href={BRAND_CONFIG.playStoreUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  <Download className="h-4 w-4 text-emerald-400" />
                  <span>Get it on Google Play</span>
                </a>
              </div>
              <div className="space-y-1.5 pt-1 text-xs">
                <a
                  href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                  className="flex items-center gap-2 font-semibold text-emerald-400 hover:underline"
                >
                  <Phone className="h-3.5 w-3.5" />
                  {BRAND_CONFIG.supportPhone}
                </a>
                <a
                  href={`mailto:${BRAND_CONFIG.supportEmail}`}
                  className="flex items-center gap-2 text-slate-200 hover:text-emerald-300 hover:underline"
                >
                  <Mail className="h-3.5 w-3.5 text-emerald-400" />
                  {BRAND_CONFIG.supportEmail}
                </a>
                <a
                  href={BRAND_CONFIG.websiteUrl}
                  className="flex items-center gap-2 text-slate-400 hover:text-emerald-300 hover:underline"
                >
                  <Globe className="h-3.5 w-3.5 text-emerald-400" />
                  {BRAND_CONFIG.websiteUrl}
                </a>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Retail &amp; Restaurant POS
              </h3>
              <ul className="mt-3 space-y-1.5 text-xs">
                {SEO_CATEGORIES.slice(0, 8).map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/billing-software/${c.slug}`}
                      className="text-slate-400 hover:text-emerald-300 hover:underline"
                    >
                      {c.shortName}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Service &amp; Specialized Billing
              </h3>
              <ul className="mt-3 space-y-1.5 text-xs">
                {SEO_CATEGORIES.slice(8).map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/billing-software/${c.slug}`}
                      className="text-slate-400 hover:text-emerald-300 hover:underline"
                    >
                      {c.shortName}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-white">
                Quick Platform Links
              </h3>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link href="/login" className="font-semibold text-emerald-400 hover:underline">
                    Merchant &amp; Store Login &rarr;
                  </Link>
                </li>
                <li>
                  <Link href="/user-panel" className="font-semibold text-indigo-300 hover:underline">
                    Customer User Panel &rarr;
                  </Link>
                </li>
                <li>
                  <Link href="/inquiry" className="font-semibold text-amber-300 hover:underline">
                    POS Machine &amp; Printer Inquiry
                  </Link>
                </li>
                <li>
                  <Link href="/billing-software" className="text-slate-300 hover:text-emerald-300 hover:underline">
                    All 36 States &amp; {SEO_CITIES.length}+ Cities Directory
                  </Link>
                </li>
                <li>
                  <Link href="/privacy-policy" className="text-slate-400 hover:underline">
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link href="/terms-and-conditions" className="text-slate-400 hover:underline">
                    Terms &amp; Conditions
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Metro, Tier-2 & Tier-3 All-India States & Cities SEO Directory neatly organized inside Footer */}
          <details className="group mt-8 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-5">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-400">
                  Metro, Tier-2 &amp; Tier-3 Coverage &middot; {SEO_STATES.length} States/UTs &middot; {SEO_CITIES.length}+ Cities
                </div>
                <h2 className="mt-0.5 text-sm font-extrabold text-white sm:text-base">
                  Billing Software Across All 28 States &amp; 8 Union Territories + Popular Cities
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 transition group-open:border-emerald-500/40 group-open:text-emerald-300">
                <span>Browse All Locations</span>
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
              </span>
            </summary>

            <div className="mt-5 space-y-5 border-t border-slate-800 pt-5">
              <div>
                <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  All 28 States &amp; 8 Union Territories
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {SEO_STATES.map((st) => (
                    <Link
                      key={st.slug}
                      href={`/billing-software/${st.slug}`}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-[11.5px] font-semibold text-slate-300 transition hover:border-emerald-500/60 hover:bg-emerald-950/50 hover:text-emerald-300"
                    >
                      <span className="truncate">{st.name}</span>
                      <span className="ml-1.5 shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-400">
                        {st.code}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                  Popular Cities Using BillBadshah POS
                </div>
                <div className="flex flex-wrap gap-2">
                  {topCities.map((city) => (
                    <Link
                      key={city.slug}
                      href={`/billing-software/${city.slug}`}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-800 bg-slate-950/80 px-3 py-1.5 text-[11.5px] font-semibold text-slate-300 transition hover:border-emerald-500/60 hover:bg-emerald-950/50 hover:text-emerald-300"
                    >
                      <MapPin className="h-3 w-3 text-emerald-400" />
                      POS in {city.name}
                    </Link>
                  ))}
                  <Link
                    href="/billing-software"
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-[11.5px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                  >
                    View All {SEO_CITIES.length}+ Cities &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </details>

          <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5 text-[11px] text-slate-500">
            <div className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              <span>
                &copy; 2026 {BRAND_CONFIG.appName} ({BRAND_CONFIG.websiteLabel}). Made for Businesses &amp; Services Across India.
              </span>
            </div>
            <div>
              Android App ID: <code className="text-slate-400">{BRAND_CONFIG.androidPackage}</code>
            </div>
          </div>
        </div>
      </footer>
      <FloatingWhatsAppButton />
    </>
  );
}
