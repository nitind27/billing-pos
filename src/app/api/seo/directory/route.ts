import { NextResponse } from "next/server";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  SEO_CATEGORIES,
  SEO_CITIES,
  SEO_STATES,
} from "@/lib/seo-india";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const state = (searchParams.get("state") || "").trim().toLowerCase();

  const categories = q
    ? SEO_CATEGORIES.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.shortName.toLowerCase().includes(q) ||
          c.keywords.some((k) => k.includes(q)) ||
          c.searchAliases.some((a) => a.toLowerCase().includes(q))
      )
    : SEO_CATEGORIES;

  const states = q
    ? SEO_STATES.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.capital.toLowerCase().includes(q) ||
          s.majorHubs.some((h) => h.toLowerCase().includes(q))
      )
    : SEO_STATES;

  const cities = SEO_CITIES.filter((c) => {
    const stateOk = !state || c.stateSlug === state;
    const queryOk =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.stateName.toLowerCase().includes(q) ||
      c.businessFocus.toLowerCase().includes(q);
    return stateOk && queryOk;
  });

  return NextResponse.json(
    {
      brand: BRAND_CONFIG.appName,
      domain: BRAND_CONFIG.websiteUrl,
      supportEmail: BRAND_CONFIG.supportEmail,
      supportPhone: BRAND_CONFIG.supportPhone,
      totals: {
        categories: SEO_CATEGORIES.length,
        statesAndUTs: SEO_STATES.length,
        cities: SEO_CITIES.length,
      },
      categories: categories.map((c) => ({
        slug: c.slug,
        name: c.name,
        shortName: c.shortName,
        url: `${BRAND_CONFIG.websiteUrl}/billing-software/${c.slug}`,
      })),
      states: states.map((s) => ({
        slug: s.slug,
        name: s.name,
        type: s.type,
        url: `${BRAND_CONFIG.websiteUrl}/billing-software/${s.slug}`,
      })),
      cities: cities.map((c) => ({
        slug: c.slug,
        name: c.name,
        state: c.stateName,
        tier: c.tier,
        url: `${BRAND_CONFIG.websiteUrl}/billing-software/${c.slug}`,
      })),
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}
