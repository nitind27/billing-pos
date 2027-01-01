import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cacheLife } from "next/cache";
import { ArrowRight, CheckCircle2, MapPin, Phone } from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildSoftwareJsonLd,
  findSeoCategory,
  findSeoCity,
  getCitiesForState,
  SEO_CATEGORIES,
  TOP_SEO_CITY_SLUGS,
} from "@/lib/seo-india";
import {
  JsonLdScript,
  SeoFooter,
  SeoHeader,
} from "@/components/SeoDirectoryChrome";
import { CategoryPos3DShowcase } from "@/components/CategoryPos3DShowcase";

type PageProps = {
  params: Promise<{ slug: string; city: string }>;
};

export function generateStaticParams() {
  const params: { slug: string; city: string }[] = [];
  for (const cat of SEO_CATEGORIES) {
    for (const citySlug of TOP_SEO_CITY_SLUGS) {
      params.push({ slug: cat.slug, city: citySlug });
    }
  }
  return params;
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug, city: citySlug } = await params;
  const cat = findSeoCategory(slug);
  const city = findSeoCity(citySlug);
  if (!cat || !city) return {};

  const title = `${cat.shortName} in ${city.name}, ${city.stateName}`;
  const description = `Best ${cat.name} in ${city.name} (${city.stateName}) by BillBadshah POS. ${cat.tagline}. Includes thermal/A4 GST bills, mobile barcode scanner, UPI QR & offline billing.`;

  return {
    title,
    description,
    keywords: [
      `${cat.shortName} in ${city.name}`,
      `${cat.name} ${city.name}`,
      `billing software in ${city.name}`,
      ...cat.keywords,
      city.name,
      city.stateName,
      "BillBadshah POS",
    ],
    alternates: {
      canonical: `/billing-software/${cat.slug}/${city.slug}`,
    },
  };
}

async function CachedComboContent({
  categorySlug,
  citySlug,
}: {
  categorySlug: string;
  citySlug: string;
}) {
  "use cache";
  cacheLife("max");

  const cat = findSeoCategory(categorySlug);
  const city = findSeoCity(citySlug);
  if (!cat || !city) {
    notFound();
  }

  const pageUrl = `${BRAND_CONFIG.websiteUrl}/billing-software/${cat.slug}/${city.slug}`;
  const nearby = getCitiesForState(city.stateSlug)
    .filter((c) => c.slug !== city.slug)
    .slice(0, 10);

  const faqs = [
    {
      question: `Why choose BillBadshah for ${cat.shortName} in ${city.name}?`,
      answer: `BillBadshah gives ${city.name} merchants instant GST/non-GST bills, mobile camera barcode scanning, direct merchant UPI QR, Udhaar Khata tracking, and 100% offline SQLite/PWA mode—even during weak internet.`,
    },
    {
      question: `Can I print thermal receipts and A4 GST bills for ${cat.shortName} in ${city.name}?`,
      answer: `Yes! ${cat.gstNote} (${cat.hsnSample}). Supports ${cat.billTypes.join(", ")} with your custom shop logo, tagline, and signature.`,
    },
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F4F6F9] text-slate-900">
      <JsonLdScript
        data={buildSoftwareJsonLd({
          title: `${cat.shortName} in ${city.name}, ${city.stateName} — BillBadshah POS`,
          description: `${cat.headline} for businesses in ${city.name}, ${city.stateName}.`,
          url: pageUrl,
          areaName: `${city.name}, ${city.stateName}, India`,
          categoryLabel: cat.name,
        })}
      />
      <JsonLdScript
        data={buildBreadcrumbJsonLd([
          { name: "Home", url: BRAND_CONFIG.websiteUrl },
          {
            name: "Billing Software",
            url: `${BRAND_CONFIG.websiteUrl}/billing-software`,
          },
          {
            name: cat.shortName,
            url: `${BRAND_CONFIG.websiteUrl}/billing-software/${cat.slug}`,
          },
          { name: city.name, url: pageUrl },
        ])}
      />
      <JsonLdScript data={buildFaqJsonLd(faqs)} />

      <SeoHeader />

      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-12 text-white sm:px-6">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <MapPin className="h-3.5 w-3.5" />
            {city.name}, {city.stateName} · {cat.hsnSample}
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            {cat.shortName} in {city.name}, {city.stateName}
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
            {cat.tagline}. {cat.description} Designed for local {city.name} businesses (
            {city.businessFocus}) with fast setup and dedicated India helpline support.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Launch {cat.shortName} in {city.name} <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-bold text-white"
            >
              <Phone className="h-4 w-4 text-emerald-400" />
              {BRAND_CONFIG.supportPhone}
            </a>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-10">
        {/* Localized Category + City 3D Live POS Demo */}
        <CategoryPos3DShowcase categorySlug={cat.slug} cityName={city.name} />

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-slate-900">
              Built-in Capabilities for {city.name} Counters
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
              {cat.keyFeatures.map((feat) => (
                <li key={feat} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-slate-900">
              Supported Bills &amp; Tax Setup
            </h2>
            <p className="mt-2 text-xs font-semibold text-emerald-700">
              {cat.gstNote}
            </p>
            <div className="mt-4 grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
              {cat.billTypes.map((bt) => (
                <div
                  key={bt}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs font-bold text-slate-800"
                >
                  {bt}
                </div>
              ))}
            </div>
          </div>
        </div>

        {nearby.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-slate-900">
              Also Serving {cat.shortName} Nearby in {city.stateName}
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {nearby.map((nc) => (
                <Link
                  key={nc.slug}
                  href={`/billing-software/${cat.slug}/${nc.slug}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
                >
                  {cat.shortName} in {nc.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900">
            FAQs — {cat.shortName} in {city.name}
          </h2>
          {faqs.map((f) => (
            <div
              key={f.question}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <h3 className="text-sm font-extrabold text-slate-900">{f.question}</h3>
              <p className="mt-1 text-xs text-slate-600">{f.answer}</p>
            </div>
          ))}
        </section>
      </main>

      <SeoFooter />
    </div>
  );
}

export default async function CategoryCitySeoPage({ params }: PageProps) {
  const { slug, city } = await params;
  return <CachedComboContent categorySlug={slug} citySlug={city} />;
}
