"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Calculator,
  Clock,
  LogOut,
  Package,
  ReceiptText,
  RefreshCw,
  Settings,
  ShoppingBag,
  Smartphone,
  Users,
  Wifi,
  WifiOff,
} from "lucide-react";
import { useSyncExternalStore } from "react";
import type { AuthUserDTO, StoreDTO } from "@/types/pos";
import { STORE_CATEGORIES } from "@/lib/categories";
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
  children: React.ReactNode;
}

const getNavItems = (category: StoreDTO["category"], role: AuthUserDTO["role"]) => {
  const canManage =
    role === "SUPER_ADMIN" || role === "STORE_OWNER" || role === "MANAGER";
  return [
    { href: "/pos", label: "Billing", icon: Calculator },
    {
      href: "/pos/products",
      label:
        category === "GROCERY"
          ? "Grocery"
          : category === "CLOTH_RETAIL"
          ? "Garments"
          : "Products",
      icon: Package,
    },
    { href: "/pos/invoices", label: "Bills", icon: ReceiptText },
    { href: "/pos/ledger", label: "Ledger", icon: BookOpen },
    { href: "/pos/dashboard", label: "Summary", icon: BarChart3 },
    ...(canManage ? [{ href: "/pos/staff", label: "Staff", icon: Users }] : []),
    { href: "/pos/settings", label: "Settings", icon: Settings },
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

export function PosShell({ user, store, children }: PosShellProps) {
  const pathname = usePathname();
  const router = useRouter();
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

  const catMeta = STORE_CATEGORIES[store.category];
  const navItems = getNavItems(store.category, user.role);

  return (
    <OfflineSyncProvider store={store}>
      <ScannerSyncProvider store={store}>
        <div className="flex h-screen w-full flex-col overflow-hidden bg-[#F4F6F9]">
      {/* Slim Desktop Software Titlebar */}
      <header className="no-print flex h-12 shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900 px-3 text-white sm:px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-slate-950">
            <ShoppingBag className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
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

        <div className="flex items-center gap-2">
          <HeaderScannerButton />
          <HeaderSyncButton fallbackOnline={online} />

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

      {/* Main Software Workspace: Left Rail + Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Desktop Left Navigation Rail */}
        <aside className="no-print hidden w-20 shrink-0 flex-col items-center gap-1.5 border-r border-slate-800 bg-slate-900 py-3 md:flex">
          {navItems.map((item) => {
            const isActive =
              item.href === "/pos"
                ? pathname === "/pos"
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex w-16 flex-col items-center justify-center gap-1 rounded-xl py-2.5 text-[11px] font-medium transition ${
                  isActive
                    ? "bg-emerald-600 text-white shadow-sm"
                    : "text-slate-400 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </aside>

        {/* Active View */}
        <main className="flex-1 overflow-hidden">{children}</main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="no-print flex h-14 shrink-0 items-center justify-around border-t border-slate-200 bg-white md:hidden">
        {navItems.map((item) => {
          const isActive =
            item.href === "/pos"
              ? pathname === "/pos"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-semibold ${
                isActive ? "text-emerald-600" : "text-slate-500"
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
      </div>
      </ScannerSyncProvider>
    </OfflineSyncProvider>
  );
}
