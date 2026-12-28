"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Barcode,
  CheckCircle2,
  ChefHat,
  Mic,
  QrCode,
  ReceiptText,
  Smartphone,
  Store,
  UserCheck,
  Wallet,
  WifiOff,
} from "lucide-react";

type ShowcaseTab = "POS" | "SCANNER" | "USER_PANEL" | "KOT_SERVICE";

export function LandingInteractiveShowcase() {
  const [tab, setTab] = useState<ShowcaseTab>("POS");

  return (
    <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-4 shadow-[0_24px_80px_-15px_rgba(16,185,129,0.22)] ring-1 ring-white/5 backdrop-blur-md sm:p-5">
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-950 p-1.5 text-[11px] font-bold sm:grid-cols-4">
        {(
          [
            { id: "POS", label: "Store POS" },
            { id: "SCANNER", label: "Scan & Voice" },
            { id: "USER_PANEL", label: "User Panel" },
            { id: "KOT_SERVICE", label: "KOT & Service" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-2 py-2 transition cursor-pointer ${
              tab === item.id
                ? "bg-emerald-500 text-slate-950 shadow-sm"
                : "text-slate-300 hover:bg-slate-800 hover:text-white"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "POS" && (
        <div className="mt-4 space-y-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-extrabold text-emerald-400">
                COUNTER #1 · LIVE GST BILL
              </div>
              <div className="text-sm font-bold text-white">
                Superfast Retail &amp; Loose Weight Checkout
              </div>
            </div>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
              Offline Ready
            </span>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
            <div className="flex justify-between text-slate-200">
              <span>1. Refined Sugar (₹20 loose · 444g)</span>
              <span className="font-bold text-emerald-300">₹20.00</span>
            </div>
            <div className="flex justify-between text-slate-200">
              <span>2. Basmati Rice 5kg Pack (MRP ₹520)</span>
              <span className="font-bold text-emerald-300">₹475.00</span>
            </div>
            <div className="flex justify-between border-t border-slate-800 pt-2 text-[11px] text-amber-300">
              <span>Customer Saved ₹45 on MRP</span>
              <span className="font-extrabold text-white">Total: ₹495.00</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold">
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2 text-slate-200">
              <QrCode className="h-3.5 w-3.5 text-emerald-400" />
              UPI QR Ready
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2 text-slate-200">
              <WifiOff className="h-3.5 w-3.5 text-emerald-400" />
              SQLite Sync
            </div>
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-2.5 py-2 text-slate-200">
              <ReceiptText className="h-3.5 w-3.5 text-emerald-400" />
              80mm &amp; A4
            </div>
          </div>
        </div>
      )}

      {tab === "SCANNER" && (
        <div className="mt-4 space-y-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
          <div className="text-xs font-extrabold text-emerald-400">
            MOBILE CAMERA + VOICE BILLING
          </div>
          <div className="text-sm font-bold text-white">
            Pair Any Phone Wirelessly — Zero Hardware Cost
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
              <Barcode className="h-4 w-4 text-emerald-400" />
              <div className="mt-1.5 font-bold text-white">
                Instant Camera Barcode
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Scan on phone → item adds instantly in PC cart without reload.
              </div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-3 text-xs">
              <Mic className="h-4 w-4 text-amber-400" />
              <div className="mt-1.5 font-bold text-white">
                Smart Voice Billing
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400">
                Say &ldquo;Basmati Rice 5 kg ₹450 + 5% GST&rdquo; &rarr; auto calculates!
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === "USER_PANEL" && (
        <div className="mt-4 space-y-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-extrabold text-emerald-400">
                LIVE CUSTOMER / USER PANEL
              </div>
              <div className="text-sm font-bold text-white">
                Shop, Track Orders, View Bills &amp; Khata Points
              </div>
            </div>
            <Link
              href="/user-panel"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 hover:bg-emerald-400"
            >
              Open <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5">
              <Store className="mx-auto h-4 w-4 text-emerald-400" />
              <div className="mt-1 font-bold text-white">All Stores</div>
              <div className="text-[10px] text-slate-400">Order online</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5">
              <ReceiptText className="mx-auto h-4 w-4 text-indigo-400" />
              <div className="mt-1 font-bold text-white">Digital Bills</div>
              <div className="text-[10px] text-slate-400">Print / PDF</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900 p-2.5">
              <Wallet className="mx-auto h-4 w-4 text-amber-400" />
              <div className="mt-1 font-bold text-white">Khata &amp; Pts</div>
              <div className="text-[10px] text-slate-400">Pay via UPI</div>
            </div>
          </div>
        </div>
      )}

      {tab === "KOT_SERVICE" && (
        <div className="mt-4 space-y-3 rounded-2xl border border-slate-800 bg-slate-950/90 p-4">
          <div className="text-xs font-extrabold text-emerald-400">
            RESTAURANT KOT + ALL-SERVICE MODE
          </div>
          <div className="text-sm font-bold text-white">
            Adaptive UI Configured by Super Admin Per Business Type
          </div>
          <div className="space-y-2 text-xs text-slate-300">
            <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2">
              <ChefHat className="h-4 w-4 text-amber-400" />
              <span>Cafe &amp; Restaurant: Table Floor, KDS Kitchen, Swiggy/Zomato Queue</span>
            </div>
            <div className="flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-2">
              <UserCheck className="h-4 w-4 text-emerald-400" />
              <span>Salon, Clinic &amp; Garage: Clean Service Bills, Job Bays &amp; Due Alerts</span>
            </div>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1 text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          Works on PC, Tablet &amp; Android App
        </span>
        <span className="inline-flex items-center gap-1">
          <Smartphone className="h-3.5 w-3.5 text-slate-400" />
          Direct UPI QR + Auto Print
        </span>
      </div>
    </div>
  );
}
