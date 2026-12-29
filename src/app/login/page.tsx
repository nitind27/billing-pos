"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { BrandLogo } from "@/components/BrandLogo";

const REMEMBER_EMAIL_KEY = "bb_remember_email";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function launchDemoShowcase(verticalCode = "ALL_PANELS") {
    setError(null);
    setDemoLoading(verticalCode);
    try {
      const res = await fetch("/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ verticalCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not launch demo showcase.");
        return;
      }
      router.push(data.redirectTo || "/pos");
      router.refresh();
    } catch {
      setError("Network error starting demo. Please try again.");
    } finally {
      setDemoLoading(null);
    }
  }

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(REMEMBER_EMAIL_KEY);
      if (saved) {
        setEmail(saved);
        setRememberMe(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, rememberMe }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed.");
        return;
      }
      try {
        if (rememberMe) {
          window.localStorage.setItem(
            REMEMBER_EMAIL_KEY,
            email.trim().toLowerCase()
          );
        } else {
          window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // ignore storage errors
      }
      router.push(data.redirectTo || "/pos");
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col lg:flex-row">
      {/* Left Brand Showcase */}
      <div className="relative flex flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950 px-8 py-10 text-white lg:w-5/12 lg:px-12 lg:py-14">
        <BrandLogo
          sizeClass="h-12 w-12"
          showWordmark
          wordmarkSize="text-2xl"
          subtitle="Multi-Category Retail Billing Software · billbadshah.in"
        />

        <div className="my-10 space-y-6">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Built for Clothing Retail · PWA Ready
          </div>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Fast, keyboard-first billing &amp; barcode POS.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-300">
            Launch dedicated billing counters for Clothing Retail, Grocery, or
            General stores from one Super Admin console. Scan tags with mobile
            camera or USB scanners and print GST + UPI QR bills in seconds.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2 max-w-md text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="font-semibold text-white">80mm &amp; A4 Bills</div>
              <div className="mt-0.5 text-slate-400">
                Thermal + GST invoice with dynamic UPI QR
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <div className="font-semibold text-white">Hang-Tag Barcodes</div>
              <div className="mt-0.5 text-slate-400">
                Generate, print &amp; scan on mobile camera
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1 text-xs text-slate-400">
          <div>
            Customer Support:{" "}
            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="text-emerald-300 hover:underline"
            >
              {BRAND_CONFIG.supportEmail}
            </a>{" "}
            &middot;{" "}
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="text-emerald-300 hover:underline"
            >
              {BRAND_CONFIG.supportPhone}
            </a>
          </div>
          <div className="text-slate-500">
            <a
              href={BRAND_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-300 hover:underline"
            >
              {BRAND_CONFIG.websiteUrl}
            </a>{" "}
            &middot; JWT Secured &middot; Installable Desktop &amp; Mobile PWA
          </div>
        </div>
      </div>

      {/* Right Simple Login Card */}
      <div className="flex flex-1 items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 shadow-xl shadow-slate-200/60 sm:p-9">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Store Billing Sign In
            </div>
            <h2 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Sign in with your registered store email and password to open billing.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@yourstore.in"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-4 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type={showPass ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password visibility"
                >
                  {showPass ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-emerald-600 cursor-pointer"
                />
                <span>Remember me (stay signed in for 30 days)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={loading || Boolean(demoLoading)}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
            >
              {loading ? "Signing in..." : "Sign In to Software"}
            </button>
          </form>

          {/* 1-Click Client Presentation Demo Box */}
          <div className="mt-5 rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 to-emerald-50/70 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-slate-900">
                Live Client Presentation Demo
              </span>
              <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800">
                All Verticals Ready
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-600">
              Demo Login: <code className="font-bold text-slate-900">demo@billbadshah.in</code>{" "}
              / <code className="font-bold text-slate-900">Demo@1234</code>
            </p>
            <button
              type="button"
              disabled={Boolean(demoLoading)}
              onClick={() => void launchDemoShowcase("ALL_PANELS")}
              className="w-full rounded-xl bg-slate-950 py-2 text-xs font-extrabold text-emerald-300 transition hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              {demoLoading === "ALL_PANELS"
                ? "Preparing All Demo Panels..."
                : "1-Click Launch Demo (All Modules Unlocked)"}
            </button>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {[
                { code: "GROCERY", label: "Grocery" },
                { code: "CLOTH_RETAIL", label: "Clothing" },
                { code: "RESTAURANT_CAFE", label: "Restaurant KOT" },
                { code: "MEDICAL_PHARMA", label: "Medical" },
                { code: "ELECTRONICS", label: "Electronics" },
                { code: "SALON_SPA", label: "Salon" },
              ].map((v) => (
                <button
                  key={v.code}
                  type="button"
                  disabled={Boolean(demoLoading)}
                  onClick={() => void launchDemoShowcase(v.code)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[10.5px] font-bold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                >
                  {demoLoading === v.code ? "Opening..." : v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 space-y-2 text-center text-xs text-slate-500">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="font-medium hover:text-emerald-700 hover:underline"
              >
                Home
              </Link>
              <span>&middot;</span>
              <Link
                href="/user-panel"
                className="font-semibold text-indigo-700 hover:underline"
              >
                Customer User Panel
              </Link>
              <span>&middot;</span>
              <Link
                href="/privacy-policy"
                className="font-medium hover:text-emerald-700 hover:underline"
              >
                Privacy Policy
              </Link>
              <span>&middot;</span>
              <Link
                href="/terms-and-conditions"
                className="font-medium hover:text-emerald-700 hover:underline"
              >
                Terms &amp; Conditions
              </Link>
              <span>&middot;</span>
              <a
                href={BRAND_CONFIG.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium hover:text-emerald-700 hover:underline"
              >
                {BRAND_CONFIG.websiteLabel}
              </a>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-500">
              <span>Support:</span>
              <a
                href={`mailto:${BRAND_CONFIG.supportEmail}`}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {BRAND_CONFIG.supportEmail}
              </a>
              <span>&middot;</span>
              <a
                href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {BRAND_CONFIG.supportPhone}
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
