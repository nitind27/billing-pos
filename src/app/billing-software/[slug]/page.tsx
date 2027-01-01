import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cacheLife } from "next/cache";
import {
  ArrowRight,
  CheckCircle2,
  MapPin,
  Phone,
  Sparkles,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildSoftwareJsonLd,
  findSeoCategory,
  findSeoCity,
  findSeoState,
  getCitiesForState,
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
import { CategoryPos3DShowcase } from "@/components/CategoryPos3DShowcase";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
  return [
    ...SEO_CATEGORIES.map((c) => ({ slug: c.slug })),
    ...SEO_STATES.map((s) => ({ slug: s.slug })),
    ...SEO_CITIES.map((c) => ({ slug: c.slug })),
  ];
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;

  const cat = findSeoCategory(slug);
  if (cat) {
    return {
      title: `${cat.name} India — BillBadshah POS`,
      description: `${cat.headline}. ${cat.description} Works across all Indian states & cities with thermal print, UPI QR & offline sync.`,
      keywords: [
        ...cat.keywords,
        ...cat.searchAliases,
        "BillBadshah POS",
        "billbadshah.in",
      ],
      alternates: { canonical: `/billing-software/${cat.slug}` },
    };
  }

  const st = findSeoState(slug);
  if (st) {
    return {
      title: `Best Billing & POS Software in ${st.name} (${st.code})`,
      description: `BillBadshah POS GST billing software for shops, restaurants, kirana, pharmacies, salons, clinics & service businesses across ${st.name} including ${st.majorHubs.slice(0, 5).join(", ")}.`,
      keywords: [
        `billing software in ${st.name}`,
        `pos software ${st.name}`,
        `gst billing software ${st.name}`,
        ...st.majorHubs.map((h) => `billing software in ${h}`),
        "BillBadshah",
      ],
      alternates: { canonical: `/billing-software/${st.slug}` },
    };
  }

  const city = findSeoCity(slug);
  if (city) {
    return {
      title: `Best Billing, GST & POS Software in ${city.name}, ${city.stateName}`,
      description: `BillBadshah POS software in ${city.name} (${city.stateName}) for ${city.businessFocus}. Thermal 80mm/A4 GST bills, mobile barcode scanner, UPI QR & offline sync.`,
      keywords: [
        `billing software in ${city.name}`,
        `pos software in ${city.name}`,
        `gst billing software ${city.name}`,
        `kirana billing software ${city.name}`,
        `restaurant pos ${city.name}`,
        `medical billing software ${city.name}`,
        `service billing app ${city.name}`,
      ],
      alternates: { canonical: `/billing-software/${city.slug}` },
    };
  }

  return {};
}

async function CachedSlugContent({ slug }: { slug: string }) {
  "use cache";
  cacheLife("max");

  const cat = findSeoCategory(slug);
  const st = findSeoState(slug);
  const city = findSeoCity(slug);

  if (!cat && !st && !city) {
    notFound();
  }

  const pageUrl = `${BRAND_CONFIG.websiteUrl}/billing-software/${slug}`;

  if (cat) {
    const topCities = TOP_SEO_CITY_SLUGS.map((s) => findSeoCity(s)).filter(
      (c): c is NonNullable<typeof c> => Boolean(c)
    );
    const faqs = [
      {
        question: `How does BillBadshah help ${cat.shortName} businesses in India?`,
        answer: `${cat.description} Features include ${cat.keyFeatures.slice(0, 4).join(", ")}.`,
      },
      {
        question: `What GST & bill formats are supported for ${cat.shortName}?`,
        answer: `${cat.gstNote} (${cat.hsnSample}). Supports ${cat.billTypes.join(", ")}.`,
      },
    ];

    return (
      <div className="min-h-screen overflow-x-clip bg-[#F4F6F9] text-slate-900">
        <JsonLdScript
          data={buildSoftwareJsonLd({
            title: `${cat.name} — BillBadshah POS`,
            description: cat.description,
            url: pageUrl,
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
            { name: cat.shortName, url: pageUrl },
          ])}
        />
        <JsonLdScript data={buildFaqJsonLd(faqs)} />

        <SeoHeader />

        <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-12 text-white sm:px-6">
          <div className="mx-auto max-w-7xl space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              {cat.hsnSample}
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              {cat.headline}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-slate-300">
              {cat.description}
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Start Using {cat.shortName} <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-bold text-white hover:bg-slate-800"
              >
                <Phone className="h-4 w-4 text-emerald-400" />
                Support: {BRAND_CONFIG.supportPhone}
              </a>
            </div>
          </div>
        </section>

        <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:space-y-10 sm:px-6 sm:py-10">
          {/* Category-Specific 3D Animated PC + Mobile + POS Printer Live Demo */}
          <CategoryPos3DShowcase categorySlug={cat.slug} />

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <h2 className="text-lg font-extrabold text-slate-900">
                Key Features for {cat.shortName}
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
                {cat.keyFeatures.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
              <h2 className="text-lg font-extrabold text-slate-900">
                Bill Types &amp; Tax Structure
              </h2>
              <p className="mt-2 text-xs font-medium text-emerald-700">
                {cat.gstNote} · {cat.hsnSample}
              </p>
              <div className="mt-4 grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
                {cat.billTypes.map((bt) => (
                  <div
                    key={bt}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800"
                  >
                    {bt}
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {cat.keywords.map((kw) => (
                  <span
                    key={kw}
                    className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* City Landing Links for this Category */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-slate-900">
              {cat.shortName} Available Across Top Indian Cities
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Select your city for localized {cat.shortName.toLowerCase()} GST setup, support &amp; onboarding:
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              {topCities.map((c) => (
                <Link
                  key={c.slug}
                  href={`/billing-software/${cat.slug}/${c.slug}`}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  <MapPin className="h-3 w-3 text-emerald-600" />
                  {cat.shortName} in {c.name}
                </Link>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-extrabold text-slate-900">FAQs</h2>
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

  if (st) {
    const cities = getCitiesForState(st.slug);
    const faqs = [
      {
        question: `Does BillBadshah POS support GST billing & local shops in ${st.name}?`,
        answer: `Yes! BillBadshah supports every shop, restaurant, medical store, clinic, salon, and service provider across ${st.name} (${st.majorHubs.join(", ")}) with offline SQLite/PWA sync, mobile barcode scanning, and UPI QR.`,
      },
      {
        question: `How can businesses in ${st.name} get technical support?`,
        answer: `Call ${BRAND_CONFIG.supportPhone} or email ${BRAND_CONFIG.supportEmail} for fast onboarding across ${st.name}.`,
      },
    ];

    return (
      <div className="min-h-screen overflow-x-clip bg-[#F4F6F9] text-slate-900">
        <JsonLdScript
          data={buildSoftwareJsonLd({
            title: `BillBadshah POS — Billing Software in ${st.name}`,
            url: pageUrl,
            areaName: `${st.name}, India`,
          })}
        />
        <JsonLdScript
          data={buildBreadcrumbJsonLd([
            { name: "Home", url: BRAND_CONFIG.websiteUrl },
            {
              name: "Billing Software",
              url: `${BRAND_CONFIG.websiteUrl}/billing-software`,
            },
            { name: st.name, url: pageUrl },
          ])}
        />
        <JsonLdScript data={buildFaqJsonLd(faqs)} />

        <SeoHeader />

        <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-12 text-white sm:px-6">
          <div className="mx-auto max-w-7xl space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              {st.type} ({st.code}) · Capital: {st.capital}
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Best Billing, GST &amp; POS Software in {st.name}
            </h1>
            <p className="max-w-3xl text-sm text-slate-300">
              BillBadshah empowers merchants across {st.name} ({st.languageHint}) with fast thermal
              receipts, A4 GST tax invoices, mobile camera barcode scanning, offline billing, and
              customer Udhaar Khata.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
              >
                Open POS in {st.name} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </section>

        <main className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-slate-900">
              Cities &amp; Towns Served in {st.name}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-4">
              {cities.map((c) => (
                <Link
                  key={c.slug}
                  href={`/billing-software/${c.slug}`}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 transition hover:border-emerald-500 hover:bg-emerald-50"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-extrabold text-slate-900">
                      {c.name}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                      {c.tier}
                    </span>
                  </div>
                  <div className="mt-1 line-clamp-2 text-[11px] text-slate-600">
                    {c.businessFocus}
                  </div>
                </Link>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-slate-900">
              Choose Industry / Service Solution in {st.name}
            </h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {SEO_CATEGORIES.map((catItem) => (
                <Link
                  key={catItem.slug}
                  href={
                    cities[0]
                      ? `/billing-software/${catItem.slug}/${cities[0].slug}`
                      : `/billing-software/${catItem.slug}`
                  }
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs font-bold text-slate-800 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-800"
                >
                  {catItem.shortName} in {st.name} →
                </Link>
              ))}
            </div>
          </section>
        </main>

        <SeoFooter />
      </div>
    );
  }

  // City landing page
  const activeCity = city!;
  const stateCities = getCitiesForState(activeCity.stateSlug).filter(
    (c) => c.slug !== activeCity.slug
  );
  const cityFaqs = [
    {
      question: `Which is the best GST & POS billing software in ${activeCity.name}?`,
      answer: `BillBadshah POS is built for shops, restaurants, clinics, salons, pharmacies, and service businesses in ${activeCity.name}, ${activeCity.stateName} (${activeCity.businessFocus}) with offline support, barcode scan & direct UPI QR.`,
    },
    {
      question: `Does BillBadshah work with thermal printers and mobile barcode scanning in ${activeCity.name}?`,
      answer: `Yes! Pair any Android phone wirelessly to scan barcodes in real time, print 80mm thermal or A4 GST bills, track loose weights, and manage Udhaar Khata balances.`,
    },
  ];

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      <JsonLdScript
        data={buildSoftwareJsonLd({
          title: `Best Billing & POS Software in ${activeCity.name}, ${activeCity.stateName}`,
          url: pageUrl,
          areaName: `${activeCity.name}, ${activeCity.stateName}, India`,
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
            name: activeCity.stateName,
            url: `${BRAND_CONFIG.websiteUrl}/billing-software/${activeCity.stateSlug}`,
          },
          { name: activeCity.name, url: pageUrl },
        ])}
      />
      <JsonLdScript data={buildFaqJsonLd(cityFaqs)} />

      <SeoHeader />

      <section className="bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 px-4 py-12 text-white sm:px-6">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
            <MapPin className="h-3.5 w-3.5" />
            {activeCity.name}, {activeCity.stateName} · {activeCity.tier} Market
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
            Billing, GST &amp; Service POS Software in {activeCity.name}
          </h1>
          <p className="max-w-3xl text-sm text-slate-300">
            Tailored for {activeCity.name} businesses ({activeCity.businessFocus}). Fast thermal
            &amp; A4 GST invoicing, wireless mobile scanner, UPI QR, offline billing, and customer
            Khata reminders.
          </p>
          <div className="flex flex-wrap gap-3 pt-1">
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Start Billing in {activeCity.name} <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm font-bold text-white"
            >
              Call {BRAND_CONFIG.supportPhone}
            </a>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
        <section>
          <h2 className="text-xl font-extrabold text-slate-900">
            Industry &amp; Service POS Solutions in {activeCity.name}
          </h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SEO_CATEGORIES.map((cItem) => (
              <Link
                key={cItem.slug}
                href={`/billing-software/${cItem.slug}/${activeCity.slug}`}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-500 hover:shadow-md"
              >
                <div className="text-sm font-extrabold text-slate-900">
                  {cItem.shortName} in {activeCity.name}
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                  {cItem.tagline}
                </p>
                <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                  View Features <ArrowRight className="h-3 w-3" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {stateCities.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-extrabold text-slate-900">
              Nearby Cities in {activeCity.stateName}
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {stateCities.map((sc) => (
                <Link
                  key={sc.slug}
                  href={`/billing-software/${sc.slug}`}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-emerald-400 hover:bg-emerald-50"
                >
                  {sc.name}
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-lg font-extrabold text-slate-900">
            {activeCity.name} POS FAQs
          </h2>
          {cityFaqs.map((f) => (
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

export default async function BillingSoftwareSlugPage({ params }: PageProps) {
  const { slug } = await params;
  return <CachedSlugContent slug={slug} />;
}
