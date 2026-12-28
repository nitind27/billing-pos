"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Download,
  LayoutDashboard,
  LogOut,
  Phone,
  Printer,
  Users,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { DesktopDownloadTrigger } from "@/components/DesktopSetupDownload";
import { WhatsAppIcon } from "@/components/FloatingWhatsAppButton";

type SessionState =
  | { authenticated: false; kind: null; user: null }
  | {
      authenticated: true;
      kind: "STAFF";
      user: {
        name: string;
        email: string;
        role: string;
        targetUrl: string;
        hasActiveStore: boolean;
      };
    }
  | {
      authenticated: true;
      kind: "CUSTOMER";
      user: {
        name: string;
        phone: string;
        targetUrl: string;
      };
    };

let sharedSessionPromise: Promise<SessionState> | null = null;

function fetchLandingSession(force = false): Promise<SessionState> {
  if (!sharedSessionPromise || force) {
    sharedSessionPromise = fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { authenticated: false, kind: null, user: null }))
      .catch(() => ({ authenticated: false, kind: null, user: null }));
  }
  return sharedSessionPromise;
}

export function LandingAuthButtons({
  variant,
  align = "left",
}: {
  variant: "header" | "hero";
  align?: "left" | "center";
}) {
  const router = useRouter();
  const [session, setSession] = useState<SessionState | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    fetchLandingSession().then((data) => {
      if (active) setSession(data);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleSignOut() {
    setLoggingOut(true);
    try {
      try {
        navigator.serviceWorker?.controller?.postMessage({
          type: "CLEAR_POS_CACHE",
        });
      } catch {
        // Ignore SW errors
      }
      await fetch("/api/auth/logout", { method: "POST" });
      sharedSessionPromise = null;
      setSession({ authenticated: false, kind: null, user: null });
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const isStaff = session?.authenticated && session.kind === "STAFF";
  const isCustomer = session?.authenticated && session.kind === "CUSTOMER";

  if (variant === "header") {
    if (isStaff) {
      const label =
        session.user.role === "SUPER_ADMIN" && !session.user.hasActiveStore
          ? "Admin Console"
          : "Open Store POS";
      return (
        <div className="flex items-center gap-1.5">
          <Link
            href={session.user.targetUrl}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            {label}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={loggingOut}
            title={`Signed in as ${session.user.name} — Sign Out`}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white cursor-pointer disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      );
    }

    if (isCustomer) {
      return (
        <div className="flex items-center gap-1.5">
          <Link
            href="/user-panel"
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-500"
          >
            <Users className="h-3.5 w-3.5" />
            My Panel ({session.user.name.split(" ")[0]})
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
          >
            Store Sign In
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      );
    }

    return (
      <Link
        href="/login"
        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-500"
      >
        Open Software / Sign In
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    );
  }

  const isCentered = align === "center";

  // Hero primary action bar
  return (
    <div className={`space-y-3 ${isCentered ? "flex flex-col items-center" : ""}`}>
      {isStaff && (
        <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-200">
          <span>
            Signed in as <strong className="text-white">{session.user.name}</strong>
          </span>
          <span className="text-emerald-400/60">&middot;</span>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={loggingOut}
            className="font-semibold text-emerald-300 underline-offset-2 hover:underline cursor-pointer"
          >
            {loggingOut ? "Signing out..." : "Switch / Sign Out"}
          </button>
        </div>
      )}

      <div
        className={`flex flex-wrap items-center gap-2.5 ${
          isCentered ? "justify-center" : ""
        }`}
      >
        {isStaff ? (
          <>
            <Link
              href={session.user.targetUrl}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
            >
              <LayoutDashboard className="h-4 w-4" />
              {session.user.role === "SUPER_ADMIN" && !session.user.hasActiveStore
                ? "Open Admin Console"
                : "Go to Store POS"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            {session.user.role === "SUPER_ADMIN" && session.user.hasActiveStore && (
              <Link
                href="/admin"
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3.5 text-sm font-extrabold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                Admin Console
              </Link>
            )}
          </>
        ) : (
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
          >
            Start Free Trial Now
            <ArrowRight className="h-4 w-4" />
          </Link>
        )}

        <DesktopDownloadTrigger variant="hero" />

        <a
          href={BRAND_CONFIG.playStoreUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3.5 text-sm font-extrabold text-white transition hover:border-emerald-400/60 hover:bg-white/10"
        >
          <Download className="h-4 w-4 text-emerald-400" />
          Get Android App
        </a>
      </div>

      <div
        className={`flex flex-wrap items-center gap-2 ${
          isCentered ? "justify-center" : ""
        }`}
      >
        <a
          href={BRAND_CONFIG.whatsappDemoUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#25D366]/40 bg-[#25D366]/10 px-3 py-2 text-xs font-bold text-emerald-200 transition hover:bg-[#25D366]/20"
        >
          <WhatsAppIcon className="h-3.5 w-3.5 text-[#25D366]" />
          Book Live WhatsApp Demo
        </a>

        <Link
          href="/user-panel"
          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 text-xs font-bold text-indigo-100 transition hover:bg-indigo-500/25"
        >
          <Users className="h-3.5 w-3.5 text-indigo-300" />
          {isCustomer
            ? `My User Panel (${session.user.name.split(" ")[0]})`
            : "Customer / User Panel"}
        </Link>

        <a
          href="#inquiry"
          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/20"
        >
          <Printer className="h-3.5 w-3.5" />
          POS Machine &amp; Printer Quote
        </a>
      </div>
    </div>
  );
}
