"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Ban,
  Bell,
  BarChart3,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  DownloadCloud,
  Edit3,
  ExternalLink,
  Eye,
  Globe,
  Inbox,
  KeyRound,
  Layers,
  LogOut,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  PauseCircle,
  PlayCircle,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Shield,
  Sliders,
  Store as StoreIcon,
  Trash2,
  TrendingUp,
  Wrench,
  X,
} from "lucide-react";
import { BRAND_CONFIG } from "@/lib/brand";
import { BrandLogo } from "@/components/BrandLogo";
import { AdminInquiriesPanel } from "@/components/AdminInquiriesPanel";
import { AdminAnalysisPanel } from "@/components/AdminAnalysisPanel";
import { AdminAccountSettingsPanel } from "@/components/AdminAccountSettingsPanel";
import { AdminDesktopUpdatesPanel } from "@/components/AdminDesktopUpdatesPanel";
import { AdminLicensesPanel } from "@/components/AdminLicensesPanel";
import { AdminMaintenancePanel } from "@/components/AdminMaintenancePanel";
import { ConfirmModal } from "@/components/ConfirmModal";
import { InvoiceReceiptModal } from "@/components/InvoiceReceiptModal";
import type {
  PlanInterval,
  StoreCategory,
  SubscriptionStatus,
} from "@prisma/client";
import type {
  AuthUserDTO,
  BusinessCategoryDTO,
  BusinessCategoryFeatures,
  InvoiceDTO,
  StoreDTO,
  StoreReminderDTO,
  SubscriptionPlanDTO,
} from "@/types/pos";
import {
  normalizeCategoryFeatures,
  resolveStoreCategoryMeta,
} from "@/lib/categories";
import type {
  InquiryStatus,
  SalesInquiryDTO,
} from "@/lib/inquiry-server";
import { formatDate, formatDateTime, formatINR } from "@/lib/format";

interface AdminStats {
  totalStores: number;
  activeStores: number;
  clothStores: number;
  totalBills: number;
  totalRevenue: number;
}

export type AdminTab =
  | "STORES"
  | "INQUIRIES"
  | "ANALYSIS"
  | "REMINDERS"
  | "CATEGORIES"
  | "PLANS"
  | "LICENSES"
  | "UPDATES"
  | "MAINTENANCE"
  | "SETTINGS";

interface AdminConsoleClientProps {
  user: AuthUserDTO;
  initialAdminPhone?: string | null;
  initialStores: StoreDTO[];
  initialPlans: SubscriptionPlanDTO[];
  initialCategories: BusinessCategoryDTO[];
  initialReminders?: StoreReminderDTO[];
  initialInquiries?: SalesInquiryDTO[];
  initialStats: AdminStats;
  serverNowMs?: number;
  initialTab?: AdminTab;
}

const MODULE_PERMISSION_FIELDS: Array<{
  key: keyof BusinessCategoryFeatures;
  label: string;
  group: "MODULES" | "CATALOG";
}> = [
  { key: "enableTablesKot", label: "Tables / Bays / Rooms", group: "MODULES" },
  { key: "enableKdsKitchen", label: "KDS / Job Queue", group: "MODULES" },
  { key: "enableOnlineOrders", label: "Online / Delivery Orders", group: "MODULES" },
  { key: "enableRecipes", label: "Recipes / BOM / Costing", group: "MODULES" },
  { key: "enableCrmLoyalty", label: "CRM / Loyalty / Coupons", group: "MODULES" },
  { key: "enableShiftClose", label: "Cash Register & Shift", group: "MODULES" },
  { key: "enablePurchases", label: "Purchases & Suppliers", group: "MODULES" },
  { key: "enableReturnExchange", label: "Returns & Exchange", group: "MODULES" },
  { key: "enableCreditLedger", label: "Credit / Udhaar Ledger", group: "MODULES" },
  { key: "enableExpenses", label: "Expenses Entry", group: "MODULES" },
  { key: "enableVoiceBilling", label: "Voice Billing Assistant", group: "MODULES" },
  { key: "enableBarcodeTags", label: "Barcode Label Printer", group: "MODULES" },
  { key: "hasSizeColor", label: "Size / Color Variants", group: "CATALOG" },
  { key: "hasExpiryBatch", label: "Expiry & Batch Tracking", group: "CATALOG" },
  { key: "hasLooseWeight", label: "Loose Weight (Decimal)", group: "CATALOG" },
  { key: "hasSerialImei", label: "Serial / IMEI / Warranty", group: "CATALOG" },
  { key: "hasShortcodes", label: "Quick Shortcodes (#101)", group: "CATALOG" },
  { key: "isServiceIndustry", label: "Service Mode (No Stock Lock)", group: "CATALOG" },
];

const PLATFORM_PERMISSION_FIELDS: Array<{
  key: "allowWebAccess" | "allowMobileAccess" | "allowDesktopAccess";
  label: string;
  shortLabel: string;
  hint: string;
}> = [
  {
    key: "allowWebAccess",
    label: "Web POS (Browser)",
    shortLabel: "Web",
    hint: "billbadshah.in browser login",
  },
  {
    key: "allowMobileAccess",
    label: "Mobile App (Android / Scanner)",
    shortLabel: "Mobile",
    hint: "Flutter app & staff login",
  },
  {
    key: "allowDesktopAccess",
    label: "Desktop Software (Windows)",
    shortLabel: "Desktop",
    hint: "PC offline / online billing app",
  },
];

async function resizeLogoFileToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const maxW = 280;
    const maxH = 140;
    const ratio = Math.min(1, maxW / (img.width || maxW), maxH / (img.height || maxH));
    const w = Math.max(24, Math.round(img.width * ratio));
    const h = Math.max(24, Math.round(img.height * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AdminConsoleClient({
  user,
  initialAdminPhone = null,
  initialStores,
  initialPlans,
  initialCategories,
  initialReminders = [],
  initialInquiries = [],
  initialStats,
  serverNowMs = 0,
  initialTab = "STORES",
}: AdminConsoleClientProps) {
  const router = useRouter();
  const [adminUser, setAdminUser] = useState({
    name: user.name,
    email: user.email,
    phone: initialAdminPhone ?? "",
  });
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [desktopSidebarHidden, setDesktopSidebarHidden] = useState(false);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [stores, setStores] = useState<StoreDTO[]>(initialStores);
  const [plans, setPlans] = useState<SubscriptionPlanDTO[]>(initialPlans);
  const [categories, setCategories] =
    useState<BusinessCategoryDTO[]>(initialCategories);
  const [reminders, setReminders] =
    useState<StoreReminderDTO[]>(initialReminders);
  const [inquiries, setInquiries] =
    useState<SalesInquiryDTO[]>(initialInquiries);
  const [updatingInqId, setUpdatingInqId] = useState<string | null>(null);
  const [deletingInqId, setDeletingInqId] = useState<string | null>(null);
  const [remForm, setRemForm] = useState({
    storeId: "ALL",
    type: "ANNOUNCEMENT",
    title: "",
    message: "",
    dueAt: "",
  });
  const [savingRem, setSavingRem] = useState(false);
  const [remMsg, setRemMsg] = useState<string | null>(null);
  const [catForm, setCatForm] = useState({
    code: "",
    name: "",
    shortLabel: "",
    description: "",
    productCategories: "General, Special Items, Combos",
    sizePresets: "Standard, Small, Medium, Large",
    unitPresets: "pcs, kg, pack, box",
    defaultHsn: "2106",
    defaultGstRate: "5",
    hasSizeColor: false,
    hasExpiryBatch: false,
    hasLooseWeight: true,
    hasSerialImei: false,
    hasKotTable: false,
    hasShortcodes: false,
    isServiceIndustry: false,
    enableTablesKot: false,
    enableKdsKitchen: false,
    enableOnlineOrders: false,
    enableRecipes: false,
    enableCrmLoyalty: true,
    enableShiftClose: true,
    enablePurchases: true,
    enableReturnExchange: true,
    enableCreditLedger: true,
    enableExpenses: true,
    enableVoiceBilling: true,
    enableBarcodeTags: true,
  });
  const [savingCat, setSavingCat] = useState(false);
  const [catMsg, setCatMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<AdminStats>(initialStats);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("ALL");

  // Create Store Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [onboardingReport, setOnboardingReport] = useState<{
    storeName: string;
    recipientEmail: string;
    recipientPhone: string;
    emailSent: boolean;
    emailError: string | null;
    smtpConfigured: boolean;
    smsSent: boolean;
    smsText: string;
    whatsappUrl: string;
    pdfFilename: string;
  } | null>(null);
  const [copiedSms, setCopiedSms] = useState(false);
  const [dialog, setDialog] = useState<{
    title: string;
    message: string;
    confirmLabel?: string;
    variant?: "danger" | "warning" | "info";
    alertOnly?: boolean;
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  // Store Bills / Invoices Modal (Cancel & Delete live without page refresh)
  const [billsStore, setBillsStore] = useState<StoreDTO | null>(null);
  const [storeBills, setStoreBills] = useState<InvoiceDTO[]>([]);
  const [billsLoading, setBillsLoading] = useState(false);
  const [billsError, setBillsError] = useState<string | null>(null);
  const [billsSearch, setBillsSearch] = useState("");
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceDTO | null>(null);

  // Manage Store Subscription, Category & Custom Permissions Modal
  const [subStore, setSubStore] = useState<StoreDTO | null>(null);
  const [subPlanId, setSubPlanId] = useState("");
  const [subStatus, setSubStatus] = useState<SubscriptionStatus>("ACTIVE");
  const [subCategoryCode, setSubCategoryCode] = useState("GENERAL");
  const [subLogoUrl, setSubLogoUrl] = useState("");
  const [subFeatureOverrides, setSubFeatureOverrides] =
    useState<Partial<BusinessCategoryFeatures> | null>(null);
  const [savingSub, setSavingSub] = useState(false);

  // Create / Edit Plan Modal
  const [planModalOpen, setPlanModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planBannerError, setPlanBannerError] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState({
    name: "",
    code: "",
    description: "",
    price: "499",
    interval: "MONTHLY" as PlanInterval,
    durationDays: "30",
    maxProducts: "5000",
    maxBillsPerMonth: "25000",
    allowWhatsapp: true,
    allowSms: true,
    allowCreditLedger: true,
    allowBarcodeTags: true,
    isActive: true,
  });

  const [form, setForm] = useState({
    name: "",
    category: "CLOTH_RETAIL" as StoreCategory,
    businessCategoryCode: "CLOTH_RETAIL",
    planId: initialPlans[1]?.id ?? initialPlans[0]?.id ?? "",
    ownerName: "",
    phone: "",
    city: "",
    state: "",
    address: "",
    gstin: "",
    upiId: "",
    logoUrl: "",
    invoicePrefix: "VBP",
    ownerEmail: "",
    ownerPassword: "",
    gstEnabled: true,
    taxInclusive: true,
    allowWebAccess: true,
    allowMobileAccess: true,
    allowDesktopAccess: true,
  });

  function switchTab(tab: AdminTab) {
    setActiveTab(tab);
    setMobileNavOpen(false);
    try {
      const nextPath =
        tab === "INQUIRIES"
          ? "/admin/inquiries"
          : tab === "ANALYSIS"
          ? "/admin/analysis"
          : tab === "STORES"
          ? "/admin"
          : `/admin?tab=${tab.toLowerCase()}`;
      window.history.replaceState(null, "", nextPath);
    } catch {
      // Ignore history API errors
    }
  }

  async function refreshStoresOnly() {
    setFetchError(null);
    const storesRes = await fetch("/api/admin/stores", { cache: "no-store" });
    const data = await storesRes.json().catch(() => ({}));
    if (!storesRes.ok) {
      setFetchError(data.error || "Failed to refresh stores.");
      return;
    }
    setStores(data.stores ?? []);
    if (data.stats) setStats(data.stats);
  }

  async function refreshAll() {
    setRefreshingAll(true);
    setFetchError(null);
    try {
      const opts: RequestInit = { cache: "no-store" };
      const [storesRes, plansRes, catsRes, remRes, inqRes] = await Promise.all([
        fetch("/api/admin/stores", opts),
        fetch("/api/admin/plans", opts),
        fetch("/api/admin/categories", opts),
        fetch("/api/admin/reminders", opts),
        fetch("/api/admin/inquiries", opts),
      ]);
      const failed: string[] = [];
      if (storesRes.ok) {
        const data = await storesRes.json();
        setStores(data.stores ?? []);
        if (data.stats) setStats(data.stats);
      } else {
        failed.push("Stores");
      }
      if (plansRes.ok) {
        const data = await plansRes.json();
        setPlans(data.plans ?? []);
      } else {
        failed.push("Plans");
      }
      if (catsRes.ok) {
        const data = await catsRes.json();
        setCategories(data.categories ?? []);
      } else {
        failed.push("Categories");
      }
      if (remRes.ok) {
        const data = await remRes.json();
        setReminders(data.reminders ?? []);
      } else {
        failed.push("Notices");
      }
      if (inqRes.ok) {
        const data = await inqRes.json();
        setInquiries(data.inquiries ?? []);
      } else {
        failed.push("Inquiries");
      }
      if (failed.length > 0) {
        setFetchError(`Some admin sections failed to refresh (${failed.join(", ")}). Please retry.`);
      }
    } catch {
      setFetchError("Network error fetching live admin data. Please retry.");
    } finally {
      setRefreshingAll(false);
    }
  }

  async function openStoreBillsModal(store: StoreDTO) {
    setBillsStore(store);
    setStoreBills([]);
    setBillsSearch("");
    setBillsError(null);
    setBillsLoading(true);
    try {
      const res = await fetch(`/api/admin/stores/${store.id}/invoices`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBillsError(data.error || "Could not load store bills.");
      } else {
        setStoreBills(data.invoices ?? []);
      }
    } catch {
      setBillsError("Network error loading store bills.");
    } finally {
      setBillsLoading(false);
    }
  }

  function openCreateStoreFromInquiry(inq: SalesInquiryDTO) {
    setFormError(null);
    const bt = inq.businessType.toLowerCase();
    const matchedCat =
      categories.find((c) => {
        const hay = `${c.code} ${c.name} ${c.shortLabel}`.toLowerCase();
        if (bt.includes("cloth") || bt.includes("garment") || bt.includes("saree"))
          return hay.includes("cloth");
        if (bt.includes("grocery") || bt.includes("kirana"))
          return hay.includes("grocery");
        if (bt.includes("restaurant") || bt.includes("cafe") || bt.includes("kitchen"))
          return hay.includes("restaurant") || hay.includes("cafe");
        if (bt.includes("medical") || bt.includes("pharma"))
          return hay.includes("medical") || hay.includes("pharma");
        if (bt.includes("salon") || bt.includes("spa"))
          return hay.includes("salon");
        if (bt.includes("clinic") || bt.includes("pathology"))
          return hay.includes("clinic");
        if (bt.includes("electronic") || bt.includes("mobile"))
          return hay.includes("electronic");
        if (bt.includes("hardware") || bt.includes("paint"))
          return hay.includes("hardware");
        if (bt.includes("sweet") || bt.includes("bakery"))
          return hay.includes("sweet") || hay.includes("bakery");
        if (bt.includes("jewel"))
          return hay.includes("jewel");
        if (bt.includes("garage") || bt.includes("repair"))
          return hay.includes("repair") || hay.includes("garage");
        return false;
      }) ??
      categories.find((c) => c.code === "GENERAL") ??
      categories[0];

    const defaultCode = matchedCat?.code ?? "GENERAL";
    const baseCat: StoreCategory =
      defaultCode === "CLOTH_RETAIL"
        ? "CLOTH_RETAIL"
        : defaultCode === "GROCERY"
        ? "GROCERY"
        : "GENERAL";
    const shopLabel = inq.businessName || `${inq.name} Store`;
    const prefix =
      shopLabel
        .replace(/[^a-zA-Z]/g, "")
        .slice(0, 3)
        .toUpperCase() || "VBP";

    setForm({
      name: shopLabel,
      category: baseCat,
      businessCategoryCode: defaultCode,
      planId: plans[1]?.id ?? plans[0]?.id ?? "",
      ownerName: inq.name,
      phone: inq.phone,
      city: inq.city ?? "",
      state: inq.state ?? "",
      address: "",
      gstin: "",
      upiId: "",
      logoUrl: "",
      invoicePrefix: prefix,
      ownerEmail: inq.email ?? "",
      ownerPassword: "",
      gstEnabled: (matchedCat?.defaultGstRate ?? 5) > 0,
      taxInclusive: true,
      allowWebAccess: true,
      allowMobileAccess: true,
      allowDesktopAccess: true,
    });
    setModalOpen(true);
  }

  function openCreateStoreModal() {
    setFormError(null);
    const defaultCat =
      categories.find((c) => c.code === "CLOTH_RETAIL") ?? categories[0];
    const defaultCode = defaultCat?.code ?? "CLOTH_RETAIL";
    const baseCat: StoreCategory =
      defaultCode === "CLOTH_RETAIL"
        ? "CLOTH_RETAIL"
        : defaultCode === "GROCERY"
        ? "GROCERY"
        : "GENERAL";
    setForm({
      name: "",
      category: baseCat,
      businessCategoryCode: defaultCode,
      planId: plans[1]?.id ?? plans[0]?.id ?? "",
      ownerName: "",
      phone: "",
      city: "",
      state: "",
      address: "",
      gstin: "",
      upiId: "",
      logoUrl: "",
      invoicePrefix: "VBP",
      ownerEmail: "",
      ownerPassword: "",
      gstEnabled: (defaultCat?.defaultGstRate ?? 5) > 0,
      taxInclusive: true,
      allowWebAccess: true,
      allowMobileAccess: true,
      allowDesktopAccess: true,
    });
    setModalOpen(true);
  }

  async function handleCreateStore(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const trimmedName = form.name.trim();
    const trimmedOwner = form.ownerName.trim();
    const trimmedPhone = form.phone.trim();
    const normalizedEmail = form.ownerEmail.trim().toLowerCase();

    if (!trimmedName) {
      setFormError("Please enter the Shop / Business Name.");
      return;
    }
    if (!trimmedOwner) {
      setFormError("Please enter the Owner Name.");
      return;
    }
    if (!trimmedPhone || trimmedPhone.length < 7) {
      setFormError("Please enter a valid phone number.");
      return;
    }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFormError("Please enter a valid unique Login Email address.");
      return;
    }
    if (form.ownerPassword.length < 6) {
      setFormError("Password must be at least 6 characters long.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          name: trimmedName,
          ownerName: trimmedOwner,
          phone: trimmedPhone,
          ownerEmail: normalizedEmail,
          featureOverrides: {
            allowWebAccess: form.allowWebAccess,
            allowMobileAccess: form.allowMobileAccess,
            allowDesktopAccess: form.allowDesktopAccess,
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "Failed to create store.");
        return;
      }
      await refreshStoresOnly();
      setModalOpen(false);
      if (data.notification) {
        setOnboardingReport({
          storeName: trimmedName,
          recipientEmail: data.notification.recipientEmail || normalizedEmail,
          recipientPhone: data.notification.recipientPhone || trimmedPhone,
          emailSent: Boolean(data.notification.emailSent),
          emailError: data.notification.emailError ?? null,
          smtpConfigured: Boolean(data.notification.smtpConfigured),
          smsSent: Boolean(data.notification.smsSent),
          smsText: data.notification.smsText || "",
          whatsappUrl: data.notification.whatsappUrl || "",
          pdfFilename: data.notification.pdfFilename || "Welcome-Kit.pdf",
        });
        setCopiedSms(false);
      }
      setForm({
        name: "",
        category: "CLOTH_RETAIL",
        businessCategoryCode: "CLOTH_RETAIL",
        planId: plans[1]?.id ?? plans[0]?.id ?? "",
        ownerName: "",
        phone: "",
        city: "",
        state: "",
        address: "",
        gstin: "",
        upiId: "",
        logoUrl: "",
        invoicePrefix: "VBP",
        ownerEmail: "",
        ownerPassword: "",
        gstEnabled: true,
        taxInclusive: true,
        allowWebAccess: true,
        allowMobileAccess: true,
        allowDesktopAccess: true,
      });
    } catch {
      setFormError("Network error while creating store.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenPos(storeId: string) {
    setOpeningId(storeId);
    try {
      const res = await fetch(`/api/admin/stores/${storeId}/open`, {
        method: "POST",
      });
      if (res.ok) {
        router.push("/pos");
        router.refresh();
      }
    } finally {
      setOpeningId(null);
    }
  }

  async function handleToggleActive(store: StoreDTO) {
    setFetchError(null);
    const nextActive = !store.isActive;
    setStores((prev) =>
      prev.map((s) => (s.id === store.id ? { ...s, isActive: nextActive } : s))
    );
    const res = await fetch(`/api/admin/stores/${store.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: nextActive }),
    });
    if (res.ok) {
      await refreshStoresOnly();
    } else {
      setStores((prev) =>
        prev.map((s) => (s.id === store.id ? { ...s, isActive: store.isActive } : s))
      );
      setFetchError(`Failed to update active status for "${store.name}".`);
    }
  }

  function handleDeleteStore(store: StoreDTO) {
    setDialog({
      title: `Delete "${store.name}" Permanently?`,
      message:
        "This removes its staff, products, bills, and ledger records permanently. This action cannot be undone.",
      confirmLabel: "Delete Store",
      variant: "danger",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/stores/${store.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          setStores((prev) => prev.filter((s) => s.id !== store.id));
          setDialog(null);
          await refreshStoresOnly();
        } else {
          const data = await res.json().catch(() => ({}));
          setDialog({
            title: "Could Not Delete Store",
            message: data.error || "Failed to delete store.",
            variant: "warning",
            alertOnly: true,
            onConfirm: () => setDialog(null),
          });
        }
      },
    });
  }

  function handleClearAllDummyData() {
    setDialog({
      title: "Remove All Dummy & Demo Data?",
      message:
        "Remove ALL dummy stores, demo staff, demo products, bills, and customer accounts?\n\nONLY your Super Admin account, Subscription Plans, and Business Categories will be kept.",
      confirmLabel: "Remove Dummy Data",
      variant: "danger",
      onConfirm: async () => {
        const res = await fetch("/api/admin/cleanup-dummy", { method: "POST" });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          await refreshAll();
          setDialog({
            title: "Dummy Data Removed",
            message: `Cleaned ${data.deletedStores ?? 0} store(s) and ${data.deletedUsers ?? 0} store user(s). Only Super Admin remains!`,
            variant: "info",
            alertOnly: true,
            onConfirm: () => setDialog(null),
          });
        } else {
          setDialog({
            title: "Cleanup Failed",
            message: data.error || "Failed to remove dummy data.",
            variant: "warning",
            alertOnly: true,
            onConfirm: () => setDialog(null),
          });
        }
      },
    });
  }

  function openSubscriptionModal(store: StoreDTO) {
    setSubStore(store);
    setSubPlanId(store.planId ?? plans[0]?.id ?? "");
    setSubStatus(store.subscriptionStatus);
    setSubCategoryCode(store.businessCategoryCode || store.category);
    setSubLogoUrl(store.logoUrl ?? "");
    setSubFeatureOverrides(
      store.featureOverrides ? { ...store.featureOverrides } : null
    );
  }

  function getResolvedModalFeatures(): BusinessCategoryFeatures {
    const cat = categories.find((c) => c.code === subCategoryCode);
    const plan = plans.find((p) => p.id === subPlanId);
    const base = normalizeCategoryFeatures(cat?.features);
    const withPlan: BusinessCategoryFeatures = {
      ...base,
      enableCreditLedger:
        base.enableCreditLedger && (plan?.allowCreditLedger ?? true),
      enableBarcodeTags:
        base.enableBarcodeTags && (plan?.allowBarcodeTags ?? true),
    };
    if (!subFeatureOverrides) return withPlan;
    return normalizeCategoryFeatures(subFeatureOverrides, withPlan);
  }

  function toggleSubFeature(key: keyof BusinessCategoryFeatures) {
    const current = getResolvedModalFeatures();
    const nextVal = !Boolean(current[key]);
    setSubFeatureOverrides((prev) => ({
      ...(prev ?? {}),
      [key]: nextVal,
      ...(key === "enableTablesKot" ? { hasKotTable: nextVal } : {}),
    }));
  }

  async function handleSaveSubscription(extendDays?: number) {
    if (!subStore) return;
    setSavingSub(true);
    const mappedCategory: StoreCategory =
      subCategoryCode === "CLOTH_RETAIL"
        ? "CLOTH_RETAIL"
        : subCategoryCode === "GROCERY"
        ? "GROCERY"
        : "GENERAL";
    try {
      const res = await fetch(`/api/admin/stores/${subStore.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: subPlanId || undefined,
          subscriptionStatus: subStatus,
          category: mappedCategory,
          businessCategoryCode: subCategoryCode,
          logoUrl: subLogoUrl.trim() || "",
          featureOverrides: subFeatureOverrides,
          ...(extendDays ? { extendDays } : {}),
        }),
      });
      if (res.ok) {
        await refreshAll();
        setSubStore(null);
      }
    } finally {
      setSavingSub(false);
    }
  }

  async function handleQuickRenew(storeId: string, days: number) {
    const res = await fetch(`/api/admin/stores/${storeId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ extendDays: days, subscriptionStatus: "ACTIVE" }),
    });
    if (res.ok) await refreshAll();
  }

  async function handleSendReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!remForm.title.trim() || !remForm.message.trim()) return;
    setSavingRem(true);
    setRemMsg(null);
    try {
      const res = await fetch("/api/admin/reminders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(remForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setRemMsg(data.error || "Failed to send reminder.");
        return;
      }
      setRemForm({
        storeId: "ALL",
        type: "ANNOUNCEMENT",
        title: "",
        message: "",
        dueAt: "",
      });
      setRemMsg("Reminder pushed to store Web & Mobile POS.");
      await refreshAll();
    } finally {
      setSavingRem(false);
    }
  }

  async function handleReminderAction(
    id: string,
    action: "DONE" | "DISMISSED" | "DELETE"
  ) {
    if (action === "DELETE") {
      await fetch(`/api/admin/reminders?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
    } else {
      await fetch("/api/admin/reminders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: action }),
      });
    }
    await refreshAll();
  }

  function openCreatePlanModal() {
    setEditingPlanId(null);
    setPlanError(null);
    setPlanForm({
      name: "",
      code: "",
      description: "",
      price: "499",
      interval: "MONTHLY",
      durationDays: "30",
      maxProducts: "5000",
      maxBillsPerMonth: "25000",
      allowWhatsapp: true,
      allowSms: true,
      allowCreditLedger: true,
      allowBarcodeTags: true,
      isActive: true,
    });
    setPlanModalOpen(true);
  }

  function openEditPlanModal(plan: SubscriptionPlanDTO) {
    setEditingPlanId(plan.id);
    setPlanError(null);
    setPlanForm({
      name: plan.name,
      code: plan.code,
      description: plan.description ?? "",
      price: String(plan.price),
      interval: plan.interval,
      durationDays: String(plan.durationDays),
      maxProducts: String(plan.maxProducts),
      maxBillsPerMonth: String(plan.maxBillsPerMonth),
      allowWhatsapp: plan.allowWhatsapp,
      allowSms: plan.allowSms,
      allowCreditLedger: plan.allowCreditLedger,
      allowBarcodeTags: plan.allowBarcodeTags,
      isActive: plan.isActive,
    });
    setPlanModalOpen(true);
  }

  async function handleSavePlan(e: React.FormEvent) {
    e.preventDefault();
    setPlanError(null);
    setSavingPlan(true);
    try {
      const url = editingPlanId
        ? `/api/admin/plans/${editingPlanId}`
        : "/api/admin/plans";
      const method = editingPlanId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...planForm,
          price: Number(planForm.price) || 0,
          durationDays: Number(planForm.durationDays) || 30,
          maxProducts: Number(planForm.maxProducts) || 1000,
          maxBillsPerMonth: Number(planForm.maxBillsPerMonth) || 5000,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPlanError(data.error || "Failed to save plan.");
        return;
      }
      await refreshAll();
      setPlanModalOpen(false);
    } catch {
      setPlanError("Network error while saving plan.");
    } finally {
      setSavingPlan(false);
    }
  }

  function handleDeletePlan(plan: SubscriptionPlanDTO) {
    setPlanBannerError(null);
    setDialog({
      title: `Delete Subscription Plan "${plan.name}"?`,
      message: `Are you sure you want to delete subscription plan "${plan.name}"?`,
      confirmLabel: "Delete Plan",
      variant: "danger",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/plans/${plan.id}`, {
          method: "DELETE",
        });
        const data = await res.json();

        if (res.status === 409 && data.requiresForce) {
          setDialog({
            title: "Plan Currently Assigned",
            message: `${data.error}\n\nUnassign this plan from those ${data.assignedCount} store(s) and delete it?`,
            confirmLabel: "Unassign & Delete",
            variant: "warning",
            onConfirm: async () => {
              const forceRes = await fetch(
                `/api/admin/plans/${plan.id}?force=true`,
                { method: "DELETE" }
              );
              setDialog(null);
              if (forceRes.ok) {
                await refreshAll();
              } else {
                const forceData = await forceRes.json().catch(() => ({}));
                setPlanBannerError(forceData.error || "Failed to delete plan.");
              }
            },
          });
          return;
        }

        setDialog(null);
        if (!res.ok) {
          setPlanBannerError(data.error || "Failed to delete plan.");
          return;
        }
        await refreshAll();
      },
    });
  }

  async function handleTogglePlanFeature(
    plan: SubscriptionPlanDTO,
    field:
      | "allowWhatsapp"
      | "allowSms"
      | "allowCreditLedger"
      | "allowBarcodeTags"
      | "isActive"
  ) {
    const res = await fetch(`/api/admin/plans/${plan.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !plan[field] }),
    });
    if (res.ok) {
      await refreshAll();
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const estimatedMrr = stores.reduce((sum, s) => {
    if (!s.isActive || s.subscriptionStatus !== "ACTIVE" || !s.plan) return sum;
    const monthly =
      s.plan.interval === "YEARLY"
        ? s.plan.price / 12
        : s.plan.interval === "LIFETIME"
        ? 0
        : s.plan.price;
    return sum + monthly;
  }, 0);

  const getStoreDaysLeft = (s: StoreDTO) => {
    if (!s.planExpiresAt || !serverNowMs) return null;
    return Math.ceil(
      (new Date(s.planExpiresAt).getTime() - serverNowMs) / 86400000
    );
  };

  const watchlistStores = stores.filter((s) => {
    const dl = getStoreDaysLeft(s);
    return (
      !s.isActive ||
      s.subscriptionStatus === "EXPIRED" ||
      s.subscriptionStatus === "SUSPENDED" ||
      s.subscriptionStatus === "TRIAL" ||
      (dl !== null && dl <= 7)
    );
  });

  const pendingRemindersCount = reminders.filter(
    (r) => r.status === "PENDING"
  ).length;
  const newInquiriesCount = inquiries.filter((i) => i.status === "NEW").length;

  async function handleUpdateInquiryStatus(id: string, status: InquiryStatus) {
    setUpdatingInqId(id);
    try {
      const res = await fetch("/api/admin/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (res.ok) {
        const data = await res.json();
        setInquiries((prev) =>
          prev.map((row) => (row.id === id ? data.inquiry : row))
        );
      }
    } finally {
      setUpdatingInqId(null);
    }
  }

  async function handleDeleteInquiry(id: string) {
    setDeletingInqId(id);
    try {
      const res = await fetch(
        `/api/admin/inquiries?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setInquiries((prev) => prev.filter((row) => row.id !== id));
      }
    } finally {
      setDeletingInqId(null);
    }
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    shortLabel: string;
    icon: typeof StoreIcon;
    count?: number;
    badge?: number;
    section: "OPS" | "CONFIG";
  }> = [
    {
      id: "STORES",
      label: "Stores & Tenants",
      shortLabel: "Stores",
      icon: StoreIcon,
      count: stores.length,
      section: "OPS",
    },
    {
      id: "INQUIRIES",
      label: "Inquiries & Leads",
      shortLabel: "Inquiries",
      icon: Inbox,
      count: inquiries.length,
      badge: newInquiriesCount,
      section: "OPS",
    },
    {
      id: "ANALYSIS",
      label: "Page Analysis",
      shortLabel: "Analysis",
      icon: BarChart3,
      section: "OPS",
    },
    {
      id: "REMINDERS",
      label: "Renewals & Notices",
      shortLabel: "Alerts",
      icon: Bell,
      badge: watchlistStores.length + pendingRemindersCount,
      section: "OPS",
    },
    {
      id: "CATEGORIES",
      label: "Industry Verticals",
      shortLabel: "Verticals",
      icon: Layers,
      count: categories.length,
      section: "CONFIG",
    },
    {
      id: "PLANS",
      label: "Subscription Plans",
      shortLabel: "Plans",
      icon: Crown,
      count: plans.length,
      section: "CONFIG",
    },
    {
      id: "LICENSES",
      label: "1-Year Activation Keys",
      shortLabel: "Keys",
      icon: KeyRound,
      section: "CONFIG",
    },
    {
      id: "UPDATES",
      label: "Desktop Updates",
      shortLabel: "Updates",
      icon: DownloadCloud,
      section: "CONFIG",
    },
    {
      id: "MAINTENANCE",
      label: "Maintenance Mode",
      shortLabel: "Maintenance",
      icon: Wrench,
      section: "CONFIG",
    },
    {
      id: "SETTINGS",
      label: "Admin Settings",
      shortLabel: "Settings",
      icon: Settings,
      section: "CONFIG",
    },
  ];

  const filteredStores = stores.filter((s) => {
    const resolved = resolveStoreCategoryMeta(s, categories);
    const matchesCat =
      catFilter === "ALL" ||
      s.category === catFilter ||
      resolved.code === catFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.ownerName.toLowerCase().includes(q) ||
      s.phone.includes(q) ||
      (s.city ?? "").toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const activeNavMeta = navItems.find((n) => n.id === activeTab) ?? navItems[0];

  const renderSidebarLinks = () => (
    <div className="space-y-5">
      <div>
        <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Platform Operations
        </div>
        <div className="mt-2 space-y-1">
          {navItems
            .filter((item) => item.section === "OPS")
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    isActive
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  <span className="flex items-center gap-1">
                    {typeof item.badge === "number" && item.badge > 0 && (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-slate-950">
                        {item.badge}
                      </span>
                    )}
                    {typeof item.count === "number" && (
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          isActive
                            ? "bg-black/20 text-white"
                            : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
        </div>
      </div>

      <div>
        <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Configuration
        </div>
        <div className="mt-2 space-y-1">
          {navItems
            .filter((item) => item.section === "CONFIG")
            .map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => switchTab(item.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    isActive
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-slate-300 hover:bg-slate-900 hover:text-white"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === "number" && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                        isActive
                          ? "bg-black/20 text-white"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      <div>
        <div className="px-3 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
          Public Pages
        </div>
        <div className="mt-2 space-y-1">
          <Link
            href="/"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-emerald-400" />
              Landing Page
            </span>
            <ExternalLink className="h-3 w-3 text-slate-500" />
          </Link>
          <Link
            href="/inquiry"
            target="_blank"
            className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <Inbox className="h-4 w-4 text-amber-400" />
              Public Inquiry Form
            </span>
            <ExternalLink className="h-3 w-3 text-slate-500" />
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#F4F6F9]">
      {/* Slim Top SaaS Command Header */}
      <header className="z-30 shrink-0 border-b border-slate-800 bg-slate-950 text-white shadow-md">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setDesktopSidebarHidden((v) => !v)}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-800 hover:text-white cursor-pointer"
              title={desktopSidebarHidden ? "Show Sidebar" : "Hide Sidebar"}
            >
              {desktopSidebarHidden ? (
                <PanelLeftOpen className="h-4 w-4 text-emerald-400" />
              ) : (
                <PanelLeftClose className="h-4 w-4 text-slate-300" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-slate-800 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800 lg:hidden cursor-pointer"
              aria-label="Open admin menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <BrandLogo sizeClass="h-9 w-9" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-sm font-bold tracking-tight sm:text-base">
                  BillBadshah Control Tower
                </h1>
                <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 sm:inline-block">
                  SUPER ADMIN
                </span>
              </div>
              <p className="hidden truncate text-[11px] text-slate-400 md:block">
                {activeNavMeta.label} &middot; {BRAND_CONFIG.websiteLabel} &middot;{" "}
                {BRAND_CONFIG.supportPhone}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className="hidden items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 sm:inline-flex"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-400" />
              Website
            </Link>
            <button
              type="button"
              onClick={refreshAll}
              disabled={refreshingAll}
              title="Refresh all stores, inquiries & plans"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingAll ? "animate-spin" : ""}`}
              />
              <span className="hidden md:inline">Refresh</span>
            </button>
            {activeTab !== "ANALYSIS" && (
            <button
              type="button"
              onClick={() =>
                activeTab === "PLANS"
                  ? openCreatePlanModal()
                  : openCreateStoreModal()
              }
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm transition hover:bg-emerald-400 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">
                {activeTab === "PLANS" ? "Create Plan" : "Create Billing Store"}
              </span>
              <span className="sm:hidden">New</span>
            </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* Desktop Persistent Admin Sidebar */}
        {!desktopSidebarHidden && (
        <aside className="hidden w-60 shrink-0 flex-col justify-between overflow-y-auto border-r border-slate-800 bg-slate-950 px-3 py-5 text-slate-200 lg:flex">
          {renderSidebarLinks()}

          <button
            type="button"
            onClick={() => switchTab("SETTINGS")}
            className="mt-6 w-full rounded-2xl border border-slate-800 bg-slate-900/80 p-3 text-left text-[11px] transition hover:border-emerald-500/40 hover:bg-slate-900 cursor-pointer"
            title="Open Super Admin Email & Password Settings"
          >
            <div className="flex items-center justify-between gap-2 font-bold text-white">
              <span className="flex items-center gap-2 min-w-0">
                <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{adminUser.name}</span>
              </span>
              <Settings className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </div>
            <div className="mt-0.5 truncate text-slate-400">{adminUser.email}</div>
            <div className="mt-2 border-t border-slate-800 pt-2 text-[10px] text-emerald-400 font-semibold">
              Change Email / Password &rarr;
            </div>
          </button>
        </aside>
        )}

        {/* Mobile Drawer Sidebar */}
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
              onClick={() => setMobileNavOpen(false)}
            />
            <div className="relative z-10 flex w-72 max-w-[85vw] flex-col justify-between overflow-y-auto bg-slate-950 px-3.5 py-4 text-slate-200 shadow-2xl">
              <div>
                <div className="mb-4 flex items-center justify-between border-b border-slate-800 pb-3">
                  <BrandLogo
                    sizeClass="h-8 w-8"
                    showWordmark
                    wordmarkSize="text-base"
                    subtitle="Super Admin"
                  />
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {renderSidebarLinks()}
              </div>
              <button
                type="button"
                onClick={() => switchTab("SETTINGS")}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 p-3 text-left text-[11px] cursor-pointer"
              >
                <div className="font-bold text-white">{adminUser.name}</div>
                <div className="truncate text-slate-400">{adminUser.email}</div>
                <div className="mt-1 text-[10px] font-semibold text-emerald-400">
                  Admin Settings &rarr;
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-7xl space-y-6">
            {/* Mobile / Tablet Quick Tab Strip */}
            <div className="flex gap-2 overflow-x-auto pb-1 lg:hidden">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => switchTab(item.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition cursor-pointer ${
                      isActive
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{item.shortLabel}</span>
                    {typeof item.badge === "number" && item.badge > 0 ? (
                      <span className="rounded-full bg-amber-400 px-1.5 py-0.2 text-[10px] font-extrabold text-slate-950">
                        {item.badge}
                      </span>
                    ) : typeof item.count === "number" ? (
                      <span className="text-[10px] opacity-75">
                        ({item.count})
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* SaaS Platform KPIs */}
            {activeTab !== "ANALYSIS" && (
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3.5 xl:grid-cols-5">
              <button
                type="button"
                onClick={() => switchTab("STORES")}
                className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
                  activeTab === "STORES"
                    ? "border-indigo-300 bg-white ring-2 ring-indigo-500/15"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Active Workspaces</span>
                  <Building2 className="h-4 w-4 text-indigo-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {stats.activeStores}
                  <span className="text-sm font-semibold text-slate-400">
                    /{stats.totalStores}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-emerald-600">
                  Live Web &amp; App Tenants
                </div>
              </button>

              <button
                type="button"
                onClick={() => switchTab("INQUIRIES")}
                className={`text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
                  activeTab === "INQUIRIES"
                    ? "border-emerald-400 bg-emerald-50/70 ring-2 ring-emerald-500/20"
                    : "border-emerald-200 bg-emerald-50/40 hover:border-emerald-300 hover:bg-emerald-50/70"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                  <span>Inquiries &amp; Leads</span>
                  <Inbox className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 flex items-baseline gap-2 text-2xl font-extrabold text-emerald-950 tabular-nums">
                  <span>{inquiries.length}</span>
                  {newInquiriesCount > 0 && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                      {newInquiriesCount} New
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-emerald-700">
                  View &amp; convert leads →
                </div>
              </button>

              <button
                type="button"
                onClick={() => switchTab("ANALYSIS")}
                className="text-left rounded-2xl border border-sky-200 bg-sky-50/40 p-4 shadow-xs transition hover:border-sky-300 hover:bg-sky-50/70 cursor-pointer"
              >
                <div className="flex items-center justify-between text-xs font-semibold text-sky-800">
                  <span>Page Analysis</span>
                  <BarChart3 className="h-4 w-4 text-sky-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-sky-950">
                  Opens · Search
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-sky-700">
                  Who opened, searched, locations →
                </div>
              </button>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Est. Monthly MRR</span>
                  <TrendingUp className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatINR(estimatedMrr)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  Recurring subscription run-rate
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                  <span>Platform GTV</span>
                  <CheckCircle2 className="h-4 w-4 text-teal-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
                  {formatINR(stats.totalRevenue)}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {stats.totalBills.toLocaleString()} paid invoices
                </div>
              </div>

              <button
                type="button"
                onClick={() => switchTab("REMINDERS")}
                className={`col-span-2 xl:col-span-1 text-left rounded-2xl border p-4 shadow-xs transition cursor-pointer ${
                  activeTab === "REMINDERS"
                    ? "border-amber-400 bg-amber-50 ring-2 ring-amber-500/20"
                    : "border-amber-200 bg-amber-50/70 hover:border-amber-300 hover:bg-amber-50"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-semibold text-amber-800">
                  <span>Renewals &amp; Alerts</span>
                  <Bell className="h-4 w-4 text-amber-600" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-amber-950 tabular-nums">
                  {watchlistStores.length}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-amber-700">
                  {pendingRemindersCount} active notices · {categories.length} verticals →
                </div>
              </button>
            </div>
            )}

        {fetchError && (
          <div className="mb-4 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-800">
            <span>{fetchError}</span>
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="rounded-lg bg-rose-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-rose-700 cursor-pointer"
            >
              Retry Fetch
            </button>
          </div>
        )}

        {activeTab === "STORES" ? (
          <>
            {/* Industry Vertical Filter Strip */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCatFilter("ALL")}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                  catFilter === "ALL"
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                All Industries ({stores.length})
              </button>
              {categories.map((cat) => {
                const count = stores.filter(
                  (s) =>
                    s.businessCategoryCode === cat.code ||
                    s.category === cat.code
                ).length;
                return (
                  <button
                    key={cat.code}
                    type="button"
                    onClick={() =>
                      setCatFilter((prev) =>
                        prev === cat.code ? "ALL" : cat.code
                      )
                    }
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      catFilter === cat.code
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {cat.shortLabel} {count > 0 ? `(${count})` : ""}
                  </button>
                );
              })}
            </div>

            {onboardingReport && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-xs space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-sm font-bold text-emerald-950">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Store Created: {onboardingReport.storeName}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-700">
                      {onboardingReport.emailSent ? (
                        <>
                          Welcome Email with <strong>{onboardingReport.pdfFilename}</strong>{" "}
                          sent to <strong>{onboardingReport.recipientEmail}</strong> ✓
                        </>
                      ) : (
                        <span className="text-amber-800 font-semibold">
                          Store activated, but SMTP Email not sent:{" "}
                          {onboardingReport.emailError ||
                            "Set SMTP_USER & SMTP_PASS in .env"}
                        </span>
                      )}
                      {onboardingReport.smsSent && (
                        <span className="ml-2 font-semibold text-emerald-700">
                          &middot; Welcome SMS sent ✓
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnboardingReport(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700 cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(onboardingReport.smsText);
                      setCopiedSms(true);
                      setTimeout(() => setCopiedSms(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <MessageSquare className="h-3.5 w-3.5 text-indigo-600" />
                    {copiedSms ? "Welcome SMS Copied ✓" : "Copy Welcome SMS"}
                  </button>
                  {onboardingReport.whatsappUrl && (
                    <a
                      href={onboardingReport.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Send Details on WhatsApp
                    </a>
                  )}
                  {!onboardingReport.emailSent && (
                    <button
                      type="button"
                      onClick={() => switchTab("SETTINGS")}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                    >
                      Open SMTP Settings &rarr;
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Filter & Search Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
              <div className="relative flex-1 min-w-[140px]">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search client stores by name, owner, phone or city..."
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-600"
                />
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>
                  Showing <strong>{filteredStores.length}</strong> stores
                </span>
                {stores.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClearAllDummyData()}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    title="Delete all dummy/demo stores & keep only Super Admin"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove All Dummy Data
                  </button>
                )}
              </div>
            </div>

            {/* Stores Grid */}
            {filteredStores.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <StoreIcon className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    No Client Stores Found
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    Create your first client business workspace with strict industry &amp; module permissions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateStoreModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Plus className="h-4 w-4" /> Create Billing Store
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredStores.map((store) => {
                  const catMeta = resolveStoreCategoryMeta(store, categories);
                  const daysLeft = getStoreDaysLeft(store);
                  const expStr = store.planExpiresAt
                    ? formatDate(store.planExpiresAt)
                    : "No expiry";
                  const maxProd = store.plan?.maxProducts ?? 0;
                  const usedProd = store._count?.products ?? 0;
                  const maxBills = store.plan?.maxBillsPerMonth ?? 0;
                  const monthBills = store._count?.monthlyInvoices ?? 0;
                  const customOverrideCount = store.featureOverrides
                    ? Object.keys(store.featureOverrides).length
                    : 0;
                  const enabledCount = MODULE_PERMISSION_FIELDS.filter(
                    (f) => f.group === "MODULES" && catMeta.features[f.key]
                  ).length;
                  const cleanWaPhone = store.phone.replace(/\D/g, "");
                  const waHref =
                    cleanWaPhone.length >= 10
                      ? `https://wa.me/${
                          cleanWaPhone.length === 10
                            ? `91${cleanWaPhone}`
                            : cleanWaPhone
                        }?text=${encodeURIComponent(
                          `Hello ${store.ownerName}, reminder for your BillBadshah POS store "${store.name}" (${store.plan?.name ?? "Plan"} - ${store.subscriptionStatus}, valid till ${expStr}). Please renew to avoid interruption.`
                        )}`
                      : null;

                  return (
                    <div
                      key={store.id}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-slate-300 hover:shadow-md"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${catMeta.badgeColor}`}
                            >
                              {catMeta.shortLabel}
                            </span>
                            {customOverrideCount > 0 && (
                              <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">
                                Custom Perms ({customOverrideCount})
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(store)}
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold cursor-pointer ${
                              store.isActive
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-rose-50 text-rose-700"
                            }`}
                          >
                            {store.isActive ? (
                              <>
                                <PlayCircle className="h-3 w-3" /> Active
                              </>
                            ) : (
                              <>
                                <PauseCircle className="h-3 w-3" /> Paused
                              </>
                            )}
                          </button>
                        </div>

                        <h3 className="mt-3 text-lg font-bold text-slate-900">
                          {store.name}
                        </h3>
                        <p className="text-xs text-slate-500">
                          Owner:{" "}
                          <strong className="text-slate-700">
                            {store.ownerName}
                          </strong>{" "}
                          · {store.phone}
                        </p>

                        {/* Subscription & Permissions Bar */}
                        <div className="mt-2.5 flex items-center justify-between rounded-xl border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-[11px]">
                          <div className="flex items-center gap-1.5">
                            <Crown className="h-3.5 w-3.5 text-indigo-600" />
                            <span className="font-bold text-indigo-900">
                              {store.plan?.name || "No Plan"}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.2 text-[9.5px] font-bold ${
                                store.subscriptionStatus === "ACTIVE"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : store.subscriptionStatus === "TRIAL"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-rose-100 text-rose-800"
                              }`}
                            >
                              {store.subscriptionStatus}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openSubscriptionModal(store)}
                            className="inline-flex items-center gap-1 font-bold text-indigo-700 hover:underline cursor-pointer"
                          >
                            <Sliders className="h-3 w-3" /> Perms &amp; Plan
                          </button>
                        </div>

                        <div className="mt-1.5 flex items-center justify-between px-1 text-[10.5px]">
                          <span
                            className={`font-semibold ${
                              daysLeft !== null && daysLeft <= 0
                                ? "text-rose-600"
                                : daysLeft !== null && daysLeft <= 7
                                ? "text-amber-600"
                                : "text-slate-500"
                            }`}
                          >
                            {daysLeft !== null
                              ? daysLeft <= 0
                                ? `Expired (${expStr})`
                                : `${daysLeft}d left (${expStr})`
                              : `Expires: ${expStr}`}
                          </span>
                          <span className="font-medium text-slate-600">
                            {enabledCount}/12 Modules On
                          </span>
                        </div>

                        {/* Platform Login Access Badges */}
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 px-1">
                          {PLATFORM_PERMISSION_FIELDS.map((pf) => {
                            const allowed = catMeta.features[pf.key] !== false;
                            return (
                              <span
                                key={pf.key}
                                title={`${pf.label}: ${allowed ? "Allowed" : "Blocked"}`}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                  allowed
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                    : "border-rose-200 bg-rose-50 text-rose-600 line-through"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${
                                    allowed ? "bg-emerald-500" : "bg-rose-500"
                                  }`}
                                />
                                {pf.shortLabel}
                              </span>
                            );
                          })}
                        </div>

                        {/* Usage Meters */}
                        <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center">
                          <div>
                            <div className="text-sm font-bold text-slate-900 tabular-nums">
                              {usedProd}
                              {maxProd > 0 && (
                                <span className="text-[10px] font-normal text-slate-400">
                                  /{maxProd}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Items Quota
                            </div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-900 tabular-nums">
                              {monthBills}
                              {maxBills > 0 && (
                                <span className="text-[10px] font-normal text-slate-400">
                                  /{maxBills}
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Month Bills
                            </div>
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-900">
                              {store._count?.users ?? 0}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Staff
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <div className="truncate text-[11px] text-slate-500">
                          {store.email || "—"}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {waHref && (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noreferrer"
                              title="Send WhatsApp Renewal Reminder"
                              className="rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-emerald-700 hover:bg-emerald-100"
                            >
                              <MessageSquare className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setRemForm((r) => ({
                                ...r,
                                storeId: store.id,
                                type: "RENEWAL",
                              }));
                              switchTab("REMINDERS");
                            }}
                            title="Send In-App Notice"
                            className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            <Bell className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteStore(store)}
                            title="Delete Store Permanently"
                            className="rounded-xl border border-rose-200 bg-rose-50 p-2 text-rose-600 hover:bg-rose-100 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void openStoreBillsModal(store)}
                            title="View, Cancel or Delete Store Bills"
                            className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            Bills
                          </button>
                          <button
                            type="button"
                            disabled={openingId === store.id}
                            onClick={() => handleOpenPos(store.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600 disabled:opacity-60 cursor-pointer"
                          >
                            {openingId === store.id ? "Opening..." : "Open POS"}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : activeTab === "REMINDERS" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
            {/* Renewal & Expiry Watchlist */}
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Subscription Watchlist ({watchlistStores.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Expired, suspended, trial, or expiring within 7 days
                  </p>
                </div>
                <Clock className="h-4 w-4 text-amber-600" />
              </div>

              {watchlistStores.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-800">
                  All active client stores are healthy and up to date.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
                  {watchlistStores.map((st) => {
                    const dl = getStoreDaysLeft(st);
                    const cleanWa = st.phone.replace(/\D/g, "");
                    const waLink =
                      cleanWa.length >= 10
                        ? `https://wa.me/${
                            cleanWa.length === 10 ? `91${cleanWa}` : cleanWa
                          }?text=${encodeURIComponent(
                            `Hello ${st.ownerName}, your BillBadshah POS subscription for "${st.name}" requires renewal (${st.subscriptionStatus}). Reply to extend validity by 30 days.`
                          )}`
                        : null;
                    return (
                      <div
                        key={st.id}
                        className="rounded-xl border border-slate-200 p-3 text-xs space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">
                              {st.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {st.ownerName} · {st.phone}
                            </div>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              st.subscriptionStatus === "EXPIRED" ||
                              (dl !== null && dl <= 0)
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {dl !== null && dl <= 0
                              ? "EXPIRED"
                              : dl !== null
                              ? `${dl}d left`
                              : st.subscriptionStatus}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleQuickRenew(st.id, 30)}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            +30d Renew
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRemForm({
                                storeId: st.id,
                                type: "RENEWAL",
                                title: `Plan Renewal Due - ${st.name}`,
                                message: `Your ${
                                  st.plan?.name ?? "POS"
                                } plan validity is ${
                                  dl !== null && dl <= 0
                                    ? "expired"
                                    : "expiring soon"
                                }. Please renew to keep billing uninterrupted.`,
                                dueAt: "",
                              })
                            }
                            className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Prefill Notice
                          </button>
                          {waLink && (
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
                            >
                              WhatsApp <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Push Platform Notice + Log */}
            <div className="lg:col-span-3 space-y-5">
              <form
                onSubmit={handleSendReminder}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">
                      Send Reminder or Broadcast Notice
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Delivered live to the store&apos;s Web POS banner &amp; Mobile App Reminders center
                    </p>
                  </div>
                  <Send className="h-4 w-4 text-emerald-600" />
                </div>

                {remMsg && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-medium text-emerald-800">
                    {remMsg}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Target Store
                    </label>
                    <select
                      value={remForm.storeId}
                      onChange={(e) =>
                        setRemForm((r) => ({ ...r, storeId: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none"
                    >
                      <option value="ALL">All Client Stores (Broadcast)</option>
                      {stores.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.ownerName})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Reminder Type
                    </label>
                    <select
                      value={remForm.type}
                      onChange={(e) =>
                        setRemForm((r) => ({ ...r, type: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 outline-none"
                    >
                      <option value="ANNOUNCEMENT">Announcement</option>
                      <option value="RENEWAL">Plan Renewal</option>
                      <option value="PAYMENT_DUE">Subscription Payment Due</option>
                      <option value="SYSTEM_ALERT">System Maintenance</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Due Date (Optional)
                    </label>
                    <input
                      type="date"
                      value={remForm.dueAt}
                      onChange={(e) =>
                        setRemForm((r) => ({ ...r, dueAt: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-2 outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Notice Title *
                  </label>
                  <input
                    required
                    value={remForm.title}
                    onChange={(e) =>
                      setRemForm((r) => ({ ...r, title: e.target.value }))
                    }
                    placeholder="e.g. Monthly GST Return & Plan Renewal Reminder"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Message *
                  </label>
                  <textarea
                    required
                    rows={2}
                    value={remForm.message}
                    onChange={(e) =>
                      setRemForm((r) => ({ ...r, message: e.target.value }))
                    }
                    placeholder="Write clear instructions for store owners & cashiers..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingRem}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 font-bold text-white hover:bg-emerald-600 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {savingRem ? "Sending..." : "Push Reminder"}
                  </button>
                </div>
              </form>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                <h3 className="text-sm font-bold text-slate-900">
                  Reminder &amp; Broadcast History ({reminders.length})
                </h3>
                {reminders.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No notices pushed yet.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                    {reminders.map((rem) => (
                      <div
                        key={rem.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">
                              {rem.storeName || "All Stores"}
                            </span>
                            <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-700">
                              {rem.type}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                                rem.status === "PENDING"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {rem.status}
                            </span>
                          </div>
                          <div className="font-bold text-slate-900">
                            {rem.title}
                          </div>
                          <p className="text-slate-600">{rem.message}</p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {rem.status === "PENDING" && (
                            <button
                              type="button"
                              onClick={() => handleReminderAction(rem.id, "DONE")}
                              title="Mark Done"
                              className="rounded-lg border border-emerald-200 p-1.5 text-emerald-700 hover:bg-emerald-50 cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({
                                title: "Delete Reminder?",
                                message: `Delete reminder "${rem.title}" permanently?`,
                                confirmLabel: "Delete Reminder",
                                variant: "danger",
                                onConfirm: async () => {
                                  await handleReminderAction(rem.id, "DELETE");
                                  setDialog(null);
                                },
                              })
                            }
                            title="Delete"
                            className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : activeTab === "CATEGORIES" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingCat(true);
                setCatMsg(null);
                try {
                  const res = await fetch("/api/admin/categories", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      code: catForm.code || catForm.name,
                      name: catForm.name,
                      shortLabel: catForm.shortLabel || catForm.name,
                      description: catForm.description,
                      productCategories: catForm.productCategories,
                      sizePresets: catForm.sizePresets,
                      unitPresets: catForm.unitPresets,
                      defaultHsn: catForm.defaultHsn,
                      defaultGstRate: Number(catForm.defaultGstRate) || 5,
                      features: {
                        hasSizeColor: catForm.hasSizeColor,
                        hasExpiryBatch: catForm.hasExpiryBatch,
                        hasLooseWeight: catForm.hasLooseWeight,
                        hasSerialImei: catForm.hasSerialImei,
                        hasKotTable: catForm.enableTablesKot,
                        hasShortcodes: catForm.hasShortcodes,
                        isServiceIndustry: catForm.isServiceIndustry,
                        enableTablesKot: catForm.enableTablesKot,
                        enableKdsKitchen: catForm.enableKdsKitchen,
                        enableOnlineOrders: catForm.enableOnlineOrders,
                        enableRecipes: catForm.enableRecipes,
                        enableCrmLoyalty: catForm.enableCrmLoyalty,
                        enableShiftClose: catForm.enableShiftClose,
                        enablePurchases: catForm.enablePurchases,
                        enableReturnExchange: catForm.enableReturnExchange,
                        enableCreditLedger: catForm.enableCreditLedger,
                        enableExpenses: catForm.enableExpenses,
                        enableVoiceBilling: catForm.enableVoiceBilling,
                        enableBarcodeTags: catForm.enableBarcodeTags,
                      },
                    }),
                  });
                  const data = await res.json();
                  if (!res.ok) {
                    setCatMsg(data.error || "Failed to save category.");
                  } else {
                    setCatMsg(`Saved "${data.category.name}" (${data.category.code})! Store panels update automatically.`);
                    await refreshAll();
                  }
                } finally {
                  setSavingCat(false);
                }
              }}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Category Menus &amp; Service Modules
                </h3>
                <button
                  type="button"
                  onClick={async () => {
                    setSavingCat(true);
                    try {
                      await fetch("/api/admin/categories", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "SYNC_PRESETS" }),
                      });
                      await refreshAll();
                      setCatMsg("Synced all 11 industry presets (Hotel, Restaurant, Cloth, Grocery, Salon, Repair & more).");
                    } finally {
                      setSavingCat(false);
                    }
                  }}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-[10px] font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                >
                  Sync Presets
                </button>
              </div>
              {catMsg && (
                <div className="rounded-lg bg-emerald-50 px-3 py-2 font-semibold text-emerald-800">
                  {catMsg}
                </div>
              )}
              <input
                required
                value={catForm.name}
                onChange={(e) => setCatForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Industry Name (e.g. Hotel, Salon & Spa, Sweet Shop)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={catForm.code}
                  onChange={(e) =>
                    setCatForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))
                  }
                  placeholder="Code (e.g. HOTEL_RESORT)"
                  className="rounded-lg border border-slate-300 px-2.5 py-2 uppercase outline-none"
                />
                <input
                  value={catForm.shortLabel}
                  onChange={(e) => setCatForm((f) => ({ ...f, shortLabel: e.target.value }))}
                  placeholder="Short Label"
                  className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none"
                />
              </div>
              <input
                value={catForm.productCategories}
                onChange={(e) =>
                  setCatForm((f) => ({ ...f, productCategories: e.target.value }))
                }
                placeholder="Comma item categories (Starters, Rooms, Services...)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none"
              />
              <input
                value={catForm.sizePresets}
                onChange={(e) =>
                  setCatForm((f) => ({ ...f, sizePresets: e.target.value }))
                }
                placeholder="Variant/Size presets (S, M, L or Half, Full or Deluxe)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={catForm.unitPresets}
                  onChange={(e) => setCatForm((f) => ({ ...f, unitPresets: e.target.value }))}
                  placeholder="Units (pcs, kg, plate, night, service)"
                  className="rounded-lg border border-slate-300 px-2.5 py-2 outline-none"
                />
                <div className="flex gap-1.5">
                  <input
                    value={catForm.defaultHsn}
                    onChange={(e) => setCatForm((f) => ({ ...f, defaultHsn: e.target.value }))}
                    placeholder="HSN"
                    className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 outline-none"
                  />
                  <input
                    type="number"
                    value={catForm.defaultGstRate}
                    onChange={(e) =>
                      setCatForm((f) => ({ ...f, defaultGstRate: e.target.value }))
                    }
                    placeholder="GST %"
                    className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">
                  POS Panel Menus &amp; Service Modules
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["enableTablesKot", "Tables / Rooms / Bays"],
                      ["enableKdsKitchen", "KDS / Job Queue"],
                      ["enableOnlineOrders", "Online / Swiggy / Bookings"],
                      ["enableRecipes", "Recipes & Raw BOM"],
                      ["enableCrmLoyalty", "CRM Loyalty & Coupons"],
                      ["enableShiftClose", "Day Close (Z-Report)"],
                      ["enablePurchases", "Purchases & Suppliers"],
                      ["enableReturnExchange", "Return & Exchange"],
                      ["enableCreditLedger", "Parties & Udhaar"],
                      ["enableExpenses", "Cashbook & Expenses"],
                      ["enableVoiceBilling", "Voice Billing Mic"],
                      ["enableBarcodeTags", "Barcode Tags & Export"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(catForm[key])}
                        onChange={(e) =>
                          setCatForm((f) => ({ ...f, [key]: e.target.checked }))
                        }
                        className="accent-emerald-600"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2">
                <div className="text-[10.5px] font-extrabold uppercase tracking-wider text-slate-600">
                  Catalog Fields &amp; Service Mode
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["hasSizeColor", "Size / Color / Variants"],
                      ["hasExpiryBatch", "Expiry & Batch"],
                      ["hasLooseWeight", "Loose Weight (Decimal)"],
                      ["hasSerialImei", "Serial / IMEI / Warranty"],
                      ["hasShortcodes", "Quick Shortcodes (#101)"],
                      ["isServiceIndustry", "Service Mode (No Stock Lock)"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-1.5 cursor-pointer text-[11px] font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={Boolean(catForm[key])}
                        onChange={(e) =>
                          setCatForm((f) => ({ ...f, [key]: e.target.checked }))
                        }
                        className="accent-indigo-600"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={savingCat}
                className="w-full rounded-xl bg-emerald-600 py-2.5 font-bold text-white hover:bg-emerald-700 cursor-pointer"
              >
                {savingCat ? "Saving..." : "Save Industry Category"}
              </button>
            </form>

            <div className="lg:col-span-2 grid grid-cols-1 gap-3 sm:grid-cols-2 content-start">
              {categories.map((cat) => {
                const nf = normalizeCategoryFeatures(cat.features);
                const enabledModules = [
                  nf.enableTablesKot ? "Tables/Bays" : null,
                  nf.enableKdsKitchen ? "KDS/Jobs" : null,
                  nf.enableOnlineOrders ? "Online" : null,
                  nf.enableRecipes ? "Recipes/BOM" : null,
                  nf.enableCrmLoyalty ? "CRM" : null,
                  nf.enableShiftClose ? "Shift" : null,
                  nf.enableReturnExchange ? "Returns" : null,
                  nf.enableCreditLedger ? "Udhaar" : null,
                  nf.hasSerialImei ? "IMEI" : null,
                  nf.isServiceIndustry ? "Service" : null,
                ].filter((x): x is string => Boolean(x));

                return (
                <div
                  key={cat.code}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs text-xs space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700">
                        {cat.code}
                      </span>
                      <h4 className="mt-1 text-sm font-bold text-slate-900">{cat.name}</h4>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCatForm({
                            code: cat.code,
                            name: cat.name,
                            shortLabel: cat.shortLabel,
                            description: cat.description ?? "",
                            productCategories: cat.productCategories.join(", "),
                            sizePresets: cat.sizePresets.join(", "),
                            unitPresets: cat.unitPresets.join(", "),
                            defaultHsn: cat.defaultHsn,
                            defaultGstRate: String(cat.defaultGstRate),
                            hasSizeColor: nf.hasSizeColor,
                            hasExpiryBatch: nf.hasExpiryBatch,
                            hasLooseWeight: nf.hasLooseWeight,
                            hasSerialImei: nf.hasSerialImei,
                            hasKotTable: nf.hasKotTable,
                            hasShortcodes: nf.hasShortcodes,
                            isServiceIndustry: nf.isServiceIndustry,
                            enableTablesKot: nf.enableTablesKot,
                            enableKdsKitchen: nf.enableKdsKitchen,
                            enableOnlineOrders: nf.enableOnlineOrders,
                            enableRecipes: nf.enableRecipes,
                            enableCrmLoyalty: nf.enableCrmLoyalty,
                            enableShiftClose: nf.enableShiftClose,
                            enablePurchases: nf.enablePurchases,
                            enableReturnExchange: nf.enableReturnExchange,
                            enableCreditLedger: nf.enableCreditLedger,
                            enableExpenses: nf.enableExpenses,
                            enableVoiceBilling: nf.enableVoiceBilling,
                            enableBarcodeTags: nf.enableBarcodeTags,
                          })
                        }
                        className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        Edit
                      </button>
                      {!["CLOTH_RETAIL", "GROCERY", "GENERAL"].includes(cat.code) && (
                        <button
                          type="button"
                          onClick={() =>
                            setDialog({
                              title: `Delete Category "${cat.name}"?`,
                              message: `Remove business category preset "${cat.name}" (${cat.code})?`,
                              confirmLabel: "Delete Category",
                              variant: "danger",
                              onConfirm: async () => {
                                await fetch(
                                  `/api/admin/categories?code=${encodeURIComponent(cat.code)}`,
                                  { method: "DELETE" }
                                );
                                setDialog(null);
                                await refreshAll();
                              },
                            })
                          }
                          className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 cursor-pointer"
                          title="Delete Category"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    HSN: {cat.defaultHsn} · GST: {cat.defaultGstRate}% · Units:{" "}
                    {cat.unitPresets.slice(0, 5).join(", ")}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {enabledModules.map((m) => (
                      <span
                        key={m}
                        className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {cat.productCategories.slice(0, 5).map((pc) => (
                      <span
                        key={pc}
                        className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800"
                      >
                        {pc}
                      </span>
                    ))}
                  </div>
                </div>
                );
              })}
            </div>
          </div>
        ) : activeTab === "PLANS" ? (
          /* SUBSCRIPTION PLANS TAB */
          <div className="space-y-4">
            {planBannerError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                {planBannerError}
              </div>
            )}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                          {plan.code}
                        </span>
                        {!plan.isActive && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                            INACTIVE
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="mr-1 text-xs font-semibold text-slate-500">
                          {plan._count?.stores ?? 0} stores
                        </span>
                        <button
                          type="button"
                          onClick={() => openEditPlanModal(plan)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-indigo-700 cursor-pointer"
                          title="Edit Plan"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePlan(plan)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete Plan"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-slate-900">
                      {plan.name}
                    </h3>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                      {formatINR(plan.price)}
                    </span>
                    <span className="text-xs text-slate-500">
                      / {plan.durationDays} days ({plan.interval})
                    </span>
                  </div>
                  {plan.description && (
                    <p className="mt-2 text-xs text-slate-600">
                      {plan.description}
                    </p>
                  )}

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex justify-between text-slate-700">
                      <span>Max Catalog SKUs</span>
                      <strong className="tabular-nums">
                        {plan.maxProducts.toLocaleString()}
                      </strong>
                    </div>
                    <div className="flex justify-between text-slate-700">
                      <span>Max Bills / Month</span>
                      <strong className="tabular-nums">
                        {plan.maxBillsPerMonth.toLocaleString()}
                      </strong>
                    </div>

                    <div className="pt-2 space-y-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePlanFeature(plan, "allowWhatsapp")
                        }
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-medium text-slate-700">
                          <MessageSquare className="h-3.5 w-3.5 text-emerald-600" />
                          WhatsApp Gateway
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            plan.allowWhatsapp
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {plan.allowWhatsapp ? "ENABLED" : "DISABLED"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTogglePlanFeature(plan, "allowSms")}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 font-medium text-slate-700">
                          <MessageSquare className="h-3.5 w-3.5 text-indigo-600" />
                          SMS Gateway
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            plan.allowSms
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {plan.allowSms ? "ENABLED" : "DISABLED"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePlanFeature(plan, "allowCreditLedger")
                        }
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="font-medium text-slate-700">
                          Customer Credit Ledger
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            plan.allowCreditLedger
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {plan.allowCreditLedger ? "ENABLED" : "DISABLED"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          handleTogglePlanFeature(plan, "allowBarcodeTags")
                        }
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="font-medium text-slate-700">
                          Barcode Label Tags
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            plan.allowBarcodeTags
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {plan.allowBarcodeTags ? "ENABLED" : "DISABLED"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleTogglePlanFeature(plan, "isActive")}
                        className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <span className="font-medium text-slate-700">
                          Plan Status
                        </span>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            plan.isActive
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {plan.isActive ? "ACTIVE" : "INACTIVE"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            </div>
          </div>
        ) : activeTab === "ANALYSIS" ? (
          <AdminAnalysisPanel />
        ) : activeTab === "LICENSES" ? (
          /* DESKTOP SOFTWARE 1-YEAR ACTIVATION KEYS */
          <AdminLicensesPanel stores={stores} />
        ) : activeTab === "UPDATES" ? (
          /* REMOTE DESKTOP SOFTWARE RELEASES (GLOBAL OR TARGETED PER STORE) */
          <AdminDesktopUpdatesPanel stores={stores} />
        ) : activeTab === "MAINTENANCE" ? (
          /* GLOBAL WEBSITE & POS MAINTENANCE MODE + SCHEDULE BANNER */
          <AdminMaintenancePanel />
        ) : activeTab === "SETTINGS" ? (
          /* SUPER ADMIN ACCOUNT, EMAIL & PASSWORD SETTINGS */
          <AdminAccountSettingsPanel
            initialName={adminUser.name}
            initialEmail={adminUser.email}
            initialPhone={adminUser.phone}
            onUpdated={(next) => {
              setAdminUser({
                name: next.name,
                email: next.email,
                phone: next.phone ?? "",
              });
              router.refresh();
            }}
          />
        ) : (
          /* HARDWARE & POS INQUIRIES TAB */
          <AdminInquiriesPanel
            inquiries={inquiries}
            updatingInqId={updatingInqId}
            deletingInqId={deletingInqId}
            refreshing={refreshingAll}
            onRefresh={refreshAll}
            onUpdateStatus={handleUpdateInquiryStatus}
            onDelete={handleDeleteInquiry}
            onConvertToStore={openCreateStoreFromInquiry}
          />
        )}
          </div>
        </main>
      </div>

      {/* Manage Store Subscription, Category & Custom Permissions Modal */}
      {subStore && (() => {
        const resolvedModalFeat = getResolvedModalFeatures();
        return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold">
                    Manage Permissions &amp; Plan · {subStore.name}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Strict enforcement across Web UI, APIs &amp; Flutter Mobile App
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubStore(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4 p-5 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Business Category
                  </label>
                  <select
                    value={subCategoryCode}
                    onChange={(e) => setSubCategoryCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium outline-none"
                  >
                    {categories.map((cat) => (
                      <option key={cat.code} value={cat.code}>
                        {cat.name} ({cat.shortLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Subscription Plan
                  </label>
                  <select
                    value={subPlanId}
                    onChange={(e) => setSubPlanId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium outline-none"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatINR(p.price)} / {p.durationDays}d)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Subscription Status
                  </label>
                  <select
                    value={subStatus}
                    onChange={(e) =>
                      setSubStatus(e.target.value as SubscriptionStatus)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium outline-none"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="TRIAL">TRIAL</option>
                    <option value="EXPIRED">EXPIRED</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                  </select>
                </div>
              </div>

              {/* Shop Logo for Printed Bills (Thermal & A4) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">
                    Shop Logo (Printed on Thermal &amp; A4 Bills)
                  </span>
                  {subLogoUrl && (
                    <button
                      type="button"
                      onClick={() => setSubLogoUrl("")}
                      className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove Logo
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {subLogoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={subLogoUrl}
                      alt={subStore.name}
                      className="h-12 w-12 rounded-lg border border-slate-200 bg-white object-contain p-1"
                    />
                  )}
                  <label className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    Upload Logo File
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const dataUrl = await resizeLogoFileToDataUrl(file).catch(() => "");
                        if (dataUrl) setSubLogoUrl(dataUrl);
                      }}
                    />
                  </label>
                  <input
                    value={subLogoUrl}
                    onChange={(e) => setSubLogoUrl(e.target.value)}
                    placeholder="Or paste Logo URL (https://...)"
                    className="min-w-[180px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none"
                  />
                </div>
              </div>

              {/* Per-Store Module Permissions Matrix */}
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 font-bold text-slate-900">
                      <Sliders className="h-3.5 w-3.5 text-indigo-600" />
                      Per-Store Strict Module &amp; Catalog Permissions
                    </div>
                    <p className="text-[10.5px] text-slate-500">
                      {subFeatureOverrides
                        ? "Using custom store overrides on top of category defaults."
                        : "Inheriting all defaults from selected business category & plan."}
                    </p>
                  </div>
                  {subFeatureOverrides && (
                    <button
                      type="button"
                      onClick={() => setSubFeatureOverrides(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-bold text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" /> Reset to Category Default
                    </button>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                    Platform Login Access (Web / Mobile App / Desktop Software)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {PLATFORM_PERMISSION_FIELDS.map((pf) => {
                      const on = resolvedModalFeat[pf.key] !== false;
                      return (
                        <button
                          key={pf.key}
                          type="button"
                          onClick={() => toggleSubFeature(pf.key)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                            on
                              ? "border-emerald-400 bg-white text-slate-900 shadow-2xs"
                              : "border-rose-200 bg-rose-50/80 text-rose-700"
                          }`}
                        >
                          <div className="min-w-0 pr-1.5">
                            <div className="truncate font-bold">{pf.shortLabel}</div>
                            <div className="truncate text-[10px] text-slate-500">
                              {pf.hint}
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-extrabold ${
                              on
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-rose-200 text-rose-800"
                            }`}
                          >
                            {on ? "ON" : "BLOCKED"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    POS App &amp; Web Panels (Disabled modules are blocked in UI &amp; API)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {MODULE_PERMISSION_FIELDS.filter(
                      (f) => f.group === "MODULES"
                    ).map((f) => {
                      const on = Boolean(resolvedModalFeat[f.key]);
                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => toggleSubFeature(f.key)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                            on
                              ? "border-emerald-300 bg-white text-slate-900"
                              : "border-slate-200 bg-slate-100/80 text-slate-500"
                          }`}
                        >
                          <span className="font-medium">{f.label}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                              on
                                ? "bg-emerald-100 text-emerald-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {on ? "ALLOWED" : "BLOCKED"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                    Catalog &amp; Industry Fields
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {MODULE_PERMISSION_FIELDS.filter(
                      (f) => f.group === "CATALOG"
                    ).map((f) => {
                      const on = Boolean(resolvedModalFeat[f.key]);
                      return (
                        <button
                          key={f.key}
                          type="button"
                          onClick={() => toggleSubFeature(f.key)}
                          className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                            on
                              ? "border-indigo-300 bg-white text-slate-900"
                              : "border-slate-200 bg-slate-100/80 text-slate-500"
                          }`}
                        >
                          <span className="font-medium">{f.label}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                              on
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-slate-200 text-slate-600"
                            }`}
                          >
                            {on ? "ON" : "OFF"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="font-semibold text-slate-700">
                  Quick Renew / Extend Validity
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={savingSub}
                    onClick={() => handleSaveSubscription(30)}
                    className="flex-1 rounded-lg border border-emerald-300 bg-emerald-50 py-1.5 font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    +30 Days
                  </button>
                  <button
                    type="button"
                    disabled={savingSub}
                    onClick={() => handleSaveSubscription(365)}
                    className="flex-1 rounded-lg border border-indigo-300 bg-indigo-50 py-1.5 font-bold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  >
                    +1 Year
                  </button>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setSubStore(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingSub}
                  onClick={() => handleSaveSubscription()}
                  className="rounded-xl bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingSub ? "Saving..." : "Save Permissions & Plan"}
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Create / Edit Plan Modal */}
      {planModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <h3 className="text-sm font-bold">
                {editingPlanId
                  ? "Edit Subscription Plan"
                  : "Create Subscription Plan"}
              </h3>
              <button
                type="button"
                onClick={() => setPlanModalOpen(false)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePlan} className="space-y-3 p-5 text-xs">
              {planError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {planError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Plan Name *
                  </label>
                  <input
                    required
                    value={planForm.name}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, name: e.target.value }))
                    }
                    placeholder="Gold Retail"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Plan Code *
                  </label>
                  <input
                    required
                    value={planForm.code}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        code: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="GOLD_RETAIL"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Description
                  </label>
                  <input
                    value={planForm.description}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, description: e.target.value }))
                    }
                    placeholder="Short description of features included"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={planForm.price}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, price: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Billing Interval
                  </label>
                  <select
                    value={planForm.interval}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        interval: e.target.value as PlanInterval,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                  >
                    <option value="MONTHLY">MONTHLY</option>
                    <option value="YEARLY">YEARLY</option>
                    <option value="LIFETIME">LIFETIME</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={planForm.durationDays}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        durationDays: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Max Products
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={planForm.maxProducts}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        maxProducts: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Max Bills / Month
                  </label>
                  <input
                    type="number"
                    min={50}
                    value={planForm.maxBillsPerMonth}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        maxBillsPerMonth: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.allowWhatsapp}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        allowWhatsapp: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Allow WhatsApp
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.allowSms}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        allowSms: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Allow SMS
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.allowCreditLedger}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        allowCreditLedger: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Allow Credit Ledger
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.allowBarcodeTags}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        allowBarcodeTags: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Allow Barcode Tags
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={planForm.isActive}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        isActive: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Plan Active
                </label>
              </div>
              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setPlanModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPlan}
                  className="rounded-xl bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingPlan
                    ? "Saving..."
                    : editingPlanId
                    ? "Save Changes"
                    : "Create Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Store Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
              <div>
                <h2 className="text-base font-bold">
                  Create Client Billing System
                </h2>
                <p className="text-xs text-slate-300">
                  Sets up a new store workspace, subscription plan, and owner login
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStore} noValidate autoComplete="off" className="space-y-4 p-5">
              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Business Category *
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {categories.map((cat) => {
                    const baseCat: StoreCategory =
                      cat.code === "CLOTH_RETAIL"
                        ? "CLOTH_RETAIL"
                        : cat.code === "GROCERY"
                        ? "GROCERY"
                        : "GENERAL";
                    const active = form.businessCategoryCode === cat.code;
                    return (
                      <button
                        key={cat.code}
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            category: baseCat,
                            businessCategoryCode: cat.code,
                            gstEnabled: cat.defaultGstRate > 0,
                          }))
                        }
                        className={`rounded-xl border p-2.5 text-left text-xs transition cursor-pointer ${
                          active
                            ? "border-emerald-600 bg-emerald-50 ring-2 ring-emerald-200"
                            : "border-slate-200 hover:border-slate-300"
                        }`}
                      >
                        <div className="font-bold text-slate-900">
                          {cat.shortLabel}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500">
                          GST {cat.defaultGstRate}% · HSN {cat.defaultHsn}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {(() => {
                  const selCat = categories.find(
                    (c) => c.code === form.businessCategoryCode
                  );
                  if (!selCat) return null;
                  const nf = normalizeCategoryFeatures(selCat.features);
                  const activeMods = MODULE_PERMISSION_FIELDS.filter(
                    (m) => nf[m.key]
                  ).map((m) => m.label);
                  return (
                    <div className="mt-2.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-[11px] space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-bold text-emerald-950">
                        <span>Auto-Configured for {selCat.shortLabel}</span>
                        <span className="font-medium text-emerald-700">
                          Units: {selCat.unitPresets.slice(0, 4).join(", ")} · Default GST: {selCat.defaultGstRate}%
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {activeMods.map((label) => (
                          <span
                            key={label}
                            className="rounded-md bg-white border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-800"
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Subscription Plan
                </label>
                <select
                  value={form.planId}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, planId: e.target.value }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatINR(p.price)} / {p.durationDays} days
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Shop / Business Name *
                  </label>
                  <input
                    name="new_store_shop_name"
                    autoComplete="off"
                    value={form.name}
                    onChange={(e) => {
                      setFormError(null);
                      setForm((f) => ({ ...f, name: e.target.value }));
                    }}
                    placeholder="e.g. Royal Vastra Boutique"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Owner Name *
                  </label>
                  <input
                    name="new_store_owner_name"
                    autoComplete="off"
                    value={form.ownerName}
                    onChange={(e) => {
                      setFormError(null);
                      setForm((f) => ({ ...f, ownerName: e.target.value }));
                    }}
                    placeholder="e.g. Rajesh Patel"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Phone Number *
                  </label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    placeholder="9876543210"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Invoice Prefix
                  </label>
                  <input
                    value={form.invoicePrefix}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        invoicePrefix: e.target.value.toUpperCase(),
                      }))
                    }
                    maxLength={6}
                    placeholder="RVB"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    City
                  </label>
                  <input
                    value={form.city}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, city: e.target.value }))
                    }
                    placeholder="Surat"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    GSTIN (Optional)
                  </label>
                  <input
                    value={form.gstin}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        gstin: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="24AABCU9603R1ZM"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Store UPI ID (For Bill QR)
                  </label>
                  <input
                    value={form.upiId}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, upiId: e.target.value }))
                    }
                    placeholder="shopname@okicici"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Shop Address
                  </label>
                  <input
                    value={form.address}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, address: e.target.value }))
                    }
                    placeholder="Shop 12, Ring Road"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Shop Logo (Printed on Thermal &amp; A4 Bills - Optional)
                  </label>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {form.logoUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={form.logoUrl}
                        alt="Logo preview"
                        className="h-10 w-10 rounded-lg border border-slate-200 bg-white object-contain p-0.5"
                      />
                    )}
                    <label className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer">
                      Choose Logo File
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const dataUrl = await resizeLogoFileToDataUrl(file).catch(() => "");
                          if (dataUrl) setForm((f) => ({ ...f, logoUrl: dataUrl }));
                        }}
                      />
                    </label>
                    <input
                      value={form.logoUrl}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, logoUrl: e.target.value }))
                      }
                      placeholder="Or paste Logo URL (https://...)"
                      className="min-w-[180px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Client Store Login Credentials
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Login Email *
                    </label>
                    <input
                      type="email"
                      name="new_store_owner_email"
                      autoComplete="off"
                      value={form.ownerEmail}
                      onChange={(e) => {
                        setFormError(null);
                        setForm((f) => ({ ...f, ownerEmail: e.target.value }));
                      }}
                      placeholder="storename@yourshop.in"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
                    />
                    <p className="mt-1 text-[10px] text-slate-500">
                      Must be unique per store — Login credentials, Welcome PDF Kit &amp; setup details are emailed here automatically.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Password (min 6 chars) *
                    </label>
                    <input
                      type="password"
                      name="new_store_owner_password"
                      autoComplete="new-password"
                      value={form.ownerPassword}
                      onChange={(e) => {
                        setFormError(null);
                        setForm((f) => ({
                          ...f,
                          ownerPassword: e.target.value,
                        }));
                      }}
                      placeholder="Min 6 characters"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-600"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-800">
                  Platform Login Permissions (Web / Mobile App / Desktop Software)
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 text-xs">
                  {PLATFORM_PERMISSION_FIELDS.map((pf) => (
                    <label
                      key={pf.key}
                      className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 cursor-pointer ${
                        form[pf.key]
                          ? "border-emerald-300 bg-white text-slate-900"
                          : "border-slate-200 bg-slate-100 text-slate-500"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={form[pf.key]}
                        onChange={(e) =>
                          setForm((f) => ({
                            ...f,
                            [pf.key]: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-emerald-600"
                      />
                      <span className="font-bold">{pf.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.gstEnabled}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, gstEnabled: e.target.checked }))
                    }
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  Enable GST on Bills
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.taxInclusive}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        taxInclusive: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  Selling Price is GST Inclusive
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? "Creating Store..." : "Create & Activate Store"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {billsStore && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-[2px]">
          <div className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-extrabold">
                  Bills &amp; Invoices &middot; {billsStore.name}
                </h3>
                <p className="text-[11px] text-slate-300">
                  View, reprint, cancel, or permanently delete bills without refreshing the page
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={billsLoading}
                  onClick={() => void openStoreBillsModal(billsStore)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${billsLoading ? "animate-spin" : ""}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={() => setBillsStore(null)}
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-b border-slate-200 bg-slate-50 px-5 py-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={billsSearch}
                  onChange={(e) => setBillsSearch(e.target.value)}
                  placeholder="Search bill no, customer name, or phone..."
                  className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs outline-none focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              {billsError && (
                <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {billsError}
                </div>
              )}
              {billsLoading ? (
                <div className="py-12 text-center text-xs font-semibold text-slate-500">
                  Loading store bills...
                </div>
              ) : (() => {
                const q = billsSearch.trim().toLowerCase();
                const list = storeBills.filter((b) =>
                  !q
                    ? true
                    : b.invoiceNo.toLowerCase().includes(q) ||
                      b.customerName.toLowerCase().includes(q) ||
                      (b.customerPhone ?? "").toLowerCase().includes(q)
                );
                if (list.length === 0) {
                  return (
                    <div className="py-12 text-center text-xs text-slate-400">
                      No bills found for this store.
                    </div>
                  );
                }
                return (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                    {list.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs hover:bg-slate-50"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-slate-900">
                              #{inv.invoiceNo}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                inv.status === "CANCELLED"
                                  ? "bg-slate-200 text-slate-600"
                                  : "bg-emerald-100 text-emerald-800"
                              }`}
                            >
                              {inv.status}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                              {inv.paymentMode}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {inv.customerName}
                            {inv.customerPhone ? ` (${inv.customerPhone})` : ""} ·{" "}
                            {formatDateTime(inv.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="mr-2 font-extrabold text-slate-900 tabular-nums">
                            {formatINR(inv.grandTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPreviewInvoice(inv)}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                            title="View / Print Bill"
                          >
                            <Eye className="inline h-3.5 w-3.5" />
                          </button>
                          {inv.status !== "CANCELLED" && (
                            <button
                              type="button"
                              onClick={() =>
                                setDialog({
                                  title: `Cancel Bill #${inv.invoiceNo}?`,
                                  message: `Cancel bill #${inv.invoiceNo} for "${billsStore.name}"?\n\nConfirming will mark the bill CANCELLED, add billed item quantities back into stock, and reverse any pending customer balance.`,
                                  confirmLabel: "Yes, Cancel & Add Stock",
                                  variant: "warning",
                                  onConfirm: async () => {
                                    const res = await fetch(
                                      `/api/pos/invoices/${inv.id}`,
                                      {
                                        method: "PATCH",
                                        headers: { "Content-Type": "application/json" },
                                        body: JSON.stringify({ status: "CANCELLED" }),
                                      }
                                    );
                                    const data = await res.json().catch(() => ({}));
                                    if (res.ok && data.invoice) {
                                      setStoreBills((prev) =>
                                        prev.map((x) =>
                                          x.id === inv.id ? data.invoice : x
                                        )
                                      );
                                      setDialog(null);
                                      void refreshStoresOnly();
                                    } else {
                                      setDialog({
                                        title: "Cancel Failed",
                                        message: data.error || "Could not cancel bill.",
                                        variant: "warning",
                                        alertOnly: true,
                                        onConfirm: () => setDialog(null),
                                      });
                                    }
                                  },
                                })
                              }
                              className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100 cursor-pointer"
                              title="Cancel Bill"
                            >
                              <Ban className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setDialog({
                                title: `Delete Bill #${inv.invoiceNo}?`,
                                message: `Permanently delete bill #${inv.invoiceNo} (${inv.customerName}) from "${billsStore.name}"?\n\nNOTE: Deleting a bill without Product Return will NOT add products back to stock. Use Return / Cancel Bill first if items were returned.`,
                                confirmLabel: "Delete Bill (No Stock Add)",
                                variant: "danger",
                                onConfirm: async () => {
                                  const res = await fetch(
                                    `/api/pos/invoices/${inv.id}`,
                                    { method: "DELETE" }
                                  );
                                  const data = await res.json().catch(() => ({}));
                                  if (res.ok) {
                                    setStoreBills((prev) =>
                                      prev.filter((x) => x.id !== inv.id)
                                    );
                                    if (previewInvoice?.id === inv.id) {
                                      setPreviewInvoice(null);
                                    }
                                    setDialog(null);
                                    void refreshStoresOnly();
                                  } else {
                                    setDialog({
                                      title: "Delete Failed",
                                      message: data.error || "Could not delete bill.",
                                      variant: "warning",
                                      alertOnly: true,
                                      onConfirm: () => setDialog(null),
                                    });
                                  }
                                },
                              })
                            }
                            className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                            title="Delete Bill Permanently"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      <InvoiceReceiptModal
        invoice={previewInvoice}
        store={billsStore}
        onClose={() => setPreviewInvoice(null)}
      />

      <ConfirmModal
        open={Boolean(dialog)}
        title={dialog?.title ?? ""}
        message={dialog?.message ?? ""}
        confirmLabel={dialog?.confirmLabel}
        variant={dialog?.variant ?? "danger"}
        alertOnly={dialog?.alertOnly}
        busy={dialogBusy}
        onCancel={() => {
          if (!dialogBusy) setDialog(null);
        }}
        onConfirm={async () => {
          if (!dialog) return;
          setDialogBusy(true);
          try {
            await dialog.onConfirm();
          } finally {
            setDialogBusy(false);
          }
        }}
      />
    </div>
  );
}
