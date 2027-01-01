import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Building2, MapPin } from "lucide-react";
import {
  buildBreadcrumbJsonLd,
  buildSoftwareJsonLd,
  GLOBAL_INDIA_SEO_KEYWORDS,
  SEO_CATEGORIES,
  SEO_CITIES,
  SEO_STATES,
} from "@/lib/seo-india";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  JsonLdScript,
  SeoFooter,
  SeoHeader,
} from "@/components/SeoDirectoryChrome";
import { SeoCitySearchBar } from "@/components/SeoCitySearchBar";
import { CategoryPos3DShowcase } from "@/components/CategoryPos3DShowcase";

export const metadata: Metadata = {
  title:
    "All-India Billing Software Directory — Every State, City & Service Type",
  description:
    "Explore BillBadshah POS billing software across all 28 Indian States, 8 Union Territories, 150+ cities, and 16+ retail & service categories including Kirana, Clothing, Restaurant KOT, Medical, Salon, Clinic & Garage.",
  keywords: GLOBAL_INDIA_SEO_KEYWORDS,
  alternates: {
    canonical: "/billing-software",
  },
};

export default function BillingSoftwareDirectoryPage() {
  return (
    <div className="min-h-screen overflow-x-clip bg-[#F4F6F9] text-slate-900">
      <JsonLdScript
        data={buildSoftwareJsonLd({
          title: "BillBadshah POS — All-India State, City & Industry Billing Directory",
          url: `${BRAND_CONFIG.websiteUrl}/billing-software`,
        })}
      />
      <JsonLdScript
        data={buildBreadcrumbJsonLd([
          { name: "Home", url: BRAND_CONFIG.websiteUrl },
          {
            name: "All-India Billing Directory",
            url: `${BRAND_CONFIG.websiteUrl}/billing-software`,
          },
        ])}
      />

      <SeoHeader />

      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-12 text-white sm:px-6">
        <div className="mx-auto max-w-7xl space-y-5">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            Pan-India Business &amp; Service Directory
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Billing &amp; POS Software for Every State, City &amp; Business Type in India
          </h1>
          <p className="max-w-3xl text-sm text-slate-300">
            Select your business vertical, state, or city to view GST rules, HSN/SAC presets, thermal
            printing, mobile scanner pairing, offline sync, and UPI QR billing tailored for your market.
          </p>
          <SeoCitySearchBar />
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:space-y-12 sm:px-6 sm:py-10">
        {/* Interactive 3D Multi-Category Live Preview */}
        <CategoryPos3DShowcase showCategorySwitcher />

        {/* Categories */}
        <section>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <Building2 className="h-5 w-5 text-emerald-600" />
            16+ Retail, Restaurant &amp; Service Billing Solutions
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SEO_CATEGORIES.map((cat) => (
              <Link
                key={cat.slug}
                href={`/billing-software/${cat.slug}`}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-500 hover:shadow-md"
              >
                <div>
                  <div className="text-sm font-extrabold text-slate-900">
                    {cat.name}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {cat.tagline}
                  </p>
                </div>
                <div className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                  Explore Vertical <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* States & Cities */}
        <section>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <MapPin className="h-5 w-5 text-indigo-600" />
            All {SEO_STATES.length} Indian States &amp; Union Territories ({SEO_CITIES.length}+ Cities)
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {SEO_STATES.map((st) => {
              const cities = SEO_CITIES.filter((c) => c.stateSlug === st.slug);
              return (
                <div
                  key={st.slug}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/billing-software/${st.slug}`}
                      className="text-base font-extrabold text-slate-900 hover:text-emerald-700 hover:underline"
                    >
                      {st.name}
                    </Link>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {st.type} · {st.code}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Capital: {st.capital} · {st.languageHint}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {cities.map((c) => (
                      <Link
                        key={c.slug}
                        href={`/billing-software/${c.slug}`}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800"
                      >
                        {c.name}
                      </Link>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      <SeoFooter />
    </div>
  );
}
