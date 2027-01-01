"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  BookOpen,
  Calculator,
  ChefHat,
  Clock,
  FileSpreadsheet,
  FlaskConical,
  Gift,
  Globe,
  Home,
  LogOut,
  Mail,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  QrCode,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingCart,
  Smartphone,
  UserCircle2,
  Users,
  UtensilsCrossed,
  Wallet,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { BrandLogo } from "@/components/BrandLogo";
import { DemoVerticalBar } from "@/components/DemoVerticalBar";
import { HeaderNotificationBell } from "@/components/HeaderNotificationBell";
import { HeaderPrinterButton } from "@/components/HeaderPrinterButton";
import {
  StoreRealtimeBridge,
  subscribeStoreRealtime,
} from "@/components/StoreRealtimeBridge";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AuthUserDTO, BusinessCategoryDTO, StoreDTO } from "@/types/pos";
import {
  getVerticalTerminology,
  resolveStoreCategoryMeta,
  type CategoryMeta,
} from "@/lib/categories";
import {
  OfflineSyncProvider,
  useOfflineSync,
} from "@/components/OfflineSyncProvider";
import {
  ScannerSyncProvider,
  useScannerSync,
} from "@/components/ScannerSyncProvider";

interface PosShellProps {
  user: AuthUserDTO;
  store: StoreDTO;
  businessCategories?: BusinessCategoryDTO[];
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const getNavSections = (
  catMeta: CategoryMeta,
  role: AuthUserDTO["role"]
): NavSection[] => {
  const canManage =
    role === "SUPER_ADMIN" || role === "STORE_OWNER" || role === "MANAGER";
  const f = catMeta.features;
  const term = getVerticalTerminology(catMeta);

  if (role === "CHEF") {
    return [
      {
        title: "Kitchen Cook (KDS)",
        items: [
          { href: "/pos/kitchen", label: "Kitchen Display (Live)", icon: ChefHat },
        ],
      },
    ];
  }

  if (role === "WAITER") {
    return [
      {
        title: "Order Taker / Captain",
        items: [
          { href: "/pos/tables", label: "Tables & Book Order", icon: UtensilsCrossed },
          { href: "/pos/orders", label: "Live Orders List", icon: Globe },
          { href: "/pos/kitchen", label: "Kitchen Status", icon: ChefHat },
        ],
      },
    ];
  }

  if (role === "SCANNER_STAFF") {
    return [
      {
        title: "Stock & Barcode",
        items: [
          { href: "/pos/products", label: term.catalogNavLabel, icon: Package },
        ],
      },
    ];
  }

  if (role === "CASHIER") {
    return [
      {
        title: "Counter Billing",
        items: [
          { href: "/pos/billing", label: term.posBillNavLabel, icon: Calculator },
          ...(f.enableTablesKot
            ? [{ href: "/pos/tables", label: term.tablesNavLabel, icon: UtensilsCrossed }]
            : []),
          ...(f.enableTablesKot || f.enableKdsKitchen || f.enableOnlineOrders
            ? [{ href: "/pos/orders", label: "Live Orders", icon: Globe }]
            : []),
          ...(f.enableKdsKitchen
            ? [{ href: "/pos/kitchen", label: term.kdsNavLabel, icon: ChefHat }]
            : []),
          { href: "/pos/invoices", label: term.billsNavLabel, icon: ReceiptText },
          ...(f.enableCreditLedger && !f.enableTablesKot
            ? [{ href: "/pos/ledger", label: "Parties / Udhaar", icon: BookOpen }]
            : []),
        ],
      },
    ];
  }

  const isHospitality =
    catMeta.code === "RESTAURANT_CAFE" ||
    catMeta.code === "HOTEL_RESORT" ||
    (f.enableTablesKot && !f.hasLooseWeight);

  const coreItems: NavItem[] = [
    { href: "/pos", label: "Home", icon: Home },
    { href: "/pos/billing", label: term.posBillNavLabel, icon: Calculator },
    ...(f.enableTablesKot
      ? [{ href: "/pos/tables", label: term.tablesNavLabel, icon: UtensilsCrossed }]
      : []),
    ...(isHospitality
      ? [{ href: "/pos/today-menu", label: "Today's Menu & QR", icon: QrCode }]
      : []),
    ...(f.enableKdsKitchen
      ? [{ href: "/pos/kitchen", label: term.kdsNavLabel, icon: ChefHat }]
      : []),
    ...(f.enableOnlineOrders || f.enableTablesKot || f.enableKdsKitchen
      ? [{ href: "/pos/orders", label: "Live Orders", icon: Globe }]
      : []),
    { href: "/pos/products", label: term.catalogNavLabel, icon: Package },
    ...(f.enableRecipes && canManage
      ? [{ href: "/pos/recipes", label: term.recipesNavLabel, icon: FlaskConical }]
      : []),
    { href: "/pos/invoices", label: term.billsNavLabel, icon: ReceiptText },
  ];

  const opsItems: NavItem[] = [
    ...(f.enablePurchases && canManage
      ? [{ href: "/pos/purchases", label: "Purchases", icon: ShoppingCart }]
      : []),
    ...(f.enableCreditLedger
      ? [{ href: "/pos/ledger", label: "Parties / Udhaar", icon: BookOpen }]
      : []),
    ...(f.enableCrmLoyalty
      ? [{ href: "/pos/crm", label: "CRM & Offers", icon: Gift }]
      : []),
    ...(f.enableExpenses
      ? [{ href: "/pos/expenses", label: "Cashbook", icon: Wallet }]
      : []),
    ...(f.enableShiftClose
      ? [{ href: "/pos/shift", label: "Day Close", icon: Clock }]
      : []),
  ];

  const toolItems: NavItem[] = [
    ...(term.showStockAlerts
      ? [{ href: "/pos/alerts", label: "Stock Alerts", icon: AlertTriangle }]
      : []),
    { href: "/pos/reports", label: "GST & Reports", icon: FileSpreadsheet },
    { href: "/pos/reminders", label: "Notices", icon: Bell },
    ...(canManage ? [{ href: "/pos/staff", label: "Staff", icon: Users }] : []),
    ...(canManage
      ? [{ href: "/pos/settings", label: "Settings", icon: Settings }]
      : []),
  ];

  return [
    { title: catMeta.shortLabel, items: coreItems },
    ...(opsItems.length > 0 ? [{ title: "Accounts & Ops", items: opsItems }] : []),
    { title: "Reports & Admin", items: toolItems },
  ];
};

function subscribeOnline(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function HeaderScannerButton() {
  const scanner = useScannerSync();
  if (!scanner) return null;

  const connected = scanner.station?.phoneConnected;
  return (
    <button
      type="button"
      onClick={scanner.openPairModal}
      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer ${
        connected
          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
          : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
      }`}
      title="Pair Flutter Mobile Scanner (No-Reload Live Sync)"
    >
      <Smartphone className="h-3.5 w-3.5" />
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          connected
            ? "bg-emerald-400"
            : scanner.streamConnected
            ? "bg-amber-400"
            : "bg-slate-500"
        }`}
      />
      <span className="hidden sm:inline">
        {connected
          ? scanner.station?.label || "Scanner Paired"
          : "Pair Scanner"}
      </span>
    </button>
  );
}

function HeaderSyncButton({ fallbackOnline }: { fallbackOnline: boolean }) {
  const sync = useOfflineSync();
  const isOnline = sync ? sync.online : fallbackOnline;
  const pending = sync?.queue.length ?? 0;
  const syncing = sync?.syncing ?? false;

  return (
    <button
      type="button"
      onClick={() => sync?.openSyncModal()}
      title="Offline Mode & Scheduled Cron Sync"
      className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
        syncing
          ? "bg-indigo-500/25 text-indigo-200"
          : !isOnline
          ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30"
          : pending > 0
          ? "bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
          : "bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
      }`}
    >
      {syncing ? (
        <RefreshCw className="h-3 w-3 animate-spin" />
      ) : isOnline ? (
        <Wifi className="h-3 w-3" />
      ) : (
        <WifiOff className="h-3 w-3" />
      )}
      <span>
        {syncing
          ? "Syncing..."
          : !isOnline
          ? pending > 0
            ? `Offline • ${pending}`
            : "Offline"
          : pending > 0
          ? `Sync (${pending})`
          : "Ready"}
      </span>
      <Clock className="hidden h-3 w-3 opacity-70 sm:inline" />
    </button>
  );
}

export function PosShell({
  user,
  store,
  businessCategories,
  children,
}: PosShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const lastRouteRefreshRef = useRef<string>("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("vb_pos_sidebar_hidden");
      if (saved === "1") setSidebarHidden(true);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Bypass Next.js client Router Cache whenever navigating between /pos/* pages
  useEffect(() => {
    if (!pathname || lastRouteRefreshRef.current === pathname) return;
    lastRouteRefreshRef.current = pathname;
    router.refresh();
  }, [pathname, router]);

  // Keep current page's Server Component data fresh on store events & tab focus
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        if (typeof navigator !== "undefined" && navigator.onLine) {
          router.refresh();
        }
      }, 350);
    };
    const unsubscribe = subscribeStoreRealtime((ev) => {
      if (
        !ev.type ||
        ev.type === "bill" ||
        ev.type === "order" ||
        ev.type === "table" ||
        ev.type === "product" ||
        ev.type === "sync"
      ) {
        scheduleRefresh();
      }
    });
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router]);

  function toggleSidebar() {
    setSidebarHidden((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem("vb_pos_sidebar_hidden", next ? "1" : "0");
      } catch {
        // Ignore
      }
      return next;
    });
  }
  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true
  );

  async function handleLogout() {
    try {
      navigator.serviceWorker?.controller?.postMessage({
        type: "CLEAR_POS_CACHE",
      });
    } catch {
      // Ignore
    }
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  const navSections = getNavSections(catMeta, user.role);
  const navItems = navSections.flatMap((s) => s.items);
  const primaryMobileItems = navItems.slice(0, 4);
  const isDemoMode =
    user.email.toLowerCase() === "demo@billbadshah.in" ||
    store.id === "demo_store_showcase";
  const isBillingRoute = pathname.startsWith("/pos/billing");
  const isAllPanelsDemo =
    catMeta.features.hasLooseWeight &&
    catMeta.features.hasSizeColor &&
    catMeta.features.enableTablesKot;

  return (
    <OfflineSyncProvider store={store}>
      <ScannerSyncProvider store={store}>
        <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F4F6F9]">
      {/* Slim Desktop Software Titlebar */}
      <header className="no-print flex h-12 sm:h-13 shrink-0 items-center justify-between gap-2 border-b border-slate-800 bg-slate-950 px-2.5 text-white sm:px-4 shadow-xs">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarHidden ? "Show Navigation Sidebar" : "Hide Navigation Sidebar (Full Billing Width)"}
            className="hidden md:inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:border-slate-700 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            {sidebarHidden ? (
              <PanelLeftOpen className="h-4 w-4 text-emerald-400" />
            ) : (
              <PanelLeftClose className="h-4 w-4 text-slate-300" />
            )}
            <span className="hidden xl:inline">
              {sidebarHidden ? "Show Menu" : "Hide Menu"}
            </span>
          </button>
          {store.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={store.logoUrl}
              alt={store.name}
              className="h-8 w-8 shrink-0 rounded-lg border border-slate-700 bg-white object-contain p-0.5"
            />
          ) : (
            <BrandLogo sizeClass="h-8 w-8" />
          )}
          <div className="min-w-0">
            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
              <span className="truncate text-sm font-bold tracking-tight">
                {store.name}
              </span>
              <span className="hidden rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300 sm:inline-block">
                {catMeta.shortLabel}
              </span>
              {store.plan && (
                <span
                  className={`hidden rounded px-1.5 py-0.5 text-[10px] font-semibold md:inline-block ${
                    store.subscriptionStatus === "EXPIRED" ||
                    store.subscriptionStatus === "SUSPENDED"
                      ? "bg-rose-500/20 text-rose-300"
                      : "bg-indigo-500/20 text-indigo-300"
                  }`}
                >
                  {store.plan.name}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <HeaderNotificationBell
            isHospitality={
              catMeta.code === "RESTAURANT_CAFE" ||
              catMeta.code === "HOTEL_RESORT" ||
              (catMeta.features.enableTablesKot && !catMeta.features.hasLooseWeight)
            }
          />
          <StoreRealtimeBridge
            storeId={store.id}
            userId={user.userId}
            userRole={user.role}
          />
          <HeaderPrinterButton store={store} />
          {catMeta.code !== "RESTAURANT_CAFE" && catMeta.code !== "HOTEL_RESORT" && (
            <HeaderScannerButton />
          )}
          <HeaderSyncButton fallbackOnline={online} />

          <Link
            href="/pos/profile"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 sm:flex"
            title="My Profile & Store Branding"
          >
            <UserCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span className="max-w-[90px] truncate">{user.name}</span>
          </Link>

          {user.role === "SUPER_ADMIN" && (
            <Link
              href="/admin"
              className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-500"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Switch Store</span>
            </Link>
          )}

          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
            title="Logout"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Logout</span>
          </button>
        </div>
      </header>

      {isDemoMode && (
        <DemoVerticalBar
          currentCode={store.businessCategoryCode || store.category}
          isAllUnlocked={isAllPanelsDemo}
        />
      )}

      {/* Main Software Workspace: Left Rail + Content */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Display-Aware Navigation Sidebar:
            - <768px (Phone / Handheld): Bottom Nav + More drawer
            - 768px–1023px Tablet (and 768px–1279px on /pos/billing): Compact w-[72px] Icon Rail so split panes stay spacious
            - >=1024px Desktop (>=1280px on /pos/billing): Full w-48 labeled sidebar */}
        {!sidebarHidden && (
        <aside
          className={`no-print hidden shrink-0 flex-col gap-2.5 overflow-y-auto border-r border-slate-800 bg-slate-900 px-1.5 py-2.5 md:flex ${
            isBillingRoute
              ? "md:w-[72px] xl:w-48 xl:gap-3 xl:px-2.5 xl:py-3"
              : "md:w-[72px] lg:w-48 lg:gap-3 lg:px-2.5 lg:py-3"
          }`}
        >
          {navSections.map((section) => (
            <div key={section.title} className="space-y-1">
              <div
                className={`px-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 hidden ${
                  isBillingRoute ? "xl:block" : "lg:block"
                }`}
              >
                {section.title}
              </div>
              <div className="space-y-1">
                {section.items.map((item) => {
                  const isActive =
                    item.href === "/pos"
                      ? pathname === "/pos"
                      : pathname.startsWith(item.href);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      className={`flex items-center rounded-xl transition ${
                        isBillingRoute
                          ? "flex-col justify-center gap-0.5 px-1 py-2 text-[9px] font-semibold xl:flex-row xl:justify-start xl:gap-2.5 xl:px-2.5 xl:py-2 xl:text-xs"
                          : "flex-col justify-center gap-0.5 px-1 py-2 text-[9px] font-semibold lg:flex-row lg:justify-start lg:gap-2.5 lg:px-2.5 lg:py-2 lg:text-xs"
                      } ${
                        isActive
                          ? "bg-emerald-600 text-white font-semibold shadow-sm"
                          : "text-slate-300 hover:bg-slate-800 hover:text-white"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span
                        className={`w-full truncate text-center leading-tight ${
                          isBillingRoute ? "xl:text-left" : "lg:text-left"
                        }`}
                      >
                        {item.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          <div
            className={`mt-auto rounded-xl border border-slate-800 bg-slate-950/70 p-2.5 text-[11px] text-slate-300 hidden ${
              isBillingRoute ? "xl:block" : "lg:block"
            }`}
          >
            <div className="font-bold text-white">Customer Support</div>
            <a
              href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
              className="mt-1 flex items-center gap-1.5 text-emerald-400 hover:underline"
            >
              <Phone className="h-3 w-3 shrink-0" />
              <span className="truncate">{BRAND_CONFIG.supportPhone}</span>
            </a>
            <a
              href={`mailto:${BRAND_CONFIG.supportEmail}`}
              className="mt-0.5 flex items-center gap-1.5 text-slate-300 hover:text-emerald-300 hover:underline"
            >
              <Mail className="h-3 w-3 shrink-0" />
              <span className="truncate">{BRAND_CONFIG.supportEmail}</span>
            </a>
            <a
              href={BRAND_CONFIG.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-0.5 flex items-center gap-1.5 text-slate-400 hover:text-emerald-300 hover:underline"
            >
              <Globe className="h-3 w-3 shrink-0" />
              <span className="truncate">{BRAND_CONFIG.websiteLabel}</span>
            </a>
          </div>
        </aside>
        )}

        {/* Active View */}
        <main className="min-w-0 flex-1 overflow-hidden">{children}</main>
      </div>

      {/* Mobile Bottom Nav + Vyapar More Sheet */}
      <nav className="no-print flex min-h-14 shrink-0 items-center justify-around border-t border-slate-200 bg-white px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
        {primaryMobileItems.map((item) => {
          const isActive =
            item.href === "/pos"
              ? pathname === "/pos"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold ${
                isActive ? "text-emerald-600" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">{item.label}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-semibold text-slate-600 cursor-pointer"
        >
          <Menu className="h-5 w-5 shrink-0" />
          <span className="max-w-full truncate">More</span>
        </button>
      </nav>

      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end bg-slate-950/60 backdrop-blur-xs md:hidden">
          <div className="flex max-h-[85dvh] w-full flex-col rounded-t-2xl bg-white p-4 shadow-2xl">
            <div className="mb-3 flex shrink-0 items-center justify-between border-b border-slate-100 pb-2">
              <div className="text-sm font-extrabold text-slate-900">
                All POS &amp; Vyapar Tools
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/pos/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-700"
                >
                  <UserCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="max-w-[90px] truncate">{user.name}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="overflow-y-auto pr-0.5">
              <div className="grid grid-cols-2 min-[380px]:grid-cols-3 gap-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === "/pos"
                      ? pathname === "/pos"
                      : pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center text-xs font-bold ${
                        active
                          ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                          : "border-slate-200 bg-slate-50 text-slate-700"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      <span className="leading-tight">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-700">
              <span className="font-bold text-slate-900">Support:</span>
              <a
                href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {BRAND_CONFIG.supportPhone}
              </a>
              <a
                href={`mailto:${BRAND_CONFIG.supportEmail}`}
                className="font-semibold text-emerald-700 hover:underline"
              >
                {BRAND_CONFIG.supportEmail}
              </a>
              <a
                href={BRAND_CONFIG.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-slate-600 hover:underline"
              >
                {BRAND_CONFIG.websiteLabel}
              </a>
            </div>
            </div>
          </div>
        </div>
      )}
      </div>
      </ScannerSyncProvider>
    </OfflineSyncProvider>
  );
}
