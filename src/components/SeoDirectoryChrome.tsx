import Link from "next/link";
import { Globe, Mail, Phone, ShieldCheck } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { LandingAuthButtons } from "@/components/LandingAuthButtons";
import { BRAND_CONFIG } from "@/lib/brand";
import { SEO_CATEGORIES, SEO_STATES } from "@/lib/seo-india";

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
  return (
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
              Top Indian States &amp; Links
            </h3>
            <ul className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
              {SEO_STATES.slice(0, 12).map((s) => (
                <li key={s.slug}>
                  <Link
                    href={`/billing-software/${s.slug}`}
                    className="truncate text-slate-400 hover:text-emerald-300 hover:underline"
                  >
                    {s.name}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-800 pt-3 text-[11px]">
              <Link href="/inquiry" className="font-semibold text-amber-300 hover:underline">
                POS Hardware Inquiry
              </Link>
              <Link href="/user-panel" className="font-semibold text-indigo-300 hover:underline">
                Customer User Panel
              </Link>
              <Link href="/billing-software" className="font-semibold text-emerald-400 hover:underline">
                All 36 States &amp; Cities →
              </Link>
              <Link href="/privacy-policy" className="text-slate-400 hover:underline">
                Privacy Policy
              </Link>
              <Link href="/terms-and-conditions" className="text-slate-400 hover:underline">
                Terms
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-5 text-[11px] text-slate-500">
          <div className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <span>
              &copy; 2026 {BRAND_CONFIG.appName} ({BRAND_CONFIG.websiteLabel}). Made for Businesses &amp; Services Across India.
            </span>
          </div>
          <div>
            Android Package: <code className="text-slate-400">{BRAND_CONFIG.androidPackage}</code>
          </div>
        </div>
      </div>
    </footer>
  );
}
