import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { BrandLogo } from "@/components/BrandLogo";

interface LegalDocumentLayoutProps {
  activePage: "privacy" | "terms";
  title: string;
  subtitle: string;
  lastUpdated: string;
  children: React.ReactNode;
}

export function LegalDocumentLayout({
  activePage,
  title,
  subtitle,
  lastUpdated,
  children,
}: LegalDocumentLayoutProps) {
  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      {/* Top Public Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link href="/login">
            <BrandLogo
              sizeClass="h-9 w-9"
              showWordmark
              wordmarkSize="text-sm"
              subtitle="Billing Software & Mobile App"
            />
          </Link>

          <nav className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <Link
              href="/privacy-policy"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activePage === "privacy"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Privacy Policy
            </Link>
            <Link
              href="/terms-and-conditions"
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                activePage === "terms"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 text-slate-200 hover:bg-slate-700"
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              Terms &amp; Conditions
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 transition hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Sign In
            </Link>
          </nav>
        </div>
      </header>

      {/* Main Legal Card */}
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-6 py-7 text-white sm:px-8">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
              Google Play &amp; Web Legal Compliance
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">{subtitle}</p>
            <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span>Last Updated: {lastUpdated}</span>
              <span>App Package: com.billinpos.scanner.billin_pos_scanner</span>
              <span>
                Website:{" "}
                <a
                  href={BRAND_CONFIG.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-300 underline"
                >
                  {BRAND_CONFIG.websiteLabel}
                </a>
              </span>
              <span>
                Support:{" "}
                <a
                  href={`mailto:${BRAND_CONFIG.supportEmail}`}
                  className="text-emerald-300 underline"
                >
                  {BRAND_CONFIG.supportEmail}
                </a>
              </span>
              <span>
                Helpline:{" "}
                <a
                  href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                  className="text-emerald-300 underline"
                >
                  {BRAND_CONFIG.supportPhone}
                </a>
              </span>
            </div>
          </div>

          <div className="space-y-7 px-6 py-7 text-sm leading-relaxed text-slate-700 sm:px-8">
            {children}
          </div>
        </div>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 px-2 text-xs text-slate-500">
          <span>
            &copy; 2026 {BRAND_CONFIG.appName} &middot;{" "}
            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="hover:text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.supportEmail}
            </a>{" "}
            &middot;{" "}
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="hover:text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.supportPhone}
            </a>
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={BRAND_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-700 hover:underline"
            >
              {BRAND_CONFIG.websiteLabel}
            </a>
            <Link href="/privacy-policy" className="hover:text-emerald-700 hover:underline">
              Privacy Policy
            </Link>
            <Link href="/terms-and-conditions" className="hover:text-emerald-700 hover:underline">
              Terms &amp; Conditions
            </Link>
            <Link href="/login" className="hover:text-emerald-700 hover:underline">
              Login
            </Link>
          </div>
        </footer>
      </main>
    </div>
  );
}
