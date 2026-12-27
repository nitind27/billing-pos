import type { MetadataRoute } from "next";
import { BRAND_CONFIG } from "@/lib/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/user-panel",
          "/inquiry",
          "/billing-software",
          "/billing-software/",
          "/login",
          "/privacy",
          "/privacy-policy",
          "/terms",
          "/terms-and-conditions",
        ],
        disallow: ["/api/", "/pos/", "/admin/"],
      },
    ],
    sitemap: `${BRAND_CONFIG.websiteUrl}/sitemap.xml`,
    host: BRAND_CONFIG.websiteUrl,
  };
}
