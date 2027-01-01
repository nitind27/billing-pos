"use client";

import { useState } from "react";
import Link from "next/link";
import { Menu, Phone, X } from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { LandingAuthButtons } from "@/components/LandingAuthButtons";

export function SeoMobileNavMenu() {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center gap-1.5 md:hidden">
      <div className="shrink-0">
        <LandingAuthButtons variant="header" />
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={open ? "Close menu" : "Open menu"}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 cursor-pointer"
      >
        {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
      </button>

      {open && (
        <div className="fixed inset-x-0 top-[53px] z-50 border-b border-slate-800 bg-slate-950/98 px-4 py-4 shadow-2xl backdrop-blur">
          <div className="mx-auto flex max-w-md flex-col gap-2 text-xs font-bold">
            <Link
              href="/billing-software"
              onClick={() => setOpen(false)}
              className="rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-slate-200 hover:bg-slate-800"
            >
              All 16+ Categories &amp; Indian Cities
            </Link>
            <Link
              href="/user-panel"
              onClick={() => setOpen(false)}
              className="rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2.5 text-indigo-200 hover:bg-indigo-500/25"
            >
              Customer User Panel
            </Link>
            <Link
              href="/inquiry"
              onClick={() => setOpen(false)}
              className="rounded-xl border border-amber-500/40 bg-amber-500/15 px-3.5 py-2.5 text-amber-200 hover:bg-amber-500/25"
            >
              POS Hardware &amp; Software Inquiry
            </Link>
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-emerald-300"
            >
              <Phone className="h-3.5 w-3.5" />
              Helpline: {BRAND_CONFIG.supportPhone}
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
