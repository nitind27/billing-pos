import type { MetadataRoute } from "next";
import { cacheLife } from "next/cache";
import { BRAND_CONFIG } from "@/lib/brand";
import {
  SEO_CATEGORIES,
  SEO_CITIES,
  SEO_STATES,
  TOP_SEO_CITY_SLUGS,
} from "@/lib/seo-india";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("max");

  const baseUrl = BRAND_CONFIG.websiteUrl;
  const now = new Date("2026-12-24T00:00:00Z");
  const topSet = new Set(TOP_SEO_CITY_SLUGS);

  const entries: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/billing-software`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.95,
    },
    {
      url: `${baseUrl}/user-panel`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/inquiry`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/login`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    {
      url: `${baseUrl}/privacy-policy`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/terms-and-conditions`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
  ];

  // All 16 Industry & Service Billing Pages
  for (const cat of SEO_CATEGORIES) {
    entries.push({
      url: `${baseUrl}/billing-software/${cat.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    });
  }

  // All 36 Indian States & Union Territories
  for (const st of SEO_STATES) {
    entries.push({
      url: `${baseUrl}/billing-software/${st.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    });
  }

  // All 150+ Cities & Towns across India
  for (const city of SEO_CITIES) {
    entries.push({
      url: `${baseUrl}/billing-software/${city.slug}`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: topSet.has(city.slug) ? 0.85 : 0.75,
    });
  }

  // Category x City Long-Tail Landing Pages across all Indian cities
  for (const cat of SEO_CATEGORIES) {
    for (const city of SEO_CITIES) {
      entries.push({
        url: `${baseUrl}/billing-software/${cat.slug}/${city.slug}`,
        lastModified: now,
        changeFrequency: "weekly",
        priority: topSet.has(city.slug) ? 0.8 : 0.68,
      });
    }
  }

  return entries;
}
