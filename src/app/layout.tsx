import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { PwaRegistrar } from "@/components/PwaRegistrar";
import { MaintenanceGate } from "@/components/MaintenanceGate";
import { PageAnalyticsTracker } from "@/components/PageAnalyticsTracker";
import { BRAND_CONFIG } from "@/lib/brand";
import { GLOBAL_INDIA_SEO_KEYWORDS } from "@/lib/seo-india";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(BRAND_CONFIG.websiteUrl),
  title: {
    default: "BillBadshah POS — Best GST Billing, Barcode & Service POS Software India",
    template: "%s | BillBadshah POS",
  },
  description:
    "India's fast all-in-one GST billing, barcode scanner, offline POS, restaurant KOT, kirana loose-weight, medical expiry & service billing software across all Indian states and cities at billbadshah.in.",
  applicationName: BRAND_CONFIG.appName,
  keywords: GLOBAL_INDIA_SEO_KEYWORDS,
  authors: [{ name: BRAND_CONFIG.name, url: BRAND_CONFIG.websiteUrl }],
  creator: BRAND_CONFIG.name,
  publisher: BRAND_CONFIG.name,
  category: "Business Software",
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: BRAND_CONFIG.websiteUrl,
    siteName: BRAND_CONFIG.appName,
    title: "BillBadshah POS — Pan-India GST Billing, Barcode & Service Software",
    description:
      "Fast POS & GST billing software for Retail, Kirana, Clothing, Restaurant KOT, Medical, Salon, Clinic, Repair & All Services across India.",
  },
  twitter: {
    card: "summary_large_image",
    title: "BillBadshah POS — All-India Billing & POS Software",
    description:
      "GST billing, mobile camera barcode scanner, UPI QR, Khata ledger & offline POS for every city in India.",
  },
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: BRAND_CONFIG.appName,
  },
};

export const viewport: Viewport = {
  themeColor: "#0f172a",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en-IN"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F4F6F9] text-slate-900">
        <Suspense fallback={null}>
          <MaintenanceGate />
        </Suspense>
        {children}
        <Suspense fallback={null}>
          <PageAnalyticsTracker />
        </Suspense>
        <PwaRegistrar />
      </body>
    </html>
  );
}
