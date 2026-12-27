"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  LogOut,
  Mail,
  MapPin,
  Minus,
  Phone,
  Plus,
  Printer,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  UserCircle2,
  Wallet,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { BrandLogo } from "@/components/BrandLogo";

const STORAGE_KEY = "billbadshah_customer_token";

interface CustomerAccount {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  address: string | null;
  photoUrl: string | null;
}

interface CustomerSummary {
  linkedStoresCount: number;
  totalLoyaltyPoints: number;
  totalBalanceDue: number;
  totalBillsCount: number;
  totalOrdersCount: number;
}

interface CustomerStoreItem {
  id: string;
  name: string;
  categoryLabel: string;
  city: string | null;
  state: string | null;
  address: string | null;
  phone: string;
  logoUrl: string | null;
  tagline: string | null;
  upiId: string | null;
  upiName: string | null;
  productCount: number;
  myLoyaltyPoints: number;
  myVisitCount: number;
  myBalanceDue: number;
  myBillsCount: number;
}

interface CatalogProduct {
  id: string;
  name: string;
  category: string;
  unit: string;
  sellingPrice: number;
  mrp: number;
  stockQty: number;
  imageUrl: string | null;
  gstRate: number;
}

interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  orderType: string;
  grandTotal: number;
  createdAt: string;
  items: { name: string; qty: number; unitPrice: number; total: number }[];
  store: { id: string; name: string; phone: string } | null;
}

interface CustomerBill {
  id: string;
  invoiceNumber: string;
  grandTotal: number;
  subtotal: number;
  taxAmount: number;
  paymentMethod: string;
  status: string;
  createdAt: string;
  items: {
    name: string;
    qty: number;
    unit: string;
    unitPrice: number;
    lineTotal: number;
  }[];
  store: {
    id: string;
    name: string;
    phone: string;
    city: string | null;
    gstin: string | null;
  };
}

interface KhataCard {
  customerId: string;
  storeId: string;
  storeName: string;
  storePhone: string;
  storeCity: string | null;
  upiId: string | null;
  upiName: string | null;
  loyaltyPoints: number;
  visitCount: number;
  totalBilled: number;
  totalPaid: number;
  balanceDue: number;
}

interface CustomerReminder {
  id: string;
  title: string;
  message: string;
  storeName?: string;
}

type PanelTab = "STORES" | "ORDERS" | "BILLS" | "WALLET" | "PROFILE";

function formatInr(value: number) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function CustomerUserPanelClient() {
  const [token, setToken] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [customer, setCustomer] = useState<CustomerAccount | null>(null);
  const [summary, setSummary] = useState<CustomerSummary>({
    linkedStoresCount: 0,
    totalLoyaltyPoints: 0,
    totalBalanceDue: 0,
    totalBillsCount: 0,
    totalOrdersCount: 0,
  });

  // Auth form state
  const [authMode, setAuthMode] = useState<"SIGNIN" | "REGISTER">("SIGNIN");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regCity, setRegCity] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regAddress, setRegAddress] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard state
  const [tab, setTab] = useState<PanelTab>("STORES");
  const [stores, setStores] = useState<CustomerStoreItem[]>([]);
  const [storeQuery, setStoreQuery] = useState("");
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [bills, setBills] = useState<CustomerBill[]>([]);
  const [khataCards, setKhataCards] = useState<KhataCard[]>([]);
  const [reminders, setReminders] = useState<CustomerReminder[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  // Store catalog ordering state
  const [activeStore, setActiveStore] = useState<CustomerStoreItem | null>(null);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orderType, setOrderType] = useState<"DELIVERY" | "TAKEAWAY" | "DINE_IN">(
    "DELIVERY"
  );
  const [orderBusy, setOrderBusy] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; msg: string } | null>(null);

  // Profile form state
  const [pName, setPName] = useState("");
  const [pEmail, setPEmail] = useState("");
  const [pCity, setPCity] = useState("");
  const [pAddress, setPAddress] = useState("");
  const [pPass, setPPass] = useState("");
  const [pSaving, setPSaving] = useState(false);

  const authHeaders = useCallback(
    (tok: string): HeadersInit => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${tok}`,
    }),
    []
  );

  const loadAll = useCallback(
    async (tok: string) => {
      setLoadingData(true);
      try {
        const [meRes, storesRes, ordersRes, billsRes] = await Promise.all([
          fetch("/api/customer/me", { headers: authHeaders(tok) }),
          fetch("/api/customer/stores", { headers: authHeaders(tok) }),
          fetch("/api/customer/orders", { headers: authHeaders(tok) }),
          fetch("/api/customer/bills", { headers: authHeaders(tok) }),
        ]);

        if (meRes.status === 401) {
          localStorage.removeItem(STORAGE_KEY);
          setToken(null);
          setCustomer(null);
          return;
        }

        if (meRes.ok) {
          const meData = await meRes.json();
          setCustomer(meData.customer);
          setSummary(meData.summary);
          setPName(meData.customer.name || "");
          setPEmail(meData.customer.email || "");
          setPCity(meData.customer.city || "");
          setPAddress(meData.customer.address || "");
        }
        if (storesRes.ok) {
          const stData = await storesRes.json();
          setStores(stData.stores || []);
        }
        if (ordersRes.ok) {
          const oData = await ordersRes.json();
          setOrders(oData.orders || []);
        }
        if (billsRes.ok) {
          const bData = await billsRes.json();
          setBills(bData.bills || []);
          setKhataCards(bData.khataStores || []);
          setReminders(bData.reminders || []);
          if (bData.summary) setSummary(bData.summary);
        }
      } finally {
        setLoadingData(false);
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) {
      setBooting(false);
      return;
    }
    setToken(saved);
    loadAll(saved).finally(() => setBooting(false));
  }, [loadAll]);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const endpoint =
        authMode === "SIGNIN" ? "/api/customer/login" : "/api/customer/register";
      const payload =
        authMode === "SIGNIN"
          ? { identifier, password }
          : {
              name: regName,
              phone: regPhone,
              email: regEmail,
              city: regCity,
              address: regAddress,
              password,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed.");
        return;
      }

      localStorage.setItem(STORAGE_KEY, data.token);
      setToken(data.token);
      setCustomer(data.customer);
      if (data.summary) setSummary(data.summary);
      await loadAll(data.token);
    } catch {
      setAuthError("Network error. Please try again.");
    } finally {
      setAuthBusy(false);
    }
  }

  function handleSignOut() {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setCustomer(null);
    setActiveStore(null);
    setCart({});
  }

  async function openStoreCatalog(store: CustomerStoreItem) {
    if (!token) return;
    setActiveStore(store);
    setCart({});
    setCatalogLoading(true);
    try {
      const res = await fetch(`/api/customer/stores/${store.id}/catalog`, {
        headers: authHeaders(token),
      });
      if (res.ok) {
        const data = await res.json();
        setCatalogProducts(data.products || []);
      }
    } finally {
      setCatalogLoading(false);
    }
  }

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, qty]) => {
        const product = catalogProducts.find((p) => p.id === productId);
        return product ? { product, qty } : null;
      })
      .filter((x): x is { product: CatalogProduct; qty: number } => Boolean(x));
  }, [cart, catalogProducts]);

  const cartTotal = useMemo(
    () =>
      cartItems.reduce(
        (sum, item) => sum + item.product.sellingPrice * item.qty,
        0
      ),
    [cartItems]
  );

  async function placeOrder() {
    if (!token || !activeStore || cartItems.length === 0) return;
    setOrderBusy(true);
    setToast(null);
    try {
      const res = await fetch("/api/customer/orders", {
        method: "POST",
        headers: authHeaders(token),
        body: JSON.stringify({
          storeId: activeStore.id,
          orderType,
          items: cartItems.map((i) => ({
            productId: i.product.id,
            qty: i.qty,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ ok: false, msg: data.error || "Failed to place order." });
        return;
      }
      setCart({});
      setActiveStore(null);
      setTab("ORDERS");
      setToast({
        ok: true,
        msg: `Order ${data.order?.orderNumber || ""} placed with ${activeStore.name}!`,
      });
      await loadAll(token);
    } catch {
      setToast({ ok: false, msg: "Network error placing order." });
    } finally {
      setOrderBusy(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setPSaving(true);
    setToast(null);
    try {
      const res = await fetch("/api/customer/me", {
        method: "PATCH",
        headers: authHeaders(token),
        body: JSON.stringify({
          name: pName,
          email: pEmail,
          city: pCity,
          address: pAddress,
          ...(pPass.trim().length >= 6 ? { newPassword: pPass.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToast({ ok: false, msg: data.error || "Failed to save profile." });
        return;
      }
      if (data.token) {
        localStorage.setItem(STORAGE_KEY, data.token);
        setToken(data.token);
      }
      setCustomer(data.customer);
      setPPass("");
      setToast({ ok: true, msg: "User profile updated successfully!" });
    } catch {
      setToast({ ok: false, msg: "Network error saving profile." });
    } finally {
      setPSaving(false);
    }
  }

  const filteredStores = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    if (!q) return stores;
    return stores.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.city || "").toLowerCase().includes(q) ||
        s.categoryLabel.toLowerCase().includes(q)
    );
  }, [stores, storeQuery]);

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm font-semibold text-slate-600">
        Loading BillBadshah User Panel...
      </div>
    );
  }

  if (!customer || !token) {
    return (
      <div className="min-h-screen bg-slate-950 text-white">
        <header className="border-b border-slate-800 bg-slate-950/90 px-4 py-3.5 sm:px-6">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
            <Link href="/">
              <BrandLogo
                sizeClass="h-10 w-10"
                showWordmark
                wordmarkSize="text-base"
                subtitle="Customer / User Portal · billbadshah.in"
              />
            </Link>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-3 py-1.5 text-slate-200 hover:bg-slate-800"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Home
              </Link>
              <Link
                href="/login"
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-emerald-300 hover:bg-slate-700"
              >
                Store Owner Login
              </Link>
            </div>
          </div>
        </header>

        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-300">
              <Sparkles className="h-3.5 w-3.5" />
              BillBadshah Web User Panel
            </div>
            <h1 className="text-3xl font-extrabold leading-tight sm:text-4xl">
              Your Stores, Orders, Digital Bills &amp; Khata Points in One Place
            </h1>
            <p className="text-sm leading-relaxed text-slate-300">
              Sign in with your 10-digit mobile number to browse partner BillBadshah stores across
              India, place takeaway or delivery orders, download GST bills, and check loyalty points
              &amp; Udhaar Khata balances.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              {[
                {
                  icon: Store,
                  title: "Explore Partner Stores",
                  desc: "Search local Kirana, Restaurants, Bakeries, Medicals & Services.",
                },
                {
                  icon: ReceiptText,
                  title: "Instant Digital Bills",
                  desc: "Every shop bill linked to your phone number appears automatically.",
                },
                {
                  icon: Wallet,
                  title: "Khata Dues & Loyalty",
                  desc: "See store-wise loyalty points, credit balance & pay via UPI.",
                },
                {
                  icon: ClipboardList,
                  title: "Live Order Tracking",
                  desc: "Track kitchen & store preparation status in real time.",
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4"
                  >
                    <Icon className="h-5 w-5 text-emerald-400" />
                    <div className="mt-2 text-sm font-bold text-white">
                      {card.title}
                    </div>
                    <div className="mt-1 text-xs text-slate-400">{card.desc}</div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <a
                href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                className="inline-flex items-center gap-1.5 text-emerald-300 hover:underline"
              >
                <Phone className="h-3.5 w-3.5" />
                {BRAND_CONFIG.supportPhone}
              </a>
              <a
                href={`mailto:${BRAND_CONFIG.supportEmail}`}
                className="inline-flex items-center gap-1.5 hover:text-emerald-300 hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                {BRAND_CONFIG.supportEmail}
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl sm:p-8 lg:col-span-6">
            <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("SIGNIN");
                  setAuthError(null);
                }}
                className={`rounded-lg py-2.5 transition cursor-pointer ${
                  authMode === "SIGNIN"
                    ? "bg-slate-950 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Customer Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("REGISTER");
                  setAuthError(null);
                }}
                className={`rounded-lg py-2.5 transition cursor-pointer ${
                  authMode === "REGISTER"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                New User Registration
              </button>
            </div>

            {authError && (
              <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                {authError}
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === "SIGNIN" ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      10-Digit Mobile Number (or Email)
                    </label>
                    <input
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="9876501111"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Password
                    </label>
                    <input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-600"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Full Name *
                      </label>
                      <input
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Rahul Sharma"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Mobile Number *
                      </label>
                      <input
                        required
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="9876543210"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        City
                      </label>
                      <input
                        value={regCity}
                        onChange={(e) => setRegCity(e.target.value)}
                        placeholder="Ahmedabad"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">
                        Email (Optional)
                      </label>
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="rahul@mail.com"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Delivery Address (Optional)
                    </label>
                    <input
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="Flat / Street / Area"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      Create Password (min 6 chars) *
                    </label>
                    <input
                      required
                      type="password"
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {authBusy
                  ? "Please wait..."
                  : authMode === "SIGNIN"
                  ? "Sign In to User Panel"
                  : "Create User Account & Open Panel"}
              </button>
            </form>

            {authMode === "SIGNIN" && (
              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                <div>
                  <div className="font-bold text-slate-800">Demo Customer (Rahul)</div>
                  <div className="text-[11px] text-slate-500">
                    9876501111 · Customer@123
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier("9876501111");
                    setPassword("Customer@123");
                    setAuthError(null);
                  }}
                  className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                >
                  Use Demo
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F9] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/">
              <BrandLogo
                sizeClass="h-9 w-9"
                showWordmark
                wordmarkSize="text-base"
                subtitle={`${customer.name} · ${customer.phone}`}
              />
            </Link>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-300">
              USER PANEL
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => loadAll(token)}
              disabled={loadingData}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingData ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1 rounded-lg bg-rose-600/90 px-3 py-1.5 text-white hover:bg-rose-600 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {toast && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold ${
              toast.ok
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-rose-200 bg-rose-50 text-rose-800"
            }`}
          >
            <span>{toast.msg}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">Orders Placed</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">
              {orders.length || summary.totalOrdersCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">Digital Bills</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-700">
              {bills.length || summary.totalBillsCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">Loyalty Points</div>
            <div className="mt-1 text-2xl font-extrabold text-indigo-700">
              {summary.totalLoyaltyPoints} pts
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div className="text-[11px] font-semibold text-slate-500">Khata Balance Due</div>
            <div
              className={`mt-1 text-2xl font-extrabold ${
                summary.totalBalanceDue > 0 ? "text-rose-600" : "text-emerald-700"
              }`}
            >
              {formatInr(summary.totalBalanceDue)}
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: "STORES", label: "Explore Stores", icon: Store },
              { key: "ORDERS", label: `My Orders (${orders.length})`, icon: ShoppingBag },
              { key: "BILLS", label: `My Bills (${bills.length})`, icon: ReceiptText },
              { key: "WALLET", label: "Khata & Loyalty", icon: Wallet },
              { key: "PROFILE", label: "Profile & Help", icon: UserCircle2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  if (item.key !== "STORES") setActiveStore(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition cursor-pointer ${
                  tab === item.key
                    ? "bg-slate-950 text-white shadow-sm"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: STORES */}
        {tab === "STORES" && !activeStore && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-xs">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={storeQuery}
                onChange={(e) => setStoreQuery(e.target.value)}
                placeholder="Search stores by name, city, or category..."
                className="w-full text-sm outline-none"
              />
            </div>

            {filteredStores.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No matching active stores found.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredStores.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            {s.categoryLabel}
                          </span>
                          <h2 className="mt-2 text-base font-extrabold text-slate-900">
                            {s.name}
                          </h2>
                        </div>
                        <span className="rounded-lg bg-slate-100 px-2 py-1 text-[10px] font-bold text-slate-600">
                          {s.productCount} items
                        </span>
                      </div>

                      {(s.city || s.address) && (
                        <div className="mt-1.5 flex items-center gap-1 text-xs text-slate-500">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="truncate">
                            {[s.address, s.city, s.state].filter(Boolean).join(", ")}
                          </span>
                        </div>
                      )}

                      {s.tagline && (
                        <p className="mt-2 text-xs italic text-slate-500">
                          &ldquo;{s.tagline}&rdquo;
                        </p>
                      )}
                    </div>

                    <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                        <span>My Bills: {s.myBillsCount}</span>
                        <span>Loyalty: {s.myLoyaltyPoints} pts</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openStoreCatalog(s)}
                        className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Browse Catalog &amp; Place Order
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STORE CATALOG ORDERING */}
        {tab === "STORES" && activeStore && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveStore(null)}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  All Stores
                </button>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    {activeStore.name}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {activeStore.categoryLabel} · {activeStore.phone}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-bold">
                {(["DELIVERY", "TAKEAWAY", "DINE_IN"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setOrderType(t)}
                    className={`rounded-lg px-2.5 py-1.5 cursor-pointer ${
                      orderType === t
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {t.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>

            {catalogLoading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                Loading {activeStore.name} catalog...
              </div>
            ) : catalogProducts.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No products available in this store right now.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {catalogProducts.map((p) => {
                  const qty = cart[p.id] || 0;
                  return (
                    <div
                      key={p.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                    >
                      <div>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {p.category}
                        </span>
                        <h3 className="mt-1.5 text-sm font-extrabold text-slate-900">
                          {p.name}
                        </h3>
                        <div className="mt-1 flex items-baseline gap-2">
                          <span className="text-base font-extrabold text-emerald-700">
                            {formatInr(p.sellingPrice)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            / {p.unit}
                          </span>
                          {p.mrp > p.sellingPrice && (
                            <span className="text-[11px] text-slate-400 line-through">
                              {formatInr(p.mrp)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                        <span className="text-[11px] text-slate-500">
                          GST {p.gstRate}%
                        </span>
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) => ({ ...prev, [p.id]: 1 }))
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-950 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => ({
                                  ...prev,
                                  [p.id]: Math.max(0, (prev[p.id] || 0) - 1),
                                }))
                              }
                              className="rounded-lg border border-slate-300 p-1 hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="min-w-[20px] text-center text-xs font-extrabold">
                              {qty}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCart((prev) => ({
                                  ...prev,
                                  [p.id]: (prev[p.id] || 0) + 1,
                                }))
                              }
                              className="rounded-lg bg-emerald-600 p-1 text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {cartItems.length > 0 && (
              <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400 bg-slate-950 p-4 text-white shadow-2xl">
                <div className="flex items-center gap-3">
                  <ShoppingCart className="h-5 w-5 text-emerald-400" />
                  <div>
                    <div className="text-sm font-extrabold">
                      {cartItems.length} item(s) · {formatInr(cartTotal)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Order to {activeStore.name} ({orderType.replace("_", " ")})
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={orderBusy}
                  onClick={placeOrder}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-emerald-400 disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {orderBusy ? "Placing Order..." : "Confirm & Place Order"}
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ORDERS */}
        {tab === "ORDERS" && (
          <div className="space-y-3">
            {orders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No orders yet. Explore stores to place your first order!
              </div>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {o.store?.name || "Store"} · #{o.orderNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {o.orderType} · {new Date(o.createdAt).toLocaleString("en-IN")}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-extrabold text-indigo-700">
                        {o.status}
                      </span>
                      <span className="text-base font-extrabold text-slate-900">
                        {formatInr(o.grandTotal)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: BILLS */}
        {tab === "BILLS" && (
          <div className="space-y-3">
            {bills.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                No bills linked to {customer.phone} yet. Give your contact number at any BillBadshah store counter!
              </div>
            ) : (
              bills.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-extrabold text-slate-900">
                        {b.store.name} · Invoice #{b.invoiceNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(b.createdAt).toLocaleString("en-IN")} · Paid via{" "}
                        {b.paymentMethod}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-extrabold text-emerald-700">
                        {formatInr(b.grandTotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold hover:bg-slate-50 cursor-pointer"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50 px-3 py-1 text-xs">
                    {b.items.map((it, idx) => (
                      <div
                        key={`${b.id}-${idx}`}
                        className="flex justify-between py-1.5"
                      >
                        <span>
                          {it.name} × {it.qty} {it.unit}
                        </span>
                        <span className="font-bold">{formatInr(it.lineTotal)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 4: WALLET / KHATA */}
        {tab === "WALLET" && (
          <div className="space-y-4">
            {reminders.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Store Notices ({reminders.length})
                </h2>
                {reminders.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs"
                  >
                    <div className="font-extrabold text-amber-950">
                      {r.storeName}: {r.title}
                    </div>
                    <div className="mt-0.5 text-amber-900">{r.message}</div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {khataCards.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 sm:col-span-2">
                  No store Khata or Loyalty records yet.
                </div>
              ) : (
                khataCards.map((k) => (
                  <div
                    key={k.customerId}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-extrabold text-slate-900">
                        {k.storeName}
                      </h3>
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-extrabold text-indigo-700">
                        {k.loyaltyPoints} pts
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {k.visitCount} visits · Billed {formatInr(k.totalBilled)} · Paid{" "}
                      {formatInr(k.totalPaid)}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <span
                        className={`text-sm font-extrabold ${
                          k.balanceDue > 0 ? "text-rose-600" : "text-emerald-700"
                        }`}
                      >
                        {k.balanceDue > 0
                          ? `Due: ${formatInr(k.balanceDue)}`
                          : "No Pending Due"}
                      </span>
                      {k.balanceDue > 0 && k.upiId && (
                        <a
                          href={`upi://pay?pa=${encodeURIComponent(
                            k.upiId
                          )}&pn=${encodeURIComponent(
                            k.upiName || k.storeName
                          )}&am=${k.balanceDue.toFixed(2)}&cu=INR`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          Pay via UPI
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 5: PROFILE & SUPPORT */}
        {tab === "PROFILE" && (
          <div className="grid gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7"
            >
              <h2 className="text-base font-extrabold text-slate-900">
                My Profile &amp; Delivery Contact
              </h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Full Name
                  </label>
                  <input
                    required
                    value={pName}
                    onChange={(e) => setPName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Mobile Number
                  </label>
                  <input
                    disabled
                    value={customer.phone}
                    className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-sm text-slate-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    Email
                  </label>
                  <input
                    type="email"
                    value={pEmail}
                    onChange={(e) => setPEmail(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    City
                  </label>
                  <input
                    value={pCity}
                    onChange={(e) => setPCity(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Delivery Address
                </label>
                <input
                  value={pAddress}
                  onChange={(e) => setPAddress(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Set New Password (optional, min 6 chars)
                </label>
                <input
                  type="password"
                  value={pPass}
                  onChange={(e) => setPPass(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={pSaving}
                className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
              >
                {pSaving ? "Saving..." : "Save Profile Changes"}
              </button>
            </form>

            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
              <h2 className="text-base font-extrabold text-slate-900">
                BillBadshah Customer Support
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Need help with an order, invoice receipt, Khata payment, or merchant store linking?
                Reach our team directly:
              </p>
              <div className="space-y-2.5 text-xs font-bold">
                <a
                  href={`tel:${BRAND_CONFIG.supportPhoneTel}`}
                  className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-emerald-800 hover:bg-emerald-100"
                >
                  <Phone className="h-4 w-4" />
                  Call Helpline: {BRAND_CONFIG.supportPhone}
                </a>
                <a
                  href={`mailto:${BRAND_CONFIG.supportEmail}`}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-slate-800 hover:bg-slate-100"
                >
                  <Mail className="h-4 w-4 text-emerald-600" />
                  Email Support: {BRAND_CONFIG.supportEmail}
                </a>
              </div>
              <div className="flex gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <Link href="/privacy-policy" className="hover:underline">
                  Privacy Policy
                </Link>
                <Link href="/terms-and-conditions" className="hover:underline">
                  Terms &amp; Conditions
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
