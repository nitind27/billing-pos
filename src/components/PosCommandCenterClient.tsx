"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Bell,
  BookOpen,
  Calculator,
  ChefHat,
  Clock,
  CreditCard,
  FileSpreadsheet,
  FlaskConical,
  Gift,
  Globe,
  Mic,
  Package,
  QrCode,
  ReceiptText,
  Settings,
  ShoppingCart,
  Sparkles,
  Store,
  TrendingUp,
  UserCircle2,
  Users,
  UtensilsCrossed,
  Wallet,
} from "lucide-react";
import type {
  BusinessCategoryDTO,
  DiningTableDTO,
  InvoiceDTO,
  KitchenOrderDTO,
  ProductDTO,
  StoreDTO,
  StoreReminderDTO,
} from "@/types/pos";
import {
  getVerticalTerminology,
  resolveStoreCategoryMeta,
} from "@/lib/categories";
import { formatDateTime, formatINR } from "@/lib/format";
import { useOfflineSync } from "@/components/OfflineSyncProvider";
import { ProductThumb } from "@/components/ProductThumb";

interface PosCommandCenterClientProps {
  store: StoreDTO;
  businessCategories?: BusinessCategoryDTO[];
  userRole: string;
  userName: string;
  pendingReminders?: StoreReminderDTO[];
  planDaysLeft?: number | null;
  summary: {
    todaySales: number;
    todayBills: number;
    todayTax: number;
    totalReceivableDue: number;
    cashTotal: number;
    upiTotal: number;
    cardTotal: number;
    netCashInDrawer: number;
    totalProducts: number;
    lowStockCount: number;
    expiredCount: number;
    expiringSoonCount: number;
    deadStockCount: number;
  };
  lowStockProducts: ProductDTO[];
  recentInvoices: InvoiceDTO[];
}

export function PosCommandCenterClient({
  store,
  businessCategories,
  userRole,
  userName,
  pendingReminders = [],
  planDaysLeft = null,
  summary: initialSummary,
  lowStockProducts: initialLowStock,
  recentInvoices: initialRecent,
}: PosCommandCenterClientProps) {
  const offlineSync = useOfflineSync();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  const feat = catMeta.features;
  const term = getVerticalTerminology(catMeta);
  const isHospitality =
    catMeta.code === "RESTAURANT_CAFE" ||
    catMeta.code === "HOTEL_RESORT" ||
    (feat.enableTablesKot && !feat.hasLooseWeight && catMeta.code !== "GENERAL");
  const canManage =
    userRole === "SUPER_ADMIN" ||
    userRole === "STORE_OWNER" ||
    userRole === "MANAGER";

  const [liveTables, setLiveTables] = useState<DiningTableDTO[]>([]);
  const [liveKots, setLiveKots] = useState<KitchenOrderDTO[]>([]);
  const [custSearch, setCustSearch] = useState("");
  const [settlingKotId, setSettlingKotId] = useState<string | null>(null);
  const [paidBanner, setPaidBanner] = useState<string | null>(null);
  const [paidCounterHistory, setPaidCounterHistory] = useState<
    Array<{
      invoiceNo: string;
      customerName: string;
      tableName: string;
      paymentMode: string;
      total: number;
    }>
  >([]);

  async function settleDashboardKot(
    table: DiningTableDTO,
    kot: KitchenOrderDTO,
    mode: "CASH" | "UPI" | "CARD"
  ) {
    setSettlingKotId(kot.id);
    try {
      const res = await fetch("/api/pos/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          docType: "TAX_INVOICE",
          orderType: "DINE_IN",
          tableId: table.id,
          tableName: table.tableName,
          kotId: kot.id,
          kotNo: kot.kotNo,
          customerName: kot.customerName || `Table ${table.tableName}`,
          customerPhone: kot.customerPhone,
          paymentMode: mode,
          cashPaid: mode === "CASH" ? kot.totalAmount : 0,
          upiPaid: mode === "UPI" ? kot.totalAmount : 0,
          cardPaid: mode === "CARD" ? kot.totalAmount : 0,
          items: kot.items.map((it) => ({
            productId: it.productId,
            productName: it.productName,
            unit: it.unit,
            unitPrice: it.unitPrice,
            gstRate: it.gstRate,
            qty: it.qty,
            discountPct: 0,
          })),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const custLabel = kot.customerName || `Table ${table.tableName}`;
        const invNo = data.invoice?.invoiceNo || "PAID";
        setPaidBanner(
          `✓ Payment Done (${mode}): ${custLabel} -> Final Bill ${invNo} (${formatINR(kot.totalAmount)})`
        );
        setPaidCounterHistory((prev) => [
          {
            invoiceNo: invNo,
            customerName: custLabel,
            tableName: table.tableName,
            paymentMode: mode,
            total: kot.totalAmount,
          },
          ...prev.slice(0, 8),
        ]);
        const [tRes, kRes] = await Promise.all([
          fetch("/api/pos/tables", { cache: "no-store" }),
          fetch("/api/pos/kots", { cache: "no-store" }),
        ]);
        if (tRes.ok) {
          const td = await tRes.json();
          if (Array.isArray(td.tables)) setLiveTables(td.tables);
        }
        if (kRes.ok) {
          const kd = await kRes.json();
          if (Array.isArray(kd.orders)) setLiveKots(kd.orders);
        }
      }
    } finally {
      setSettlingKotId(null);
    }
  }

  useEffect(() => {
    if (!feat.enableTablesKot && !feat.enableKdsKitchen) return;
    let active = true;
    const pullLiveHospitality = async () => {
      try {
        const [tRes, kRes] = await Promise.all([
          feat.enableTablesKot ? fetch("/api/pos/tables", { cache: "no-store" }) : Promise.resolve(null),
          fetch("/api/pos/kots", { cache: "no-store" }),
        ]);
        if (!active) return;
        if (tRes && tRes.ok) {
          const td = await tRes.json();
          if (Array.isArray(td.tables)) setLiveTables(td.tables);
        }
        if (kRes.ok) {
          const kd = await kRes.json();
          if (Array.isArray(kd.orders)) setLiveKots(kd.orders);
        }
      } catch {
        // silent background refresh
      }
    };
    void pullLiveHospitality();
    const timer = setInterval(() => void pullLiveHospitality(), 4000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [feat.enableTablesKot, feat.enableKdsKitchen]);

  const occupiedTables = useMemo(() => {
    const openKots = liveKots.filter((k) => k.status !== "CANCELLED" && !k.invoiceId);
    return liveTables
      .map((t) => {
        const byId = new Map<string, KitchenOrderDTO>();
        const existing = t.activeKots && t.activeKots.length > 0 ? t.activeKots : t.activeKot ? [t.activeKot] : [];
        for (const k of existing) {
          if (k.status !== "CANCELLED" && !k.invoiceId) byId.set(k.id, k);
        }
        const tLower = t.tableName.trim().toLowerCase();
        for (const k of openKots) {
          if (
            k.tableId === t.id ||
            (k.tableName && k.tableName.trim().toLowerCase() === tLower) ||
            k.id === t.currentKotId
          ) {
            byId.set(k.id, k);
          }
        }
        const merged = Array.from(byId.values()).sort((a, b) =>
          a.createdAt.localeCompare(b.createdAt)
        );
        return {
          ...t,
          status: merged.length > 0 ? ("OCCUPIED" as const) : t.status,
          activeKot: merged[0] ?? null,
          activeKots: merged,
        };
      })
      .filter((t) => t.status !== "VACANT" || t.activeKots.length > 0);
  }, [liveTables, liveKots]);
  const activeKitchenQueue = useMemo(
    () => liveKots.filter((k) => k.status === "PREPARING" || k.status === "READY"),
    [liveKots]
  );

  const { summary, lowStockProducts, recentInvoices } = useMemo(() => {
    const snap = offlineSync?.snapshot;
    if (!snap || offlineSync?.online) {
      return {
        summary: initialSummary,
        lowStockProducts: initialLowStock,
        recentInvoices: initialRecent,
      };
    }

    const today = new Date();
    const isToday = (iso: string) => {
      const d = new Date(iso);
      return (
        d.getFullYear() === today.getFullYear() &&
        d.getMonth() === today.getMonth() &&
        d.getDate() === today.getDate()
      );
    };

    const todayPaid = snap.invoices.filter(
      (i) => i.status === "PAID" && i.docType !== "ESTIMATE" && isToday(i.createdAt)
    );
    let sales = 0;
    let tax = 0;
    let cash = 0;
    let upi = 0;
    let card = 0;
    for (const inv of todayPaid) {
      sales += inv.grandTotal;
      tax += inv.taxAmount;
      cash += inv.cashPaid;
      upi += inv.upiPaid;
      card += inv.cardPaid;
    }

    const activeProds = snap.products.filter((p) => p.isActive);
    const low = activeProds.filter((p) => p.stockQty <= p.lowStockAt);

    return {
      summary: {
        ...initialSummary,
        todaySales: sales,
        todayBills: todayPaid.length,
        todayTax: tax,
        cashTotal: cash,
        upiTotal: upi,
        cardTotal: card,
        totalProducts: activeProds.length,
        lowStockCount: low.length,
        totalReceivableDue: snap.customers.reduce((s, c) => s + c.balanceDue, 0),
      },
      lowStockProducts: low.slice(0, 6),
      recentInvoices: snap.invoices.slice(0, 6),
    };
  }, [offlineSync?.online, offlineSync?.snapshot, initialSummary, initialLowStock, initialRecent]);

  const totalAlertFlags =
    summary.lowStockCount +
    summary.expiredCount +
    summary.expiringSoonCount +
    summary.deadStockCount;

  const workflowStages = [
    {
      stage: "STAGE 1 · SELL & COUNTER BILLING",
      accent: "border-emerald-200 bg-emerald-50/40",
      badge: "bg-emerald-600",
      cards: [
        {
          href: "/pos/billing",
          title: `Open ${term.posBillNavLabel}`,
          desc: "Barcode / quick scan, cart checkout, UPI QR, split & print",
          icon: Calculator,
          color: "bg-emerald-600 text-white",
        },
        ...(feat.enableVoiceBilling
          ? [
              {
                href: "/pos/billing?voice=1",
                title: "Voice & Loose Bill",
                desc: 'Speak "chaval 5 kg 10 rs aur 5% gst" — auto calculates',
                icon: Mic,
                color: "bg-indigo-600 text-white",
              },
            ]
          : []),
        {
          href: "/pos/invoices",
          title: feat.enableReturnExchange
            ? `${term.billsNavLabel} & Returns`
            : term.billsNavLabel,
          desc: feat.enableReturnExchange
            ? "Tax invoices, quotations, 1-click convert & exchange"
            : "Tax invoices, KOT bills & 80mm / A4 reprint",
          icon: ReceiptText,
          color: "bg-slate-800 text-white",
        },
      ],
    },
    {
      stage: `STAGE 2 · ${term.catalogNavLabel.toUpperCase()} & STOCK`,
      accent: "border-sky-200 bg-sky-50/40",
      badge: "bg-sky-600",
      cards: [
        {
          href: "/pos/products",
          title: feat.enableBarcodeTags
            ? `${term.catalogNavLabel} & Barcodes`
            : term.catalogNavLabel,
          desc: `${summary.totalProducts} active items · Auto image & ${
            feat.enableBarcodeTags ? "CSV export" : "GST setup"
          }`,
          icon: Package,
          color: "bg-sky-600 text-white",
        },
        ...(canManage && feat.enablePurchases
          ? [
              {
                href: "/pos/purchases",
                title: "Purchases & Inward",
                desc: "Supplier bills auto-add stock & cost price",
                icon: ShoppingCart,
                color: "bg-cyan-700 text-white",
              },
            ]
          : []),
        ...(term.showStockAlerts
          ? [
              {
                href: "/pos/alerts",
                title: "Smart Inventory Alerts",
                desc: `${summary.lowStockCount} low stock · ${summary.expiredCount + summary.expiringSoonCount} expiry · ${summary.deadStockCount} unsold`,
                icon: AlertTriangle,
                color: "bg-amber-600 text-white",
              },
            ]
          : []),
      ],
    },
    {
      stage: "STAGE 3 · ACCOUNTS, GST & BRANDING",
      accent: "border-violet-200 bg-violet-50/40",
      badge: "bg-violet-600",
      cards: [
        ...(feat.enableExpenses
          ? [
              {
                href: "/pos/expenses",
                title: "Cashbook & Expenses",
                desc: `Drawer Cash: ${formatINR(summary.netCashInDrawer)}`,
                icon: Wallet,
                color: "bg-teal-600 text-white",
              },
            ]
          : []),
        ...(feat.enableCreditLedger
          ? [
              {
                href: "/pos/ledger",
                title: "Fixed Parties & Udhaar",
                desc: `Receivable Due: ${formatINR(summary.totalReceivableDue)}`,
                icon: BookOpen,
                color: "bg-orange-600 text-white",
              },
            ]
          : []),
        {
          href: "/pos/reports",
          title: "GSTR-1 & Net Profit",
          desc: "Tax slabs (0/5/12/18/28%), B2B/B2C & P&L",
          icon: FileSpreadsheet,
          color: "bg-violet-600 text-white",
        },
        {
          href: "/pos/reminders",
          title: "Reminders & Notices",
          desc: `${pendingReminders.length} pending follow-ups, Udhaar & Admin alerts`,
          icon: Bell,
          color: "bg-indigo-600 text-white",
        },
        {
          href: "/pos/profile",
          title: "My Profile & Bill Logo",
          desc: "Logo, tagline, signature, invoice prefix",
          icon: UserCircle2,
          color: "bg-slate-700 text-white",
        },
        ...(canManage
          ? [
              {
                href: "/pos/staff",
                title: "Staff & Scanner Pairs",
                desc: "Cashiers, scanner staff & mobile pairing",
                icon: Users,
                color: "bg-pink-600 text-white",
              },
              {
                href: "/pos/settings",
                title: "Store & UPI Settings",
                desc: "Personal UPI QR, GST inclusive/exclusive",
                icon: Settings,
                color: "bg-slate-900 text-white",
              },
            ]
          : []),
      ],
    },
    {
      stage: `STAGE 4 · ${catMeta.shortLabel.toUpperCase()} SERVICE, CRM & SHIFT`,
      accent: "border-orange-200 bg-orange-50/40",
      badge: "bg-orange-600",
      cards: [
        ...(feat.enableTablesKot
          ? [
              {
                href: "/pos/tables",
                title: term.tablesStageTitle,
                desc: term.tablesStageDesc,
                icon: UtensilsCrossed,
                color: "bg-orange-600 text-white",
              },
            ]
          : []),
        ...(feat.enableKdsKitchen
          ? [
              {
                href: "/pos/kitchen",
                title: term.kdsStageTitle,
                desc: term.kdsStageDesc,
                icon: ChefHat,
                color: "bg-rose-600 text-white",
              },
            ]
          : []),
        ...(feat.enableOnlineOrders
          ? [
              {
                href: "/pos/orders",
                title: term.ordersStageTitle,
                desc: term.ordersStageDesc,
                icon: Globe,
                color: "bg-amber-600 text-white",
              },
            ]
          : []),
        ...(canManage && feat.enableRecipes
          ? [
              {
                href: "/pos/recipes",
                title: term.recipesStageTitle,
                desc: term.recipesStageDesc,
                icon: FlaskConical,
                color: "bg-teal-600 text-white",
              },
            ]
          : []),
        ...(feat.enableCrmLoyalty
          ? [
              {
                href: "/pos/crm",
                title: "CRM, Loyalty & Coupons",
                desc: "Customer points, promo codes & WhatsApp campaigns",
                icon: Gift,
                color: "bg-fuchsia-600 text-white",
              },
            ]
          : []),
        ...(feat.enableShiftClose
          ? [
              {
                href: "/pos/shift",
                title: "Day-End Shift Close",
                desc: "Opening drawer, cash variance & Z-Report close",
                icon: Clock,
                color: "bg-slate-800 text-white",
              },
            ]
          : []),
      ],
    },
  ].filter((g) => g.cards.length > 0);

  return (
    <div className="h-full overflow-y-auto bg-slate-50/70 p-4 sm:p-6 space-y-6">
      {/* Live Plan Expiry & Super Admin Reminder Strip */}
      {(pendingReminders.length > 0 || (planDaysLeft !== null && planDaysLeft <= 7)) && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-linear-to-r from-indigo-50 via-white to-amber-50 px-4 py-3 text-xs shadow-2xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Bell className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="font-extrabold text-slate-900 truncate">
                {planDaysLeft !== null && planDaysLeft <= 7
                  ? planDaysLeft < 0
                    ? `Subscription Expired (${Math.abs(planDaysLeft)}d ago) — Contact Super Admin`
                    : `Plan Renewal Reminder: ${planDaysLeft} day(s) left (${store.plan?.name || "Plan"})`
                  : pendingReminders[0]?.title}
              </div>
              <div className="text-[11px] text-slate-600 truncate">
                {pendingReminders[0]
                  ? `${pendingReminders[0].createdBy === "SUPER_ADMIN" ? "Super Admin Notice: " : ""}${pendingReminders[0].message}`
                  : "Renew your subscription on time to prevent billing interruption."}
              </div>
            </div>
          </div>
          <Link
            href="/pos/reminders"
            className="shrink-0 rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-indigo-600"
          >
            View All ({pendingReminders.length}) →
          </Link>
        </div>
      )}

      {/* Hero Retail Command Header */}
      <div className="relative overflow-hidden rounded-3xl bg-linear-to-br from-slate-900 via-slate-900 to-emerald-950 p-5 sm:p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {store.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.logoUrl}
                alt={store.name}
                className="h-14 w-14 rounded-2xl border border-white/20 bg-white object-contain p-1 shadow-md"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
                <Store className="h-7 w-7" />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
                  {store.name}
                </h1>
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                  {catMeta.shortLabel}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                Welcome, <span className="font-semibold text-white">{userName}</span> ·{" "}
                {store.tagline || "Structured Retail POS, Voice Billing, Inventory & GST Hub"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {feat.enableVoiceBilling && (
              <Link
                href="/pos/billing?voice=1"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-indigo-400"
              >
                <Mic className="h-4 w-4" />
                Voice Bill
              </Link>
            )}
            <Link
              href="/pos/billing"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-emerald-400"
            >
              <Calculator className="h-4 w-4" />
              Open POS Counter
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* Live Counter Metrics Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Today&apos;s Sales</span>
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
            </div>
            <div className="mt-1.5 text-xl font-black text-emerald-300 tabular-nums">
              {formatINR(summary.todaySales)}
            </div>
            <div className="text-[10px] text-slate-400">
              {summary.todayBills} bills · Tax {formatINR(summary.todayTax)}
            </div>
          </div>

          <div className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Cash Drawer</span>
              <Banknote className="h-3.5 w-3.5 text-emerald-300" />
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {formatINR(summary.netCashInDrawer)}
            </div>
            <div className="text-[10px] text-slate-400">
              Cash sales {formatINR(summary.cashTotal)}
            </div>
          </div>

          <div className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>UPI QR Today</span>
              <QrCode className="h-3.5 w-3.5 text-sky-300" />
            </div>
            <div className="mt-1.5 text-xl font-black text-white tabular-nums">
              {formatINR(summary.upiTotal)}
            </div>
            <div className="text-[10px] text-slate-400">
              Card {formatINR(summary.cardTotal)}
            </div>
          </div>

          <div className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/10">
            <div className="flex items-center justify-between text-[11px] text-slate-300">
              <span>Party Udhaar</span>
              <CreditCard className="h-3.5 w-3.5 text-amber-300" />
            </div>
            <div className="mt-1.5 text-xl font-black text-amber-300 tabular-nums">
              {formatINR(summary.totalReceivableDue)}
            </div>
            <div className="text-[10px] text-slate-400">Pending receivable</div>
          </div>

          {!isHospitality && (
            <>
              <div className="rounded-2xl bg-white/8 p-3.5 ring-1 ring-white/10">
                <div className="flex items-center justify-between text-[11px] text-slate-300">
                  <span>Catalog SKUs</span>
                  <Package className="h-3.5 w-3.5 text-indigo-300" />
                </div>
                <div className="mt-1.5 text-xl font-black text-white tabular-nums">
                  {summary.totalProducts}
                </div>
                <div className="text-[10px] text-slate-400">
                  {summary.lowStockCount} low/out of stock
                </div>
              </div>

              <Link
                href="/pos/alerts"
                className="rounded-2xl bg-rose-500/15 p-3.5 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25"
              >
                <div className="flex items-center justify-between text-[11px] text-rose-200">
                  <span>Smart Alerts</span>
                  <Sparkles className="h-3.5 w-3.5 text-rose-300" />
                </div>
                <div className="mt-1.5 text-xl font-black text-rose-200 tabular-nums">
                  {totalAlertFlags}
                </div>
                <div className="text-[10px] text-rose-200/80">
                  Expiry · Reorder · Unsold →
                </div>
              </Link>
            </>
          )}
          {isHospitality && (
            <>
              <Link
                href="/pos/tables"
                className="rounded-2xl bg-amber-500/15 p-3.5 ring-1 ring-amber-400/30 transition hover:bg-amber-500/25"
              >
                <div className="flex items-center justify-between text-[11px] text-amber-200">
                  <span>Booked Tables</span>
                  <UtensilsCrossed className="h-3.5 w-3.5 text-amber-300" />
                </div>
                <div className="mt-1.5 text-xl font-black text-amber-200 tabular-nums">
                  {occupiedTables.length} / {liveTables.length || 6}
                </div>
                <div className="text-[10px] text-amber-100/80">
                  Live multi-seat bookings →
                </div>
              </Link>
              <Link
                href="/pos/kitchen"
                className="rounded-2xl bg-rose-500/15 p-3.5 ring-1 ring-rose-400/30 transition hover:bg-rose-500/25"
              >
                <div className="flex items-center justify-between text-[11px] text-rose-200">
                  <span>Kitchen Queue</span>
                  <ChefHat className="h-3.5 w-3.5 text-rose-300" />
                </div>
                <div className="mt-1.5 text-xl font-black text-rose-200 tabular-nums">
                  {activeKitchenQueue.length}
                </div>
                <div className="text-[10px] text-rose-100/80">
                  Live Chef KDS orders →
                </div>
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Live Auto-Refreshing Cafe/Restaurant Current Table Bookings & Counter Payment Done Panel */}
      {(feat.enableTablesKot || feat.enableKdsKitchen) && (
        <section className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-500" />
              <h2 className="text-sm font-extrabold text-slate-900">
                Live Table Bookings &amp; Counter Payments (Auto-Updates Live)
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <input
                value={custSearch}
                onChange={(e) => setCustSearch(e.target.value)}
                placeholder="Search customer name (e.g. Rahul)..."
                className="w-56 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-emerald-500"
              />
              <Link
                href="/pos/tables"
                className="rounded-lg bg-slate-900 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
              >
                Open Tables / Book Order →
              </Link>
              <Link
                href="/pos/kitchen"
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700"
              >
                Chef KDS ({activeKitchenQueue.length}) →
              </Link>
            </div>
          </div>

          {paidBanner && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-800">
              {paidBanner}
            </div>
          )}

          {occupiedTables.length === 0 && activeKitchenQueue.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 py-4 text-center text-xs text-slate-400">
              No active table bookings or kitchen orders right now — Waiter ke order punch karte hi yahan turant live dikhega.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {occupiedTables
                .filter((t) => {
                  const q = custSearch.trim().toLowerCase();
                  if (!q) return true;
                  const kots =
                    t.activeKots && t.activeKots.length > 0
                      ? t.activeKots
                      : t.activeKot
                      ? [t.activeKot]
                      : [];
                  return (
                    t.tableName.toLowerCase().includes(q) ||
                    kots.some((k) =>
                      (k.customerName || "").toLowerCase().includes(q)
                    )
                  );
                })
                .map((t) => {
                  const kots =
                    t.activeKots && t.activeKots.length > 0
                      ? t.activeKots
                      : t.activeKot
                      ? [t.activeKot]
                      : [];
                  const total = kots.reduce((s, k) => s + k.totalAmount, 0);
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-amber-300 bg-amber-50/60 p-3 text-xs space-y-2"
                    >
                      <div className="flex items-center justify-between font-extrabold text-slate-900">
                        <span>
                          {t.tableName} ({t.areaName}) · {t.guestCount || t.capacity} Guests
                        </span>
                        <span className="text-emerald-700">{formatINR(total)}</span>
                      </div>
                      <div className="space-y-1.5">
                        {kots.map((k) => (
                          <div
                            key={k.id}
                            className="rounded-lg bg-white/95 px-2.5 py-2 text-[11px] space-y-1.5 border border-amber-200/70"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-bold text-slate-900">
                                {k.customerName} · {formatINR(k.totalAmount)}
                              </span>
                              <span
                                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                                  k.status === "READY"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-200 text-amber-900"
                                }`}
                              >
                                {k.status}
                              </span>
                            </div>
                            <div className="text-[10.5px] text-slate-600 truncate">
                              {k.items.map((i) => `${i.qty}× ${i.productName}`).join(", ")}
                            </div>
                            <div className="grid grid-cols-3 gap-1">
                              {(["CASH", "UPI", "CARD"] as const).map((pm) => (
                                <button
                                  key={pm}
                                  type="button"
                                  disabled={settlingKotId === k.id}
                                  onClick={() => void settleDashboardKot(t, k, pm)}
                                  className={`rounded-md py-1 text-[10px] font-extrabold text-white cursor-pointer disabled:opacity-50 ${
                                    pm === "UPI"
                                      ? "bg-indigo-600 hover:bg-indigo-700"
                                      : pm === "CASH"
                                      ? "bg-emerald-600 hover:bg-emerald-700"
                                      : "bg-slate-800 hover:bg-slate-900"
                                  }`}
                                >
                                  {pm} Done
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

          {paidCounterHistory.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 text-[11px]">
              <span className="font-extrabold uppercase text-emerald-700">
                Payment Done:
              </span>
              {paidCounterHistory.map((b) => (
                <span
                  key={b.invoiceNo}
                  className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-800"
                >
                  ✓ {b.customerName} ({b.tableName}) · {b.paymentMode} · {formatINR(b.total)} · {b.invoiceNo}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Structured 3-Stage Retail Workflow */}
      <div className="space-y-4">
        {workflowStages.map((group) => (
          <section
            key={group.stage}
            className={`rounded-2xl border p-4 ${group.accent}`}
          >
            <div className="mb-3 flex items-center gap-2">
              <span
                className={`inline-block h-2 w-2 rounded-full ${group.badge}`}
              />
              <h2 className="text-[11px] font-extrabold tracking-wider text-slate-700">
                {group.stage}
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {group.cards.map((card) => {
                const Icon = card.icon;
                return (
                  <Link
                    key={card.href + card.title}
                    href={card.href}
                    className="group flex items-start gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md"
                  >
                    <div className={`rounded-xl p-2.5 shadow-xs ${card.color}`}>
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-extrabold text-slate-900 group-hover:text-emerald-700">
                          {card.title}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                      </div>
                      <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                        {card.desc}
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Bottom Live Action Feed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {!isHospitality ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <AlertTriangle className="h-4 w-4 text-amber-500" />
              Low Stock &amp; Reorder Attention
            </h3>
            <Link
              href="/pos/alerts"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              Open Smart Alerts →
            </Link>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              All products are stocked above reorder thresholds.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ProductThumb src={p.imageUrl} alt={p.name} sizeClass="h-9 w-9" />
                    <div className="min-w-0">
                      <div className="truncate font-bold text-slate-900">
                        {p.name}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {p.category} · {formatINR(p.sellingPrice)}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      p.stockQty <= 0
                        ? "bg-rose-100 text-rose-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {p.stockQty <= 0
                      ? "Out of stock"
                      : `${p.stockQty} ${p.unit} left`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ChefHat className="h-4 w-4 text-rose-600" />
              Chef Kitchen Queue (Live Orders)
            </h3>
            <Link
              href="/pos/kitchen"
              className="text-xs font-bold text-rose-600 hover:underline"
            >
              Open Full KDS →
            </Link>
          </div>
          {activeKitchenQueue.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              Kitchen queue is clear right now.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {activeKitchenQueue.slice(0, 6).map((k) => (
                <div
                  key={k.id}
                  className="flex items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-slate-900">
                      {k.kotNo} · {k.customerName}
                    </div>
                    <div className="truncate text-[11px] text-slate-500">
                      {k.items.map((i) => `${i.qty}× ${i.productName}`).join(", ")}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold ${
                      k.status === "READY"
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {k.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ReceiptText className="h-4 w-4 text-emerald-600" />
              Recent Bills &amp; Quotations
            </h3>
            <Link
              href="/pos/invoices"
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              All Bills &amp; Returns →
            </Link>
          </div>
          {recentInvoices.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">
              No bills created yet. Click &ldquo;Open POS Counter&rdquo; to start.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {recentInvoices.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center justify-between py-2.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <span>{inv.invoiceNo}</span>
                      {inv.docType === "ESTIMATE" && (
                        <span className="rounded bg-indigo-100 px-1.5 py-0.2 text-[9.5px] font-bold text-indigo-700">
                          ESTIMATE
                        </span>
                      )}
                      <span className="font-normal text-slate-500">
                        · {inv.customerName}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatDateTime(inv.createdAt)} · {inv.paymentMode}
                    </div>
                  </div>
                  <div className="font-extrabold text-slate-900 tabular-nums">
                    {formatINR(inv.grandTotal)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
