"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Banknote,
  BookOpen,
  Camera,
  CheckCircle2,
  ChefHat,
  Clock,
  CreditCard,
  FileText,
  Keyboard,
  LayoutGrid,
  List,
  Loader2,
  Mic,
  MicOff,
  Minus,
  PauseCircle,
  Play,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Scale,
  Search,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Split,
  StickyNote,
  Trash2,
  User,
  X,
  Zap,
} from "lucide-react";
import type { DiscountType, PaymentMode } from "@prisma/client";
import type {
  BusinessCategoryDTO,
  InvoiceDTO,
  ProductDTO,
  StoreDTO,
} from "@/types/pos";
import type { PaymentQrDTO } from "@/lib/scanner-bus";
import {
  getVerticalTerminology,
  isProductWeightSold,
  isServiceUnit,
  isWeightUnit,
  resolveStoreCategoryMeta,
} from "@/lib/categories";
import {
  parseVoiceBillingTranscript,
  phoneticMatchText,
} from "@/lib/voice-billing-parser";
import { buildUpiLink, formatINR } from "@/lib/format";
import {
  isAutoPrintPrinterEnabled,
  subscribeUsbPrinterStatus,
} from "@/lib/thermal-printer";
import { playScanBeep } from "@/lib/sound";
import { MobileScannerModal } from "@/components/MobileScannerModal";
import { InvoiceReceiptModal } from "@/components/InvoiceReceiptModal";
import { UsbPrinterSetupModal } from "@/components/UsbPrinterSetupModal";
import { ProductThumb } from "@/components/ProductThumb";
import { HospitalityMenuCard } from "@/components/HospitalityMenuCard";
import { QrCodeImage } from "@/components/QrCodeImage";
import { ReturnExchangeModal } from "@/components/ReturnExchangeModal";
import { useOfflineSync } from "@/components/OfflineSyncProvider";
import { buildLocalOfflineInvoice } from "@/lib/offline-store";
import {
  useScannerPaymentEvents,
  useScannerScreen,
  useScannerSync,
} from "@/components/ScannerSyncProvider";

type CartSaleMode = "PACK" | "LOOSE";

interface CartLine {
  product: ProductDTO;
  qty: number;
  discountPct: number;
  discMode?: "CASH" | "PCT";
  gstOverride?: number | null;
  customPrice?: number | null;
  saleMode?: CartSaleMode;
  customUnit?: string | null;
  unitEditing?: boolean;
  rateDraft?: string;
  qtyDraft?: string;
  discDraft?: string;
}

function getLineMode(line: { saleMode?: CartSaleMode }): CartSaleMode {
  return line.saleMode === "LOOSE" ? "LOOSE" : "PACK";
}

function isSameCartLine(
  a: { product: ProductDTO; saleMode?: CartSaleMode },
  b: { product: ProductDTO; saleMode?: CartSaleMode }
): boolean {
  return a.product.id === b.product.id && getLineMode(a) === getLineMode(b);
}

function getPiecesPerPack(product: ProductDTO): number {
  const n = Number(product.piecesPerPack);
  return Number.isFinite(n) && n > 1 ? Math.floor(n) : 1;
}

function getStockDeduction(line: {
  product: ProductDTO;
  qty: number;
  saleMode?: CartSaleMode;
}): number {
  const mode = getLineMode(line);
  const perPack = getPiecesPerPack(line.product);
  if (mode === "LOOSE" && perPack > 1) {
    return Number((line.qty / perPack).toFixed(4));
  }
  return Number(line.qty.toFixed(3));
}

function getDefaultLineRate(product: ProductDTO, mode: CartSaleMode): number {
  if (mode === "LOOSE") {
    if (typeof product.loosePrice === "number" && product.loosePrice >= 0) {
      return Number(product.loosePrice.toFixed(2));
    }
    const perPack = getPiecesPerPack(product);
    if (perPack > 1) {
      return Number((product.sellingPrice / perPack).toFixed(2));
    }
  }
  return product.sellingPrice;
}

function getDefaultLineUnit(product: ProductDTO, mode: CartSaleMode): string {
  if (mode === "LOOSE") {
    return (product.looseUnit || "pcs").trim() || "pcs";
  }
  return (product.unit || "pcs").trim() || "pcs";
}

function getMinAllowedRate(product: ProductDTO, mode: CartSaleMode): number {
  const minPack =
    typeof product.minSellingPrice === "number" && product.minSellingPrice > 0
      ? product.minSellingPrice
      : 0;
  if (minPack <= 0) return 0;
  if (mode === "LOOSE") {
    const perPack = getPiecesPerPack(product);
    if (perPack > 1) {
      return Number((minPack / perPack).toFixed(2));
    }
  }
  return minPack;
}

function sanitizeDecimalDraft(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const dotIdx = cleaned.indexOf(".");
  if (dotIdx === -1) return cleaned;
  return (
    cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, "")
  );
}

function defaultDateOffsetIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

interface HeldBill {
  id: string;
  label: string;
  customerName: string;
  customerPhone: string;
  notes: string;
  cart: CartLine[];
  createdAt: string;
}

interface QuickAddDraft {
  barcode: string;
  source: string;
  name: string;
  brand: string;
  category: string;
  packSize: string;
  unit: string;
  hsnCode: string;
  gstRate: string;
  mrp: string;
  sellingPrice: string;
  stockQty: string;
  allowDecimalQty: boolean;
}

interface CategoryCount {
  category: string;
  count: number;
}

interface PosBillingClientProps {
  store: StoreDTO;
  businessCategories?: BusinessCategoryDTO[];
  initialProducts: ProductDTO[];
  initialTotalCount: number;
  initialHasMore: boolean;
  initialCategoryCounts: CategoryCount[];
}

const PAGE_SIZE = 40;
const PAYMENT_MODES: PaymentMode[] = ["CASH", "UPI", "CARD", "SPLIT", "CREDIT"];

export function PosBillingClient({
  store,
  businessCategories,
  initialProducts,
  initialTotalCount,
  initialHasMore,
  initialCategoryCounts,
}: PosBillingClientProps) {
  const router = useRouter();
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  const feat = catMeta.features;
  const term = getVerticalTerminology(catMeta);
  const isGrocery =
    store.category === "GROCERY" || feat.hasLooseWeight;
  const isStationery = catMeta.code === "STATIONERY";
  const isHospitality =
    catMeta.code === "RESTAURANT_CAFE" ||
    catMeta.code === "HOTEL_RESORT" ||
    (feat.enableTablesKot && !feat.hasLooseWeight && catMeta.code !== "GENERAL");
  const isCloth =
    !isHospitality &&
    !isStationery &&
    (catMeta.code === "CLOTH_RETAIL" || feat.hasSizeColor);

  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [categoryCounts, setCategoryCounts] = useState<CategoryCount[]>(
    initialCategoryCounts
  );
  const [page, setPage] = useState(1);
  const [loadingCatalog, setLoadingCatalog] = useState(false);

  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState("ALL");
  const [activeSize, setActiveSize] = useState("ALL");
  const [catalogLayout, setCatalogLayout] = useState<"GRID" | "LIST">("LIST");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("vb_pos_catalog_layout");
      if (saved === "GRID" || saved === "LIST") setCatalogLayout(saved);
    } catch {
      // ignore
    }
  }, []);

  function switchCatalogLayout(next: "GRID" | "LIST") {
    setCatalogLayout(next);
    try {
      window.localStorage.setItem("vb_pos_catalog_layout", next);
    } catch {
      // ignore
    }
  }
  const [docType, setDocType] = useState<"TAX_INVOICE" | "ESTIMATE">("TAX_INVOICE");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerGstin, setCustomerGstin] = useState("");
  const [billNotes, setBillNotes] = useState("");
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState<"hi-IN" | "en-IN">("en-IN");
  const [voiceInput, setVoiceInput] = useState("");
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const [looseModalOpen, setLooseModalOpen] = useState(false);
  const [looseForm, setLooseForm] = useState({
    name: "",
    qty: "1",
    unit: catMeta.unitPresets[0] || "kg",
    rate: "",
    gstRate: store.gstEnabled ? String(catMeta.defaultGstRate) : "0",
  });
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [discountType, setDiscountType] = useState<DiscountType>("FLAT");
  const [discountValue, setDiscountValue] = useState<string>("");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("CASH");
  const [cashTendered, setCashTendered] = useState<string>("");
  const [splitCash, setSplitCash] = useState("");
  const [splitUpi, setSplitUpi] = useState("");
  const [splitCard, setSplitCard] = useState("");
  const [creditPaidNow, setCreditPaidNow] = useState("");
  const [creditUpfrontMethod, setCreditUpfrontMethod] = useState<
    "CASH" | "UPI" | "CARD"
  >("CASH");
  const [creditDueDate, setCreditDueDate] = useState(() =>
    defaultDateOffsetIso(7)
  );
  const [searchFocused, setSearchFocused] = useState(false);
  const [weightEditor, setWeightEditor] = useState<{
    product: ProductDTO;
    mode: "RUPEES" | "GRAMS" | "QTY";
    rupees: string;
    grams: string;
    qty: string;
    rate: string;
    isUpdate?: boolean;
  } | null>(null);
  const hidBufferRef = useRef<{ code: string; lastTs: number }>({
    code: "",
    lastTs: 0,
  });

  const [showShortcutsBar, setShowShortcutsBar] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lastScanStatus, setLastScanStatus] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [quickAddDraft, setQuickAddDraft] = useState<QuickAddDraft | null>(null);
  const [savingQuickAdd, setSavingQuickAdd] = useState(false);
  const [quickAddError, setQuickAddError] = useState<string | null>(null);

  const [mobileTab, setMobileTab] = useState<"ITEMS" | "BILL">("ITEMS");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<InvoiceDTO | null>(null);
  const [autoPrintInvoice, setAutoPrintInvoice] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [showGstinField, setShowGstinField] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [customerLookupOpen, setCustomerLookupOpen] = useState(false);
  const [usbPrinterReady, setUsbPrinterReady] = useState(false);
  const [usbModalOpen, setUsbModalOpen] = useState(false);

  // HeaderPrinterButton (PosShell) polls the USB bridge on every POS page.
  useEffect(
    () => subscribeUsbPrinterStatus((s) => setUsbPrinterReady(s.connected)),
    []
  );

  // Petpooja multi-channel order, KOT, coupon, loyalty & service charge state
  const [orderType, setOrderType] = useState<
    "COUNTER" | "DINE_IN" | "TAKEAWAY" | "DELIVERY" | "SWIGGY" | "ZOMATO"
  >("COUNTER");
  const [tableName, setTableName] = useState("");
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountAmount: number;
  } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [loyaltyRedeemInput, setLoyaltyRedeemInput] = useState("");
  const [serviceChargeInput, setServiceChargeInput] = useState("");
  const [packagingChargeInput, setPackagingChargeInput] = useState("");
  const [firingKot, setFiringKot] = useState(false);

  const [activePaymentQr, setActivePaymentQr] = useState<PaymentQrDTO | null>(
    null
  );
  const autoFinalizedOrderIdsRef = useRef<Set<string>>(new Set());
  const [generatingQr, setGeneratingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrRemainingSec, setQrRemainingSec] = useState(0);
  const [liveShowUpiQrOnScanner, setLiveShowUpiQrOnScanner] = useState<boolean>(
    Boolean(store.showUpiQrOnScanner)
  );

  // Refresh live store flag whenever Billing view becomes active (handles <Activity> navigation)
  useEffect(() => {
    let cancelled = false;
    fetch("/api/pos/store")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled && data?.store) {
          setLiveShowUpiQrOnScanner(Boolean(data.store.showUpiQrOnScanner));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const customerInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const modalPhoneInputRef = useRef<HTMLInputElement | null>(null);
  const discountInputRef = useRef<HTMLInputElement | null>(null);
  const cartListRef = useRef<HTMLDivElement | null>(null);
  const pendingScrollProductIdRef = useRef<string | null>(null);
  const holdCounterRef = useRef(1);
  const isInitialMountRef = useRef(true);

  useEffect(() => {
    const targetId = pendingScrollProductIdRef.current;
    if (!targetId) return;
    pendingScrollProductIdRef.current = null;
    requestAnimationFrame(() => {
      const container = cartListRef.current;
      if (!container) return;
      const isLastItem =
        cart.length > 0 && cart[cart.length - 1].product.id === targetId;
      if (isLastItem) {
        container.scrollTo({ top: container.scrollHeight, behavior: "smooth" });
        return;
      }
      const row = container.querySelector<HTMLElement>(
        `[data-cart-item-id="${targetId}"]`
      );
      row?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }, [cart]);

  const scannerSync = useScannerSync();
  const offlineSync = useOfflineSync();
  const stationId = scannerSync?.station?.id ?? null;
  const phoneConnected = Boolean(scannerSync?.station?.phoneConnected);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2400);
  }, []);

  // Category-wise server-paginated loader (with automatic offline snapshot fallback)
  const fetchCatalogPage = useCallback(
    async (opts: {
      q: string;
      category: string;
      size: string;
      pageNum: number;
      append: boolean;
    }) => {
      const filterOffline = () => {
        const pool = offlineSync?.snapshot?.products ?? [];
        if (pool.length === 0) return;
        const ql = opts.q.trim().toLowerCase();
        const filtered = pool.filter((p) => {
          if (opts.category !== "ALL" && p.category !== opts.category) return false;
          if (opts.size !== "ALL" && p.size !== opts.size) return false;
          if (!ql) return true;
          return (
            p.name.toLowerCase().includes(ql) ||
            (p.brand ?? "").toLowerCase().includes(ql) ||
            (p.shortcode ?? "").toLowerCase().includes(ql.replace(/^#/, "")) ||
            p.barcode.toLowerCase().includes(ql) ||
            p.sku.toLowerCase().includes(ql)
          );
        });
        setProducts(filtered.slice(0, opts.pageNum * PAGE_SIZE));
        setTotalCount(filtered.length);
        setHasMore(filtered.length > opts.pageNum * PAGE_SIZE);
        setPage(opts.pageNum);
      };

      const cachedPool = offlineSync?.snapshot?.products ?? [];
      if (
        cachedPool.length > 0 &&
        (!opts.append || cachedPool.length >= opts.pageNum * PAGE_SIZE)
      ) {
        filterOffline();
        setLoadingCatalog(false);
        return;
      }

      setLoadingCatalog(true);
      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          filterOffline();
          return;
        }
        const params = new URLSearchParams({
          page: String(opts.pageNum),
          limit: String(PAGE_SIZE),
        });
        if (opts.q.trim()) params.set("q", opts.q.trim());
        if (opts.category !== "ALL") params.set("category", opts.category);
        if (opts.size !== "ALL") params.set("size", opts.size);

        const res = await fetch(`/api/pos/products?${params.toString()}`);
        if (!res.ok) {
          filterOffline();
          return;
        }
        const data = await res.json();
        setProducts((prev) =>
          opts.append ? [...prev, ...data.products] : data.products
        );
        setTotalCount(data.pagination.totalCount);
        setHasMore(data.pagination.hasMore);
        setPage(opts.pageNum);
        if (Array.isArray(data.categoryCounts)) {
          setCategoryCounts(data.categoryCounts);
        }
      } catch {
        filterOffline();
      } finally {
        setLoadingCatalog(false);
      }
    },
    [offlineSync?.snapshot?.products]
  );

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchCatalogPage({
        q: search,
        category: activeCategory,
        size: activeSize,
        pageNum: 1,
        append: false,
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [search, activeCategory, activeSize, fetchCatalogPage]);

  const displayedProducts = useMemo(() => {
    const snapProds = offlineSync?.snapshot?.products;
    if (!snapProds || snapProds.length === 0) return products;
    const snapMap = new Map(snapProds.map((p) => [p.id, p]));
    const updated = products.map((p) => snapMap.get(p.id) ?? p);
    if (!search.trim() && activeCategory === "ALL" && activeSize === "ALL" && page === 1) {
      const existingIds = new Set(updated.map((p) => p.id));
      const extras = snapProds.filter((p) => !existingIds.has(p.id));
      if (extras.length > 0) {
        return [...extras.filter((p) => p.id.startsWith("offline_prod_")), ...updated];
      }
    }
    return updated;
  }, [offlineSync, products, search, activeCategory, activeSize, page]);

  const sizes = useMemo(() => {
    if (!isCloth) return [];
    const base =
      catMeta.code === "CLOTH_RETAIL"
        ? ["ALL", "XS", "S", "M", "L", "XL", "XXL", "30", "32", "34", "Free Size"]
        : ["ALL", ...catMeta.sizePresets];
    const set = new Set<string>(base);
    for (const p of products) {
      if (p.size) set.add(p.size);
    }
    return Array.from(set);
  }, [products, isCloth, catMeta.code, catMeta.sizePresets]);

  const searchSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    const pool = [...displayedProducts];
    const seen = new Set(pool.map((p) => p.id));
    for (const sp of offlineSync?.snapshot?.products ?? []) {
      if (!seen.has(sp.id)) {
        seen.add(sp.id);
        pool.push(sp);
      }
    }
    return pool
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.brand ?? "").toLowerCase().includes(q) ||
          (p.shortcode ?? "").toLowerCase().includes(q.replace(/^#/, ""))
      )
      .slice(0, 8);
  }, [search, displayedProducts, offlineSync?.snapshot?.products]);

  const openWeightEditor = useCallback(
    (product: ProductDTO, existingLine?: CartLine) => {
      const rate = existingLine?.customPrice ?? product.sellingPrice;
      const isWeight = isProductWeightSold(
        product.unit,
        product.allowDecimalQty
      );
      const initQty = existingLine?.qty ?? 1;
      const isKgOrLtr = isWeightUnit(product.unit) && ["kg", "ltr", "l", "liter", "litre"].includes(product.unit.trim().toLowerCase());
      const initGrams = isKgOrLtr ? Math.round(initQty * 1000) : initQty;
      const initRupees = Math.round(initQty * rate);
      setWeightEditor({
        product,
        mode: isWeight && isKgOrLtr ? "RUPEES" : "QTY",
        rupees: String(initRupees > 0 ? initRupees : 20),
        grams: String(initGrams > 0 ? initGrams : 250),
        qty: String(initQty),
        rate: String(rate),
        isUpdate: Boolean(existingLine),
      });
      setSearchFocused(false);
    },
    []
  );

  const addToCart = useCallback(
    (
      product: ProductDTO,
      quantityToAdd?: number,
      customPriceOverride?: number | null,
      replaceQty = false,
      saleModeOverride?: CartSaleMode
    ): boolean => {
      const perPack = getPiecesPerPack(product);
      const mode: CartSaleMode =
        saleModeOverride === "LOOSE" && perPack > 1 ? "LOOSE" : "PACK";
      const unitLabel = getDefaultLineUnit(product, mode);
      const isSvc = isServiceUnit(product.unit);
      const totalStockPacks = isSvc ? 999999 : Number(product.stockQty) || 0;
      const otherModeUsedPacks = cart
        .filter((c) => c.product.id === product.id && getLineMode(c) !== mode)
        .reduce((sum, c) => sum + getStockDeduction(c), 0);
      const modeScale = mode === "LOOSE" ? perPack : 1;
      const available = isSvc
        ? 999999
        : Number(
            Math.max(0, (totalStockPacks - otherModeUsedPacks) * modeScale).toFixed(
              3
            )
          );

      if (!isSvc && available <= 0) {
        playScanBeep("warn");
        const msg = `${product.name} is out of stock (0 ${unitLabel} available).`;
        setError(msg);
        setLastScanStatus(msg);
        showToast(msg);
        return false;
      }

      const existing = cart.find(
        (c) => c.product.id === product.id && getLineMode(c) === mode
      );
      const step =
        typeof quantityToAdd === "number" && quantityToAdd > 0
          ? Number(quantityToAdd.toFixed(3))
          : 1;
      const requestedTotal = replaceQty
        ? step
        : existing
        ? Number((existing.qty + step).toFixed(3))
        : step;

      if (requestedTotal > available) {
        playScanBeep("warn");
        const msg = `Max stock limit reached for ${product.name} (Only ${available} ${unitLabel} in stock).`;
        setError(msg);
        setLastScanStatus(msg);
        showToast(msg);
        return false;
      }

      const effectivePrice =
        typeof customPriceOverride === "number" && customPriceOverride >= 0
          ? Number(customPriceOverride.toFixed(2))
          : undefined;
      const defaultRate = getDefaultLineRate(product, mode);

      pendingScrollProductIdRef.current = product.id;
      setError(null);
      setCart((prev) => {
        const idx = prev.findIndex(
          (c) => c.product.id === product.id && getLineMode(c) === mode
        );
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = replaceQty
            ? step
            : Number((updated[idx].qty + step).toFixed(3));
          if (nextQty > available) return prev;
          updated[idx] = {
            ...updated[idx],
            product,
            qty: nextQty,
            ...(effectivePrice !== undefined
              ? { customPrice: effectivePrice, rateDraft: undefined }
              : {}),
          };
          return updated;
        }
        return [
          ...prev,
          {
            product,
            saleMode: mode,
            qty: requestedTotal,
            discountPct: 0,
            ...(effectivePrice !== undefined
              ? { customPrice: effectivePrice }
              : {}),
          },
        ];
      });
      playScanBeep("success");
      const variantLabel =
        mode === "LOOSE"
          ? `Loose ${unitLabel}`
          : product.packSize
          ? product.packSize
          : product.size
          ? product.size
          : "";
      const fullLabel = variantLabel
        ? `${product.name} (${variantLabel})`
        : product.name;
      const qtySuffix =
        typeof quantityToAdd === "number" && quantityToAdd !== 1
          ? ` ×${quantityToAdd} ${unitLabel}`
          : "";
      setLastScanStatus(
        `Added: ${fullLabel}${qtySuffix} · ${formatINR(effectivePrice ?? defaultRate)}`
      );
      showToast(`Added ${fullLabel}${qtySuffix}`);
      return true;
    },
    [cart, showToast]
  );

  // Live Flutter Mobile Scanner events for Billing (zero page reload)
  useScannerScreen("BILLING", (ev) => {
    if (ev.action === "BILL_ADD" && ev.payload.product) {
      const scanned = ev.payload.product;
      setError(null);
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === scanned.id);
        return exists
          ? prev.map((p) => (p.id === scanned.id ? scanned : p))
          : [scanned, ...prev];
      });
      addToCart(scanned, ev.qty > 0 ? ev.qty : 1);
      return;
    }

    if (ev.action === "BILL_NOT_FOUND") {
      playScanBeep("warn");
      const msg =
        ev.payload.message ||
        `Invalid barcode (${ev.barcode}) — Product not found in store. Please add it from Add Stock first.`;
      setError(msg);
      setLastScanStatus(msg);
      showToast(msg);
      return;
    }

    if (
      (ev.action === "STOCK_ADDED" || ev.action === "STOCK_REDUCED") &&
      ev.payload.product
    ) {
      const updated = ev.payload.product;
      setProducts((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
      setCart((prev) =>
        prev.map((line) =>
          line.product.id === updated.id ? { ...line, product: updated } : line
        )
      );
      if (ev.payload.message) {
        showToast(ev.payload.message);
      }
    }
  });

  const handleBarcodeLookup = useCallback(
    async (rawCode: string) => {
      const code = rawCode.trim();
      if (!code) return;
      const clean = code.toLowerCase();
      const cleanShort = clean.replace(/^#/, "");

      const localMatch = products.find(
        (p) =>
          p.barcode.toLowerCase() === clean ||
          p.sku.toLowerCase() === clean ||
          (p.shortcode && p.shortcode.toLowerCase() === cleanShort)
      );
      if (localMatch) {
        addToCart(localMatch, 1, null, false, "PACK");
        setSearch("");
        return;
      }

      const localLooseMatch = products.find(
        (p) => p.looseBarcode && p.looseBarcode.trim().toLowerCase() === clean
      );
      if (localLooseMatch) {
        addToCart(
          localLooseMatch,
          1,
          null,
          false,
          getPiecesPerPack(localLooseMatch) > 1 ? "LOOSE" : "PACK"
        );
        setSearch("");
        return;
      }

      const cachedMatch = offlineSync?.snapshot?.products?.find(
        (p) =>
          p.barcode.toLowerCase() === clean ||
          p.sku.toLowerCase() === clean ||
          (p.shortcode && p.shortcode.toLowerCase() === cleanShort)
      );
      if (cachedMatch) {
        setProducts((prev) =>
          prev.some((p) => p.id === cachedMatch.id) ? prev : [cachedMatch, ...prev]
        );
        addToCart(cachedMatch, 1, null, false, "PACK");
        setSearch("");
        return;
      }

      const cachedLooseMatch = offlineSync?.snapshot?.products?.find(
        (p) => p.looseBarcode && p.looseBarcode.trim().toLowerCase() === clean
      );
      if (cachedLooseMatch) {
        setProducts((prev) =>
          prev.some((p) => p.id === cachedLooseMatch.id)
            ? prev
            : [cachedLooseMatch, ...prev]
        );
        addToCart(
          cachedLooseMatch,
          1,
          null,
          false,
          getPiecesPerPack(cachedLooseMatch) > 1 ? "LOOSE" : "PACK"
        );
        setSearch("");
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        playScanBeep("warn");
        setScannerOpen(false);
        setSearch("");
        const msg = `Offline: Barcode (${code}) not in local cache.`;
        setError(msg);
        setLastScanStatus(msg);
        showToast(msg);
        return;
      }

      setLookingUp(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/pos/barcode-lookup?code=${encodeURIComponent(code)}`
        );
        const data = await res.json();

        if (res.ok && data.inStore && data.product) {
          const found = data.product as ProductDTO;
          setProducts((prev) =>
            prev.some((p) => p.id === found.id) ? prev : [found, ...prev]
          );
          const scanMode: CartSaleMode =
            data.matchedBy === "LOOSE_BARCODE" && getPiecesPerPack(found) > 1
              ? "LOOSE"
              : "PACK";
          addToCart(found, 1, null, false, scanMode);
          setSearch("");
          return;
        }

        playScanBeep("warn");
        setScannerOpen(false);
        setSearch("");
        const msg = `Invalid barcode (${code}) — Product not found in store. Please add it from Add Stock first.`;
        setError(msg);
        setLastScanStatus(msg);
        showToast(msg);
      } catch {
        setError(`Offline: Could not look up barcode "${code}".`);
      } finally {
        setLookingUp(false);
      }
    },
    [products, offlineSync?.snapshot?.products, addToCart, showToast]
  );

  async function handleSaveQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!quickAddDraft) return;
    setQuickAddError(null);
    setSavingQuickAdd(true);
    try {
      const res = await fetch("/api/pos/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: quickAddDraft.name,
          barcode: quickAddDraft.barcode,
          brand: quickAddDraft.brand,
          category: quickAddDraft.category,
          packSize: quickAddDraft.packSize,
          unit: quickAddDraft.unit,
          hsnCode: quickAddDraft.hsnCode,
          gstRate: Number(quickAddDraft.gstRate) || 0,
          mrp: Number(quickAddDraft.mrp) || Number(quickAddDraft.sellingPrice) || 0,
          sellingPrice: Number(quickAddDraft.sellingPrice) || 0,
          stockQty: Number(quickAddDraft.stockQty) || 0,
          allowDecimalQty: quickAddDraft.allowDecimalQty,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuickAddError(data.error || "Failed to save product.");
        return;
      }

      const created = data.product as ProductDTO;
      setProducts((prev) => [created, ...prev]);
      addToCart(created);
      setQuickAddDraft(null);
    } catch {
      setQuickAddError("Network error while saving scanned item.");
    } finally {
      setSavingQuickAdd(false);
    }
  }

  const totals = useMemo(() => {
    let rawSubtotal = 0;
    let totalLineTax = 0;
    let totalLineWithTax = 0;
    let mrpSavings = 0;

    for (const line of cart) {
      const mode = getLineMode(line);
      const perPack = mode === "LOOSE" ? getPiecesPerPack(line.product) : 1;
      const unitRate = line.customPrice ?? getDefaultLineRate(line.product, mode);
      const gross = unitRate * line.qty;
      const netLine = gross * (1 - line.discountPct / 100);
      const effGstType =
        line.product.gstType ??
        (store.taxInclusive ? "INCLUSIVE" : "EXCLUSIVE");
      const gstRate =
        effGstType === "EXEMPT"
          ? 0
          : line.gstOverride !== undefined && line.gstOverride !== null
          ? line.gstOverride
          : store.gstEnabled
          ? line.product.gstRate
          : 0;

      const effMrp =
        mode === "LOOSE" && perPack > 1
          ? Number((line.product.mrp / perPack).toFixed(2))
          : line.product.mrp;
      mrpSavings +=
        Math.max(0, effMrp - unitRate) * line.qty +
        (gross - netLine);

      let lineTax = 0;
      let lineTotal = netLine;
      if (gstRate > 0) {
        if (effGstType === "INCLUSIVE") {
          lineTax = netLine - netLine / (1 + gstRate / 100);
          lineTotal = netLine;
        } else {
          lineTax = netLine * (gstRate / 100);
          lineTotal = netLine + lineTax;
        }
      }

      rawSubtotal += netLine;
      totalLineTax += lineTax;
      totalLineWithTax += lineTotal;
    }

    const discNum = Math.max(0, Number(discountValue) || 0);
    const manualDiscount =
      discountType === "PERCENT"
        ? Math.min(rawSubtotal, (rawSubtotal * Math.min(100, discNum)) / 100)
        : Math.min(rawSubtotal, discNum);
    const couponDisc = appliedCoupon ? appliedCoupon.discountAmount : 0;
    const loyaltyDisc = Math.max(0, Math.round(Number(loyaltyRedeemInput) || 0));
    const billDiscount = Math.min(
      totalLineWithTax,
      manualDiscount + couponDisc + loyaltyDisc
    );
    const serviceCharge = Math.max(0, Number(serviceChargeInput) || 0);
    const packagingCharge = Math.max(0, Number(packagingChargeInput) || 0);

    const ratio =
      rawSubtotal > 0 ? Math.max(0, (rawSubtotal - billDiscount) / rawSubtotal) : 1;
    const taxAmount = Number((totalLineTax * ratio).toFixed(2));
    const preRound = Math.max(
      0,
      totalLineWithTax - billDiscount + serviceCharge + packagingCharge
    );
    const grandTotal = Math.round(preRound);
    const roundOff = Number((grandTotal - preRound).toFixed(2));
    const totalItems = cart.length;
    const totalUnits = cart.reduce((sum, l) => sum + l.qty, 0);

    return {
      rawSubtotal,
      billDiscount,
      couponDisc,
      loyaltyDisc,
      serviceCharge,
      packagingCharge,
      mrpSavings: Number((mrpSavings + billDiscount).toFixed(2)),
      taxAmount,
      roundOff,
      grandTotal,
      totalItems,
      totalUnits,
    };
  }, [
    cart,
    discountType,
    discountValue,
    appliedCoupon,
    loyaltyRedeemInput,
    serviceChargeInput,
    packagingChargeInput,
    store.gstEnabled,
    store.taxInclusive,
  ]);

  const splitSum =
    (Number(splitCash) || 0) +
    (Number(splitUpi) || 0) +
    (Number(splitCard) || 0);
  const creditPaidNum = Math.min(
    totals.grandTotal,
    Math.max(0, Number(creditPaidNow) || 0)
  );
  const balanceDuePreview =
    paymentMode === "CREDIT"
      ? Math.max(0, Number((totals.grandTotal - creditPaidNum).toFixed(2)))
      : paymentMode === "SPLIT"
      ? Math.max(0, Number((totals.grandTotal - splitSum).toFixed(2)))
      : 0;

  const handleHoldBill = useCallback(() => {
    if (cart.length === 0) return;
    const seq = holdCounterRef.current++;
    const held: HeldBill = {
      id: `hold-${seq}`,
      label: customerName.trim() || `Hold #${seq}`,
      customerName,
      customerPhone,
      notes: billNotes,
      cart,
      createdAt: `Hold ${seq}`,
    };
    setHeldBills((prev) => [...prev, held]);
    setCart([]);
    setCustomerName("");
    setCustomerPhone("");
    setBillNotes("");
    setShowNoteInput(false);
    setDiscountValue("");
    setCashTendered("");
    setCreditPaidNow("");
    showToast(`Bill parked (${held.label})`);
  }, [cart, customerName, customerPhone, billNotes, showToast]);

  const handleResumeHeldBill = useCallback(
    (id: string) => {
      const target = heldBills.find((h) => h.id === id);
      if (!target) return;
      if (cart.length > 0) {
        handleHoldBill();
      }
      setCart(target.cart);
      setCustomerName(target.customerName);
      setCustomerPhone(target.customerPhone);
      setBillNotes(target.notes);
      setShowNoteInput(Boolean(target.notes));
      setHeldBills((prev) => prev.filter((h) => h.id !== id));
      showToast(`Resumed ${target.label}`);
    },
    [heldBills, cart.length, handleHoldBill, showToast]
  );

  const cancelActivePaymentQr = useCallback(async () => {
    const cur = activePaymentQr;
    setActivePaymentQr(null);
    setQrError(null);
    setQrRemainingSec(0);
    if (!cur && !stationId) return;
    try {
      const params = new URLSearchParams();
      if (cur?.orderId) params.set("orderId", cur.orderId);
      if (stationId) {
        params.set("stationId", stationId);
      }
      await fetch(`/api/pos/payments/upi-qr?${params.toString()}`, {
        method: "DELETE",
      });
    } catch {
      // Ignore cleanup error
    }
  }, [activePaymentQr, stationId]);

  const triggerUpiQr = useCallback(
    async (amount: number) => {
      if (amount <= 0) return;
      const buildOfflineUpiQr = (): boolean => {
        if (!store.upiId?.trim()) return false;
        const upiId = store.upiId.trim();
        const upiName = (store.upiName || store.name || "Store").trim();
        const upiLink = buildUpiLink({
          upiId,
          upiName,
          amount,
          invoiceNo: `OFF${String(Date.now()).slice(-5)}`,
        });
        const expIso = new Date(Date.now() + 5 * 60_000).toISOString();
        setLiveShowUpiQrOnScanner(true);
        setActivePaymentQr({
          orderId: `off_qr_${Date.now()}`,
          amount,
          currency: "INR",
          status: "ACTIVE",
          qrBase64: null,
          upiUri: upiLink,
          upiId,
          upiName,
          storeName: store.name,
          stationLabel: "Offline Counter",
          expiresAt: expIso,
          paidAt: null,
          createdAt: new Date().toISOString(),
        });
        setQrRemainingSec(300);
        return true;
      };

      setGeneratingQr(true);
      setQrError(null);
      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          if (!buildOfflineUpiQr()) {
            setQrError("Offline mode: Add Store UPI ID in Settings to generate local UPI QR.");
          }
          return;
        }
        const res = await fetch("/api/pos/payments/upi-qr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            stationId,
            amount,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setQrError(data.error || "Failed to generate Store UPI QR.");
          return;
        }
        if (data.sendToScanner === false) {
          setLiveShowUpiQrOnScanner(false);
          setActivePaymentQr(null);
          return;
        }
        setLiveShowUpiQrOnScanner(true);
        if (data.sendToScanner && data.payment) {
          setActivePaymentQr(data.payment as PaymentQrDTO);
          const sec = Math.max(
            0,
            Math.floor(
              (new Date(data.payment.expiresAt).getTime() - Date.now()) / 1000
            )
          );
          setQrRemainingSec(sec);
          showToast(
            phoneConnected
              ? `UPI QR opened on Mobile App (${data.payment.upiId})`
              : `UPI QR ready (${data.payment.upiId})`
          );
        }
      } catch {
        if (!buildOfflineUpiQr()) {
          setQrError("Offline: Could not reach server for UPI QR.");
        }
      } finally {
        setGeneratingQr(false);
      }
    },
    [phoneConnected, showToast, stationId, store.name, store.upiId, store.upiName]
  );

  const confirmUpiQrPaid = useCallback(async () => {
    if (!activePaymentQr) return;
    try {
      const res = await fetch("/api/pos/payments/upi-qr", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: activePaymentQr.orderId }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.payment) setActivePaymentQr(data.payment);
        playScanBeep("success");
        showToast("UPI Payment marked Paid ✓");
      }
    } catch {
      // ignore
    }
  }, [activePaymentQr, showToast]);

  useScannerPaymentEvents((msg) => {
    if (msg.type === "payment_qr") {
      setActivePaymentQr(msg.payment);
      const sec = Math.max(
        0,
        Math.floor(
          (new Date(msg.payment.expiresAt).getTime() - Date.now()) / 1000
        )
      );
      setQrRemainingSec(sec);
      return;
    }
    if (msg.type === "payment_status") {
      setActivePaymentQr((prev) => {
        if (!prev || prev.orderId !== msg.orderId) return prev;
        if (msg.status === "PAID" && prev.status !== "PAID") {
          playScanBeep("success");
          showToast("UPI Payment Received ✓ Printing bill...");
        }
        return {
          ...prev,
          status: msg.status,
          paidAt: msg.paidAt ?? prev.paidAt,
        };
      });
      return;
    }
    if (msg.type === "payment_clear") {
      setActivePaymentQr(null);
      setQrRemainingSec(0);
    }
  });

  const activeQrOrderId = activePaymentQr?.orderId ?? null;
  const activeQrStatus = activePaymentQr?.status ?? null;
  const activeQrAmount = activePaymentQr?.amount ?? null;
  const activeQrExpiresAt = activePaymentQr?.expiresAt ?? null;

  // Auto-generate or sync QR when UPI mode is active and cart total > 0
  useEffect(() => {
    if (
      paymentMode !== "UPI" ||
      !liveShowUpiQrOnScanner ||
      totals.grandTotal <= 0 ||
      generatingQr ||
      qrError
    ) {
      return;
    }
    if (!activeQrOrderId) {
      const timer = setTimeout(() => {
        triggerUpiQr(totals.grandTotal);
      }, 50);
      return () => clearTimeout(timer);
    }
    if (activeQrStatus === "ACTIVE" && activeQrAmount !== totals.grandTotal) {
      const timer = setTimeout(() => {
        triggerUpiQr(totals.grandTotal);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [
    paymentMode,
    liveShowUpiQrOnScanner,
    totals.grandTotal,
    activeQrOrderId,
    activeQrStatus,
    activeQrAmount,
    generatingQr,
    qrError,
    triggerUpiQr,
  ]);

  // Live countdown timer for active payment QR
  useEffect(() => {
    if (!activeQrOrderId || activeQrStatus !== "ACTIVE" || !activeQrExpiresAt) {
      return;
    }
    const update = () => {
      const rem = Math.max(
        0,
        Math.floor(
          (new Date(activeQrExpiresAt).getTime() - Date.now()) / 1000
        )
      );
      setQrRemainingSec(rem);
      if (rem <= 0) {
        setActivePaymentQr((prev) =>
          prev && prev.status === "ACTIVE" ? { ...prev, status: "EXPIRED" } : prev
        );
      }
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [activeQrOrderId, activeQrStatus, activeQrExpiresAt]);

  // Fallback status poll while a Store UPI QR is active (in case SSE reconnects)
  useEffect(() => {
    if (!activeQrOrderId || activeQrStatus !== "ACTIVE") return;
    let cancelled = false;
    const pollStatus = async () => {
      try {
        const res = await fetch(
          `/api/pos/payments/upi-qr/status?orderId=${encodeURIComponent(
            activeQrOrderId
          )}`,
          { cache: "no-store" }
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const nextStatus = data?.payment?.status;
        if (!nextStatus || nextStatus === "ACTIVE") return;
        setActivePaymentQr((prev) => {
          if (!prev || prev.orderId !== activeQrOrderId) return prev;
          if (prev.status === nextStatus) return prev;
          if (nextStatus === "PAID" && prev.status !== "PAID") {
            playScanBeep("success");
            showToast("UPI Payment Received ✓ Printing bill...");
          }
          return {
            ...prev,
            status: nextStatus,
            paidAt: data.payment.paidAt ?? prev.paidAt,
          };
        });
      } catch {
        // Ignore transient network errors during fallback poll
      }
    };
    const timer = window.setInterval(pollStatus, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeQrOrderId, activeQrStatus, showToast]);

  const handleCheckout = useCallback(
    async (
      overrideMode?: PaymentMode,
      options?: { autoPrint?: boolean; clearPaidQrOnly?: boolean }
    ) => {
      if (cart.length === 0 || submitting) return;
      const belowMinLine = cart.find((l) => {
        const mode = getLineMode(l);
        const minAllowed = getMinAllowedRate(l.product, mode);
        if (minAllowed <= 0) return false;
        const unitRate = l.customPrice ?? getDefaultLineRate(l.product, mode);
        return unitRate + 0.001 < minAllowed;
      });
      if (belowMinLine) {
        const mode = getLineMode(belowMinLine);
        const minAllowed = getMinAllowedRate(belowMinLine.product, mode);
        setError(
          `Rate for "${belowMinLine.product.name}" cannot be lower than Minimum Selling Price (${formatINR(minAllowed)}).`
        );
        return;
      }

      if (docType !== "ESTIMATE") {
        const deductedByProduct = new Map<string, number>();
        for (const l of cart) {
          if (l.product.id.startsWith("voice_") || isServiceUnit(l.product.unit)) {
            continue;
          }
          deductedByProduct.set(
            l.product.id,
            Number(
              (
                (deductedByProduct.get(l.product.id) || 0) +
                getStockDeduction(l)
              ).toFixed(4)
            )
          );
        }
        const overStockLine = cart.find((l) => {
          if (l.product.id.startsWith("voice_") || isServiceUnit(l.product.unit)) {
            return false;
          }
          const needed = deductedByProduct.get(l.product.id) || 0;
          const avail = Number(l.product.stockQty) || 0;
          return needed > avail + 0.0005 || avail <= 0;
        });
        if (overStockLine) {
          setError(
            `Cannot bill "${overStockLine.product.name}": only ${overStockLine.product.stockQty} ${overStockLine.product.unit} available in stock.`
          );
          return;
        }
      }
      const effectiveMode = overrideMode ?? paymentMode;

      if (
        docType !== "ESTIMATE" &&
        (effectiveMode === "CREDIT" ||
          (effectiveMode === "SPLIT" && splitSum < totals.grandTotal)) &&
        !customerPhone.trim()
      ) {
        setError(
          "Please enter Customer Mobile Number for Credit / Partial Payment bills."
        );
        setPaymentModalOpen(true);
        setTimeout(() => (modalPhoneInputRef.current ?? phoneInputRef.current)?.focus(), 80);
        return;
      }

      setError(null);
      setSubmitting(true);

      const resetBillUi = () => {
        setPaymentModalOpen(false);
        setShowGstinField(false);
        setAutoPrintInvoice(
          options?.autoPrint === true ||
            (options?.autoPrint !== false && isAutoPrintPrinterEnabled())
        );
        setCart([]);
        setCustomerName("");
        setCustomerPhone("");
        setCustomerGstin("");
        setDocType("TAX_INVOICE");
        setBillNotes("");
        setShowNoteInput(false);
        setDiscountValue("");
        setAppliedCoupon(null);
        setCouponCodeInput("");
        setLoyaltyRedeemInput("");
        setServiceChargeInput("");
        setPackagingChargeInput("");
        setOrderType("COUNTER");
        setTableName("");
        setCashTendered("");
        setSplitCash("");
        setSplitUpi("");
        setSplitCard("");
        setCreditPaidNow("");
        setCreditDueDate(defaultDateOffsetIso(7));
        if (options?.clearPaidQrOnly || activePaymentQr?.status === "PAID") {
          setActivePaymentQr(null);
          setQrRemainingSec(0);
        } else if (activePaymentQr) {
          cancelActivePaymentQr();
        }
      };

      const saveOfflineBill = () => {
        const built = buildLocalOfflineInvoice({
          store,
          cashierName: store.ownerName || "Cashier",
          customerName: customerName.trim() || "Walk-in Customer",
          customerPhone: customerPhone.trim() || null,
          notes: billNotes.trim() || null,
          discountType,
          discountValue: Number(discountValue) || 0,
          paymentMode: effectiveMode,
          paidAmount:
            effectiveMode === "CREDIT" ? Number(creditPaidNow) || 0 : undefined,
          upfrontMethod: creditUpfrontMethod,
          cashPaid: Number(splitCash) || 0,
          upiPaid: Number(splitUpi) || 0,
          cardPaid: Number(splitCard) || 0,
          items: cart.map((l) => {
            const mode = getLineMode(l);
            return {
              product: l.product,
              unit: l.customUnit?.trim() || getDefaultLineUnit(l.product, mode),
              unitPrice: l.customPrice ?? getDefaultLineRate(l.product, mode),
              gstRate: l.gstOverride ?? l.product.gstRate,
              gstType: l.product.gstType ?? null,
              qty: l.qty,
              stockQtyDeduction: getStockDeduction(l),
              discountPct: l.discountPct,
            };
          }),
        });

        const updatedMap = new Map(built.updatedProducts.map((p) => [p.id, p]));
        setProducts((prev) => prev.map((p) => updatedMap.get(p.id) ?? p));
        offlineSync?.updateCachedProducts((prev) =>
          prev.map((p) => updatedMap.get(p.id) ?? p)
        );
        offlineSync?.prependCachedInvoice(built.invoice);
        offlineSync?.enqueueOp({
          type: "INVOICE_CREATE",
          label: `Bill #${built.invoice.invoiceNo} • ${formatINR(built.invoice.grandTotal)}`,
          payload: {
            offlineInvoiceNo: built.invoice.invoiceNo,
            customerName: customerName.trim() || "Walk-in Customer",
            customerPhone: customerPhone.trim() || null,
            notes: billNotes.trim() || null,
            discountType,
            discountValue: Number(discountValue) || 0,
            paymentMode: effectiveMode,
            paidAmount:
              effectiveMode === "CREDIT" ? Number(creditPaidNow) || 0 : undefined,
            upfrontMethod: creditUpfrontMethod,
            cashPaid: Number(splitCash) || 0,
            upiPaid: Number(splitUpi) || 0,
            cardPaid: Number(splitCard) || 0,
            items: cart.map((l) => {
              const mode = getLineMode(l);
              return {
                productId: l.product.id,
                unit: l.customUnit?.trim() || getDefaultLineUnit(l.product, mode),
                unitPrice: l.customPrice ?? getDefaultLineRate(l.product, mode),
                gstRate: l.gstOverride ?? l.product.gstRate,
                gstType: l.product.gstType ?? null,
                qty: l.qty,
                stockQtyDeduction: getStockDeduction(l),
                discountPct: l.discountPct,
              };
            }),
            dueDate:
              effectiveMode === "CREDIT" && creditDueDate
                ? creditDueDate
                : undefined,
          },
        });

        setCreatedInvoice(built.invoice);
        resetBillUi();
        showToast("Offline Mode: Bill saved & queued for cron sync ✓");
      };

      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          saveOfflineBill();
          return;
        }

        const res = await fetch("/api/pos/invoices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            docType,
            orderType,
            tableName: orderType === "DINE_IN" ? tableName.trim() || null : null,
            customerName: customerName.trim() || "Walk-in Customer",
            customerPhone: customerPhone.trim() || null,
            customerGstin: customerGstin.trim().toUpperCase() || null,
            notes: billNotes.trim() || null,
            discountType,
            discountValue: Number(discountValue) || 0,
            serviceCharge: Number(serviceChargeInput) || 0,
            packagingCharge: Number(packagingChargeInput) || 0,
            couponCode: appliedCoupon?.code || null,
            loyaltyRedeemed: Number(loyaltyRedeemInput) || 0,
            paymentMode: effectiveMode,
            paidAmount:
              effectiveMode === "CREDIT" ? Number(creditPaidNow) || 0 : undefined,
            upfrontMethod: creditUpfrontMethod,
            dueDate:
              effectiveMode === "CREDIT" && creditDueDate
                ? creditDueDate
                : undefined,
            cashPaid: Number(splitCash) || 0,
            upiPaid: Number(splitUpi) || 0,
            cardPaid: Number(splitCard) || 0,
            items: cart.map((l) => {
              const mode = getLineMode(l);
              return {
                productId: l.product.id,
                productName: l.product.name,
                unit: l.customUnit?.trim() || getDefaultLineUnit(l.product, mode),
                unitPrice: l.customPrice ?? getDefaultLineRate(l.product, mode),
                gstRate: l.gstOverride ?? l.product.gstRate,
                gstType: l.product.gstType ?? null,
                qty: l.qty,
                stockQtyDeduction: getStockDeduction(l),
                discountPct: l.discountPct,
              };
            }),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Failed to generate bill.");
          return;
        }

        // Instant real-time stock sync without page refresh
        if (Array.isArray(data.updatedProducts)) {
          const map = new Map<string, ProductDTO>(
            (data.updatedProducts as ProductDTO[]).map((p) => [p.id, p])
          );
          setProducts((prev) => prev.map((p) => map.get(p.id) ?? p));
          offlineSync?.updateCachedProducts((prev) =>
            prev.map((p) => map.get(p.id) ?? p)
          );
        }
        offlineSync?.prependCachedInvoice(data.invoice);
        setCreatedInvoice(data.invoice);
        resetBillUi();
        router.refresh();
      } catch {
        saveOfflineBill();
      } finally {
        setSubmitting(false);
      }
    },
    [
      cart,
      submitting,
      paymentMode,
      splitSum,
      totals.grandTotal,
      customerPhone,
      customerName,
      customerGstin,
      docType,
      billNotes,
      discountType,
      discountValue,
      orderType,
      tableName,
      appliedCoupon,
      loyaltyRedeemInput,
      serviceChargeInput,
      packagingChargeInput,
      creditPaidNow,
      creditUpfrontMethod,
      creditDueDate,
      splitCash,
      splitUpi,
      splitCard,
      activePaymentQr,
      cancelActivePaymentQr,
      store,
      offlineSync,
      showToast,
      router,
    ]
  );

  const applyVoiceTranscript = useCallback(
    (transcript: string, clearInputOnSuccess = false) => {
      const actions = parseVoiceBillingTranscript(transcript, products);
      if (actions.length === 0) {
        setVoiceStatus(`Heard "${transcript}" — could not parse item/GST.`);
        return;
      }
      playScanBeep();
      setCart((prev) => {
        let next = [...prev];
        for (const act of actions) {
          if (act.type === "CLEAR_BILL") {
            next = [];
          } else if (act.type === "REMOVE_ITEM") {
            next = next.filter(
              (l) => !phoneticMatchText(l.product.name, act.targetName)
            );
          } else if (act.type === "SET_GST") {
            const idx = act.targetName
              ? next.findIndex((l) =>
                  phoneticMatchText(l.product.name, act.targetName!)
                )
              : next.length - 1;
            const targetIdx = idx >= 0 ? idx : next.length - 1;
            if (targetIdx >= 0) {
              next[targetIdx] = {
                ...next[targetIdx],
                product: { ...next[targetIdx].product, gstRate: act.gstRate },
                gstOverride: act.gstRate,
              };
            }
          } else if (act.type === "SET_DISCOUNT") {
            setDiscountType(act.discountType);
            setDiscountValue(String(act.value));
          } else if (act.type === "SET_CUSTOMER") {
            setCustomerName(act.name);
            if (act.phone) setCustomerPhone(act.phone);
          } else if (act.type === "SET_PAYMENT") {
            setPaymentMode(act.mode);
          } else if (act.type === "ADD_PRODUCT") {
            const catProd = act.productId
              ? products.find((p) => p.id === act.productId)
              : null;
            const prod: ProductDTO = catProd
              ? {
                  ...catProd,
                  sellingPrice: act.unitPrice ?? catProd.sellingPrice,
                  gstRate: act.gstRate ?? catProd.gstRate,
                }
              : {
                  id: `voice_${Date.now()}_${Math.random()
                    .toString(36)
                    .slice(2, 6)}`,
                  storeId: store.id,
                  name: act.name,
                  sku: "LOOSE",
                  barcode: "LOOSE",
                  category: "Loose / Custom",
                  brand: null,
                  size: null,
                  color: null,
                  fabric: null,
                  unit: act.unit,
                  packSize: null,
                  allowDecimalQty: true,
                  batchNo: null,
                  expiryDate: null,
                  hsnCode: catMeta.defaultHsn,
                  imageUrl: null,
                  costPrice: 0,
                  mrp: act.unitPrice ?? 10,
                  sellingPrice: act.unitPrice ?? 10,
                  gstRate: act.gstRate ?? 0,
                  stockQty: 9999,
                  lowStockAt: 0,
                  isActive: true,
                };
            const exIdx = next.findIndex((l) => l.product.id === prod.id);
            if (exIdx >= 0) {
              next[exIdx] = {
                ...next[exIdx],
                product: {
                  ...next[exIdx].product,
                  gstRate: act.gstRate ?? next[exIdx].product.gstRate,
                },
                qty: Number((next[exIdx].qty + act.qty).toFixed(3)),
                gstOverride: act.gstRate ?? next[exIdx].gstOverride,
              };
            } else {
              next.push({
                product: prod,
                qty: act.qty,
                discountPct: 0,
                gstOverride: act.gstRate ?? prod.gstRate,
              });
            }
          }
        }
        return next;
      });
      setVoiceStatus(`Applied ${actions.length} command(s) from: "${transcript}"`);
      if (clearInputOnSuccess) setVoiceInput("");
    },
    [products, store.id, catMeta.defaultHsn]
  );

  // Auto-complete bill and open print dialog when active UPI QR is marked PAID (e.g. from mobile app)
  useEffect(() => {
    if (
      !activeQrOrderId ||
      activeQrStatus !== "PAID" ||
      cart.length === 0 ||
      submitting
    ) {
      return;
    }
    if (autoFinalizedOrderIdsRef.current.has(activeQrOrderId)) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (autoFinalizedOrderIdsRef.current.has(activeQrOrderId)) return;
      autoFinalizedOrderIdsRef.current.add(activeQrOrderId);
      handleCheckout("UPI", { autoPrint: true, clearPaidQrOnly: true });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeQrOrderId, activeQrStatus, cart.length, submitting, handleCheckout]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "F1") {
        e.preventDefault();
        setShowShortcutsBar((v) => !v);
      } else if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "F3") {
        e.preventDefault();
        customerInputRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        if (cart.length > 0) {
          handleHoldBill();
        } else if (heldBills.length > 0) {
          handleResumeHeldBill(heldBills[0].id);
        }
      } else if (e.key === "F6") {
        e.preventDefault();
        setScannerOpen((v) => !v);
      } else if (e.key === "F7") {
        e.preventDefault();
        if (cart.length > 0) {
          setPaymentModalOpen(true);
          setTimeout(() => {
            discountInputRef.current?.focus();
            discountInputRef.current?.select();
          }, 60);
        }
      } else if (e.key === "F8" && !quickAddDraft) {
        e.preventDefault();
        if (cart.length === 0) return;
        if (paymentModalOpen) {
          handleCheckout();
        } else {
          setPaymentModalOpen(true);
          if (paymentMode === "UPI" && totals.grandTotal > 0 && !activePaymentQr) {
            triggerUpiQr(totals.grandTotal);
          }
        }
      } else if (e.key === "F9") {
        e.preventDefault();
        setPaymentMode((prev) => {
          const next =
            PAYMENT_MODES[
              (PAYMENT_MODES.indexOf(prev) + 1) % PAYMENT_MODES.length
            ];
          showToast(`Payment mode: ${next}`);
          return next;
        });
      } else if (e.key === "F10" && !quickAddDraft) {
        e.preventDefault();
        setPaymentMode("CASH");
        handleCheckout("CASH");
      } else if (e.key === "Escape") {
        if (weightEditor) setWeightEditor(null);
        else if (scannerOpen) setScannerOpen(false);
        else if (quickAddDraft) setQuickAddDraft(null);
        else if (paymentModalOpen) setPaymentModalOpen(false);
        else if (createdInvoice) setCreatedInvoice(null);
        else if (search) setSearch("");
      } else if (
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        !quickAddDraft &&
        !scannerOpen &&
        !weightEditor &&
        !paymentModalOpen &&
        !createdInvoice
      ) {
        // Universal USB / Bluetooth HID Barcode Scanner capture when focus is outside inputs
        const tag = (document.activeElement?.tagName || "").toUpperCase();
        const inInput =
          tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
        if (!inInput) {
          const now = Date.now();
          if (e.key === "Enter") {
            const scanned = hidBufferRef.current.code.trim();
            hidBufferRef.current = { code: "", lastTs: 0 };
            if (scanned.length >= 4) {
              e.preventDefault();
              handleBarcodeLookup(scanned);
            }
          } else if (e.key.length === 1) {
            const gap = now - hidBufferRef.current.lastTs;
            hidBufferRef.current = {
              code: gap > 120 ? e.key : hidBufferRef.current.code + e.key,
              lastTs: now,
            };
          }
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    cart.length,
    heldBills,
    handleHoldBill,
    handleResumeHeldBill,
    handleCheckout,
    handleBarcodeLookup,
    quickAddDraft,
    weightEditor,
    scannerOpen,
    paymentModalOpen,
    paymentMode,
    totals.grandTotal,
    activePaymentQr,
    triggerUpiQr,
    createdInvoice,
    search,
    showToast,
  ]);

  const liveUpiLink =
    paymentMode === "UPI" && store.upiId && totals.grandTotal > 0
      ? buildUpiLink({
          upiId: store.upiId,
          upiName: store.upiName || store.name,
          amount: totals.grandTotal,
          invoiceNo: `${store.invoicePrefix}-NEW`,
        })
      : "";

  const cashTenderNum = Number(cashTendered) || 0;
  const cashChange = Math.max(0, cashTenderNum - totals.grandTotal);
  const totalAllCategories = categoryCounts.reduce((s, c) => s + c.count, 0);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Mobile Switcher Tabs */}
      <div className="no-print flex border-b border-slate-200 bg-white md:hidden">
        <button
          type="button"
          onClick={() => setMobileTab("ITEMS")}
          className={`flex-1 py-2.5 text-xs font-bold ${
            mobileTab === "ITEMS"
              ? "border-b-2 border-emerald-600 text-emerald-700"
              : "text-slate-500"
          }`}
        >
          {isHospitality
            ? "Menu Catalog"
            : isStationery
            ? "Stationery & Books"
            : isGrocery
            ? "Grocery Catalog"
            : isCloth
            ? "Garment Catalog"
            : "Catalog"}{" "}
          ({totalCount})
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("BILL")}
          className={`flex-1 py-2.5 text-xs font-bold ${
            mobileTab === "BILL"
              ? "border-b-2 border-emerald-600 text-emerald-700"
              : "text-slate-500"
          }`}
        >
          Bill ({totals.totalItems} items) · {formatINR(totals.grandTotal)}
        </button>
      </div>

      {/* Split Workspace */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT PANEL: Category-Wise Load-Balanced Catalog */}
        <section
          className={`min-w-0 flex-1 flex-col overflow-hidden md:border-r border-slate-200 bg-[#F4F6F9] ${
            mobileTab === "ITEMS" ? "flex" : "hidden md:flex"
          }`}
        >
          {/* Search & Scanner Toolbar */}
          <div className="shrink-0 space-y-2 border-b border-slate-200 bg-white p-2.5 sm:p-3">
            <div className="relative flex flex-wrap items-center gap-2">
              <div className="relative min-w-[140px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSearchFocused(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && search.trim()) {
                      e.preventDefault();
                      setSearchFocused(false);
                      handleBarcodeLookup(search);
                    }
                  }}
                  placeholder={
                    isStationery
                      ? "Scan barcode or search book, A4 paper, pen, notebook, stapler... [F2]"
                      : isGrocery
                      ? "Scan barcode or search item, brand, pack size... [F2]"
                      : isCloth
                      ? "Scan hang-tag barcode or search garment, size, color, SKU... [F2]"
                      : "Scan barcode or search item, brand, SKU... [F2]"
                  }
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2 pl-9 pr-8 text-sm text-slate-900 outline-none transition focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-100"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScannerOpen(true)}
                className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-600 cursor-pointer"
                title="Open Camera Barcode Scanner (F6)"
              >
                <Camera className="h-4 w-4 text-emerald-400" />
                <span>
                  {lookingUp ? "Looking up..." : "Scan [F6]"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setUsbModalOpen(true)}
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  usbPrinterReady
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
                title={
                  usbPrinterReady
                    ? "USB Thermal Printer connected (Auto-Print Ready)"
                    : "Connect PeriPeri / USB Thermal Printer (58mm / 80mm)"
                }
              >
                <Printer className="h-4 w-4 text-emerald-600" />
                <span className="hidden xl:inline">
                  {usbPrinterReady ? "USB Ready" : "USB"}
                </span>
              </button>

              {scannerSync && (
                <button
                  type="button"
                  onClick={scannerSync.openPairModal}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 py-2 text-xs font-semibold transition cursor-pointer ${
                    scannerSync.station?.phoneConnected
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  }`}
                  title="Pair Flutter Phone Scanner for live billing"
                >
                  <Smartphone className="h-4 w-4 text-emerald-600" />
                  <span className="hidden md:inline">
                    {scannerSync.station?.phoneConnected ? "Phone Live" : "Phone"}
                  </span>
                </button>
              )}
              {feat.enableReturnExchange && (
                <button
                  type="button"
                  onClick={() => setReturnModalOpen(true)}
                  className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-semibold text-indigo-800 transition hover:bg-indigo-100 cursor-pointer"
                  title="Product Return & Exchange (With Bill QR / Barcode Scan)"
                >
                  <ArrowLeftRight className="h-4 w-4 text-indigo-600" />
                  <span className="hidden sm:inline">Return</span>
                </button>
              )}

              {feat.enableVoiceBilling && (
                <button
                  type="button"
                  onClick={() => setVoiceOpen((v) => !v)}
                  className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                    voiceOpen || voiceListening
                      ? "bg-rose-600 text-white"
                      : "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                  }`}
                  title="Voice Billing (Mic — Bol kar bill banayein)"
                >
                  <Mic className="h-4 w-4" />
                  <span className="hidden md:inline">Voice</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setLooseModalOpen(true)}
                className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                title={
                  feat.isServiceIndustry
                    ? "Add Custom Service / Charge directly to bill"
                    : "Add Custom / Loose Item directly to bill"
                }
              >
                <Plus className="h-3.5 w-3.5" />
                {feat.isServiceIndustry ? "Custom" : "Loose"}
              </button>

              <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => switchCatalogLayout("LIST")}
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    catalogLayout === "LIST"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500"
                  }`}
                  title="Fast Table View (Best for Large Stock)"
                >
                  <List className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => switchCatalogLayout("GRID")}
                  className={`rounded-lg p-1.5 cursor-pointer ${
                    catalogLayout === "GRID"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-500"
                  }`}
                  title="Compact Tile Grid View"
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
              </div>
              </div>

              {searchFocused && searchSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-[65vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-100 px-2.5 pb-1.5 mb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                    <span>Quick Suggestions ({searchSuggestions.length})</span>
                    <span className="hidden sm:inline">
                      Tap item or + Add to bill
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {searchSuggestions.map((sg) => {
                      const isSvcSg = isServiceUnit(sg.unit);
                      const isWeightSg = isProductWeightSold(
                        sg.unit,
                        sg.allowDecimalQty
                      );
                      const outSg = !isSvcSg && sg.stockQty <= 0;
                      return (
                        <div
                          key={sg.id}
                          className="flex flex-col gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 transition hover:border-emerald-200 hover:bg-emerald-50/70 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <button
                            type="button"
                            disabled={outSg}
                            onMouseDown={(e) => {
                              e.preventDefault();
                              if (addToCart(sg)) {
                                setSearchFocused(false);
                              }
                            }}
                            className="flex min-w-0 flex-1 items-start gap-2.5 text-left disabled:opacity-50 sm:items-center cursor-pointer"
                          >
                            <ProductThumb
                              src={sg.imageUrl}
                              alt={sg.name}
                              sizeClass="h-10 w-10 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="line-clamp-2 text-[13px] font-bold leading-snug text-slate-900">
                                {sg.name}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                                <span className="whitespace-nowrap font-extrabold text-slate-900">
                                  {formatINR(sg.sellingPrice)}/{sg.unit}
                                </span>
                                {sg.packSize && (
                                  <span className="whitespace-nowrap rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                    {sg.packSize}
                                  </span>
                                )}
                                {sg.barcode && (
                                  <span className="whitespace-nowrap font-mono text-[10px] text-slate-400">
                                    #{sg.barcode}
                                  </span>
                                )}
                                <span
                                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isSvcSg
                                      ? "bg-indigo-50 text-indigo-700"
                                      : outSg
                                      ? "bg-rose-50 text-rose-700"
                                      : "bg-emerald-100/80 text-emerald-800"
                                  }`}
                                >
                                  {isSvcSg
                                    ? "Service"
                                    : outSg
                                    ? "Out of stock"
                                    : `${sg.stockQty} ${sg.unit} left`}
                                </span>
                              </div>
                            </div>
                          </button>

                          {!outSg && (
                            <div className="flex shrink-0 items-center justify-end gap-1.5">
                              {isWeightSg && (
                                <button
                                  type="button"
                                  onMouseDown={(e) => {
                                    e.preventDefault();
                                    openWeightEditor(sg);
                                  }}
                                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                                  title="Sell by ₹ Amount, Grams, or Manual Price"
                                >
                                  <Scale className="h-3.5 w-3.5" />
                                  ₹ / g
                                </button>
                              )}
                              <button
                                type="button"
                                onMouseDown={(e) => {
                                  e.preventDefault();
                                  addToCart(sg, 1);
                                  setSearchFocused(false);
                                }}
                                className="whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                + Add
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Voice Billing Bar */}
            {voiceOpen && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-2.5 text-xs space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const w = window as unknown as {
                        SpeechRecognition?: new () => {
                          lang: string;
                          interimResults: boolean;
                          onresult: (e: {
                            results: ArrayLike<ArrayLike<{ transcript: string }>>;
                          }) => void;
                          onerror: () => void;
                          onend: () => void;
                          start: () => void;
                        };
                        webkitSpeechRecognition?: new () => {
                          lang: string;
                          interimResults: boolean;
                          onresult: (e: {
                            results: ArrayLike<ArrayLike<{ transcript: string }>>;
                          }) => void;
                          onerror: () => void;
                          onend: () => void;
                          start: () => void;
                        };
                      };
                      const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
                      if (!Rec) {
                        setVoiceStatus(
                          "Browser speech mic unsupported here — type command below and press Apply!"
                        );
                        return;
                      }
                      const rec = new Rec();
                      rec.lang = voiceLang;
                      rec.interimResults = false;
                      setVoiceListening(true);
                      setVoiceStatus("Listening... Speak e.g. 'chaval 5 kg 10 ru per kg aur chaval me 5% gst add kare'");
                      rec.onresult = (ev) => {
                        const said = ev.results?.[0]?.[0]?.transcript || "";
                        setVoiceInput(said);
                        applyVoiceTranscript(said, false);
                      };
                      rec.onerror = () => {
                        setVoiceListening(false);
                        setVoiceStatus("Mic permission denied or speech error — type command cleanly.");
                      };
                      rec.onend = () => setVoiceListening(false);
                      rec.start();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-bold text-white cursor-pointer ${
                      voiceListening ? "bg-rose-600 animate-pulse" : "bg-emerald-600 hover:bg-emerald-700"
                    }`}
                  >
                    {voiceListening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                    {voiceListening ? "Listening..." : "Start Mic"}
                  </button>
                  <select
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value as "hi-IN" | "en-IN")}
                    className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold"
                  >
                    <option value="en-IN">Hinglish (en-IN)</option>
                    <option value="hi-IN">Hindi (hi-IN)</option>
                  </select>
                  <input
                    value={voiceInput}
                    onChange={(e) => setVoiceInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && voiceInput.trim()) {
                        e.preventDefault();
                        applyVoiceTranscript(voiceInput, true);
                      }
                    }}
                    placeholder="Try typing or speaking: chaval 5 kg 10 ru per kg aur chaval me 5% gst add kare"
                    className="min-w-0 w-full sm:w-auto sm:flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs outline-none"
                  />
                </div>
                {voiceStatus && (
                  <div className="text-[11px] font-semibold text-emerald-800">
                    {voiceStatus}
                  </div>
                )}
              </div>
            )}

            {/* Category Filter Pills with Live Item Counts */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setActiveCategory("ALL")}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  activeCategory === "ALL"
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                All ({totalAllCategories || totalCount})
              </button>
              {categoryCounts.map((c) => (
                <button
                  key={c.category}
                  type="button"
                  onClick={() => setActiveCategory(c.category)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    activeCategory === c.category
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {c.category} ({c.count})
                </button>
              ))}
            </div>

            {/* Clothing Retail Quick Size Filter */}
            {isCloth && (
              <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
                <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Size:
                </span>
                {sizes.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setActiveSize(sz)}
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                      activeSize === sz
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:border-indigo-300"
                    }`}
                  >
                    {sz === "ALL" ? "All Sizes" : sz}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto p-3">
            {toast && (
              <div className="mb-2.5 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {toast}
              </div>
            )}

            {catalogLayout === "LIST" && displayedProducts.length > 0 && isHospitality && (
              <div className="space-y-2">
                {displayedProducts.map((p) => {
                  const inCart = cart.find((c) => c.product.id === p.id);
                  const qtyInCart = inCart?.qty ?? 0;
                  const isWeightRow = isProductWeightSold(
                    p.unit,
                    p.allowDecimalQty
                  );
                  return (
                    <HospitalityMenuCard
                      key={p.id}
                      product={p}
                      qtyInCart={qtyInCart}
                      variant="row"
                      isWeightRow={isWeightRow}
                      onAdd={() => addToCart(p)}
                      onIncrement={() => addToCart(p)}
                      onDecrement={() =>
                        setCart((prev) =>
                          prev
                            .map((c) =>
                              c.product.id === p.id
                                ? { ...c, qty: Number((c.qty - 1).toFixed(3)) }
                                : c
                            )
                            .filter((c) => c.qty > 0)
                        )
                      }
                      onOpenWeight={() => openWeightEditor(p)}
                    />
                  );
                })}
              </div>
            )}

            {catalogLayout === "LIST" && displayedProducts.length > 0 && !isHospitality && (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="grid grid-cols-12 items-center gap-1.5 sm:gap-2 border-b border-slate-200 bg-slate-50 px-2.5 sm:px-3 py-2 text-[10.5px] font-extrabold uppercase tracking-wider text-slate-500">
                  <div className={isHospitality ? "col-span-8" : "col-span-5 sm:col-span-6"}>
                    {isHospitality ? "Menu / Thali / Portion" : "Item / Variant"}
                  </div>
                  {!isHospitality && <div className="hidden sm:block sm:col-span-2 text-center">Stock</div>}
                  <div className="col-span-3 sm:col-span-2 text-right">Rate</div>
                  <div className="col-span-4 sm:col-span-2 text-right">Bill</div>
                </div>
                <div className="divide-y divide-slate-100">
                  {displayedProducts.map((p) => {
                    const inCart = cart.find((c) => c.product.id === p.id);
                    const isSvc = isServiceUnit(p.unit) || isHospitality;
                    const lowStock = !isSvc && p.stockQty <= p.lowStockAt;
                    const outOfStock = !isSvc && p.stockQty <= 0;
                    const atMaxStock =
                      !isSvc &&
                      !outOfStock &&
                      Boolean(inCart && inCart.qty >= p.stockQty);
                    const isRowDisabled = outOfStock || atMaxStock;
                    const offPct =
                      p.mrp > p.sellingPrice
                        ? Math.round(((p.mrp - p.sellingPrice) / p.mrp) * 100)
                        : 0;
                    const variantText =
                      p.packSize ||
                      (isStationery
                        ? [p.size, p.color].filter(Boolean).join(" · ")
                        : isCloth
                        ? p.size
                        : "") ||
                      p.brand ||
                      "";
                    const perPack = getPiecesPerPack(p);
                    const hasLoose = perPack > 1;
                    const looseRate = getDefaultLineRate(p, "LOOSE");
                    const looseUnitLabel = getDefaultLineUnit(p, "LOOSE");
                    const isWeightRow = isProductWeightSold(
                      p.unit,
                      p.allowDecimalQty
                    );

                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          if (!isRowDisabled) addToCart(p);
                        }}
                        className={`grid grid-cols-12 items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 transition ${
                          isRowDisabled
                            ? "bg-slate-50/70 opacity-60"
                            : "cursor-pointer hover:bg-emerald-50/60"
                        } ${inCart ? "bg-emerald-50/40" : ""}`}
                      >
                        <div className={`${isHospitality ? "col-span-8" : "col-span-5 sm:col-span-6"} flex min-w-0 items-center gap-2`}>
                          {p.imageUrl && (
                            <ProductThumb
                              src={p.imageUrl}
                              alt={p.name}
                              sizeClass="h-8 w-8 shrink-0"
                              roundedClass="rounded-md"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {p.shortcode && (
                                <span className="shrink-0 rounded bg-slate-900 px-1 py-0.2 font-mono text-[9px] font-bold text-amber-300">
                                  #{p.shortcode}
                                </span>
                              )}
                              <span className="truncate text-[12.5px] font-bold text-slate-900">
                                {p.name}
                              </span>
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-slate-500">
                              <span className="truncate">{p.category}</span>
                              {!isHospitality && (
                                <span
                                  className={`sm:hidden rounded px-1 py-0 text-[9.5px] font-bold ${
                                    isSvc
                                      ? "bg-indigo-50 text-indigo-700"
                                      : outOfStock
                                      ? "bg-rose-100 text-rose-700"
                                      : lowStock
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  {isSvc ? "Svc" : outOfStock ? "Out" : `${p.stockQty} ${p.unit}`}
                                </span>
                              )}
                              {variantText && (
                                <>
                                  <span>·</span>
                                  <span className="font-semibold text-slate-700">
                                    {variantText}
                                  </span>
                                </>
                              )}
                              {!isHospitality && p.barcode && (
                                <>
                                  <span className="hidden sm:inline">·</span>
                                  <span className="hidden sm:inline font-mono text-[10px] text-slate-400">
                                    {p.barcode}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {!isHospitality && (
                        <div className="hidden sm:flex sm:col-span-2 justify-center">
                          <span
                            className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                              isSvc
                                ? "bg-indigo-50 text-indigo-700"
                                : outOfStock
                                ? "bg-rose-100 text-rose-700"
                                : lowStock
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {isSvc
                              ? "Service"
                              : outOfStock
                              ? "Out"
                              : `${p.stockQty} ${p.unit}`}
                          </span>
                        </div>
                        )}

                        <div className="col-span-3 sm:col-span-2 text-right">
                          <div className="text-[12.5px] font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatINR(p.sellingPrice)}
                            <span className="text-[10px] font-medium text-slate-500">
                              /{p.unit}
                            </span>
                          </div>
                          {p.mrp > p.sellingPrice && (
                            <div className="flex items-center justify-end gap-1 text-[9.5px]">
                              <span className="text-slate-400 line-through tabular-nums">
                                {formatINR(p.mrp)}
                              </span>
                              {offPct > 0 && (
                                <span className="font-bold text-emerald-700">
                                  -{offPct}%
                                </span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-1">
                          {!isRowDisabled && hasLoose && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(p, 1, null, false, "LOOSE");
                              }}
                              title={`Sell 1 single ${looseUnitLabel} (${formatINR(looseRate)}) from ${p.unit} of ${perPack}`}
                              className="whitespace-nowrap rounded-md border border-sky-300 bg-sky-50 px-1.5 py-1 text-[10px] font-bold text-sky-900 hover:bg-sky-100 cursor-pointer"
                            >
                              +1 {looseUnitLabel}
                            </button>
                          )}
                          {!isRowDisabled && isWeightRow && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openWeightEditor(p);
                              }}
                              title="Sell by ₹ Amount, Grams or Custom Price"
                              className="whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-1.5 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                            >
                              ₹/g
                            </button>
                          )}
                          <span
                            className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                              atMaxStock
                                ? "bg-amber-600 text-white"
                                : outOfStock
                                ? "bg-slate-200 text-slate-500"
                                : inCart
                                ? "bg-emerald-600 text-white"
                                : "bg-slate-900 text-white"
                            }`}
                          >
                            {outOfStock
                              ? "Out"
                              : atMaxStock
                              ? `${inCart?.qty} MAX`
                              : inCart
                              ? `✓ ${inCart.qty}`
                              : "+ Add"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {catalogLayout === "GRID" && isHospitality && (
              <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {displayedProducts.map((p) => {
                  const inCart = cart.find((c) => c.product.id === p.id);
                  const qtyInCart = inCart?.qty ?? 0;
                  const isWeightRow = isProductWeightSold(
                    p.unit,
                    p.allowDecimalQty
                  );
                  return (
                    <HospitalityMenuCard
                      key={p.id}
                      product={p}
                      qtyInCart={qtyInCart}
                      variant="grid"
                      isWeightRow={isWeightRow}
                      onAdd={() => addToCart(p)}
                      onIncrement={() => addToCart(p)}
                      onDecrement={() =>
                        setCart((prev) =>
                          prev
                            .map((c) =>
                              c.product.id === p.id
                                ? { ...c, qty: Number((c.qty - 1).toFixed(3)) }
                                : c
                            )
                            .filter((c) => c.qty > 0)
                        )
                      }
                      onOpenWeight={() => openWeightEditor(p)}
                    />
                  );
                })}
              </div>
            )}

            {catalogLayout === "GRID" && !isHospitality && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {displayedProducts.map((p) => {
                const inCart = cart.find((c) => c.product.id === p.id);
                const isSvc = isServiceUnit(p.unit) || isHospitality;
                const lowStock = !isSvc && p.stockQty <= p.lowStockAt;
                const outOfStock = !isSvc && p.stockQty <= 0;
                const atMaxStock =
                  !isSvc && !outOfStock && Boolean(inCart && inCart.qty >= p.stockQty);
                const isCardDisabled = outOfStock || atMaxStock;
                const offPct =
                  p.mrp > p.sellingPrice
                    ? Math.round(((p.mrp - p.sellingPrice) / p.mrp) * 100)
                    : 0;
                const subtitleTag =
                  p.packSize ||
                  (isStationery ? [p.size, p.color].filter(Boolean).join(" · ") : p.size) ||
                  "";
                const perPack = getPiecesPerPack(p);
                const hasLoose = perPack > 1;
                const looseRate = getDefaultLineRate(p, "LOOSE");
                const looseUnitLabel = getDefaultLineUnit(p, "LOOSE");

                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={isCardDisabled}
                    onClick={() => addToCart(p)}
                    title={
                      outOfStock
                        ? "Out of stock"
                        : atMaxStock
                        ? `Max stock (${p.stockQty} ${p.unit}) already in bill`
                        : "Add to bill"
                    }
                    className={`group relative flex flex-col justify-between rounded-xl border bg-white p-2.5 text-left transition ${
                      isCardDisabled
                        ? "cursor-not-allowed opacity-55"
                        : "cursor-pointer active:scale-[0.98]"
                    } ${
                      inCart
                        ? "border-emerald-500 ring-2 ring-emerald-100"
                        : outOfStock
                        ? "border-rose-200 bg-rose-50/30"
                        : "border-slate-200 hover:border-emerald-400 hover:shadow-sm"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 max-w-[110px]">
                          {p.category}
                        </span>
                        <span
                          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                            isSvc
                              ? "bg-indigo-50 text-indigo-700"
                              : outOfStock
                              ? "bg-rose-100 text-rose-700"
                              : lowStock
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                        >
                          {isSvc
                            ? "Service"
                            : outOfStock
                            ? "Out"
                            : `${p.stockQty} ${p.unit}`}
                        </span>
                      </div>

                      <div className="mt-2 flex items-start gap-2">
                        {p.imageUrl && (
                          <ProductThumb
                            src={p.imageUrl}
                            alt={p.name}
                            sizeClass="h-10 w-10 shrink-0"
                            roundedClass="rounded-lg"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-[12.5px] font-bold leading-snug text-slate-900">
                            {p.shortcode && (
                              <span className="mr-1 rounded bg-slate-900 px-1 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                                #{p.shortcode}
                              </span>
                            )}
                            {p.name}
                          </h3>
                          {(subtitleTag || p.brand) && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {subtitleTag && (
                                <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 whitespace-nowrap">
                                  {subtitleTag}
                                </span>
                              )}
                              {p.brand && (
                                <span className="truncate rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-600 max-w-[95px]">
                                  {p.brand}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-slate-100 pt-2">
                      <div className="flex items-baseline gap-1 min-w-0 flex-wrap">
                        <span className="text-sm font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatINR(p.sellingPrice)}
                        </span>
                        {p.mrp > p.sellingPrice && (
                          <span className="text-[10px] text-slate-400 line-through tabular-nums whitespace-nowrap">
                            {formatINR(p.mrp)}
                          </span>
                        )}
                        {offPct > 0 && (
                          <span className="rounded bg-emerald-50 px-1 py-0.5 text-[9px] font-bold text-emerald-700 whitespace-nowrap">
                            {offPct}% OFF
                          </span>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {!isCardDisabled && hasLoose && (
                          <span
                            role="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.stopPropagation();
                              addToCart(p, 1, null, false, "LOOSE");
                            }}
                            title={`Sell 1 loose ${looseUnitLabel} (${formatINR(looseRate)})`}
                            className="whitespace-nowrap rounded-md border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-sky-900 hover:bg-sky-100"
                          >
                            +1 {looseUnitLabel}
                          </span>
                        )}
                        {!isCardDisabled &&
                          isProductWeightSold(p.unit, p.allowDecimalQty) && (
                            <span
                              role="button"
                              tabIndex={-1}
                              onClick={(e) => {
                                e.stopPropagation();
                                openWeightEditor(p);
                              }}
                              title="Sell by ₹ Amount, Grams or Custom Price"
                              className="whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100"
                            >
                              ₹/g
                            </span>
                          )}
                        {inCart && (
                          <span
                            className={`flex h-5 min-w-5 whitespace-nowrap items-center justify-center rounded-full px-1.5 text-[10px] font-bold text-white tabular-nums ${
                              atMaxStock ? "bg-amber-600" : "bg-emerald-600"
                            }`}
                          >
                            {atMaxStock ? `${inCart.qty} MAX` : inCart.qty}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            )}

            {hasMore && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  disabled={loadingCatalog}
                  onClick={() =>
                    fetchCatalogPage({
                      q: search,
                      category: activeCategory,
                      size: activeSize,
                      pageNum: page + 1,
                      append: true,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                >
                  {loadingCatalog && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Load More ({products.length} of {totalCount})
                </button>
              </div>
            )}

            {!loadingCatalog && displayedProducts.length === 0 && (
              <div className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                No matching items found. Press{" "}
                <strong className="text-slate-700">Enter</strong> after scanning
                a barcode or click{" "}
                <strong className="text-slate-700">Scan [F6]</strong> to add an
                item immediately.
              </div>
            )}
          </div>

          {cart.length > 0 && (
            <div className="shrink-0 border-t border-emerald-200 bg-white px-3 py-2 shadow-lg md:hidden">
              <button
                type="button"
                onClick={() => setMobileTab("BILL")}
                className="flex w-full items-center justify-between rounded-xl bg-emerald-600 px-3.5 py-2.5 text-white shadow-sm active:scale-[0.99] cursor-pointer"
              >
                <div className="flex items-center gap-2 text-xs font-extrabold">
                  <span className="rounded-md bg-white/20 px-2 py-0.5 tabular-nums">
                    {totals.totalItems} items
                  </span>
                  <span>View Bill &amp; Checkout</span>
                </div>
                <span className="text-sm font-black tabular-nums">
                  {formatINR(totals.grandTotal)} →
                </span>
              </button>
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Active Bill / Cart & Checkout */}
        <aside
          className={`h-full min-h-0 min-w-0 w-full shrink-0 flex-col bg-white md:w-[350px] lg:w-[435px] xl:w-[505px] 2xl:w-[540px] ${
            mobileTab === "BILL" ? "flex" : "hidden md:flex"
          }`}
        >
          {/* Held Bills Strip */}
          {heldBills.length > 0 && (
            <div className="shrink-0 flex items-center gap-1.5 overflow-x-auto border-b border-amber-200 bg-amber-50 px-3 py-1.5">
              <span className="text-[10px] font-bold uppercase text-amber-800 shrink-0">
                Parked:
              </span>
              {heldBills.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => handleResumeHeldBill(h.id)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[10px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                >
                  <Play className="h-2.5 w-2.5 text-emerald-600" />
                  {h.label} ({h.cart.length})
                </button>
              ))}
            </div>
          )}

          {/* Customer Quick Strip */}
          <div className="shrink-0 border-b border-slate-200 bg-slate-50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-white px-2.5 py-1 shadow-2xs">
                <ShoppingCart className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span className="text-xs font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {docType === "ESTIMATE"
                    ? `Estimate #EST-${String(store.nextInvoiceNo).padStart(4, "0")}`
                    : `Invoice #${store.invoicePrefix}-${String(store.nextInvoiceNo).padStart(4, "0")}`}
                </span>
                {cart.length > 0 && (
                  <span className="rounded-full bg-emerald-100 px-1.5 py-0.2 text-[10px] font-bold text-emerald-800 tabular-nums">
                    {cart.length} item{cart.length > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setDocType((d) => (d === "TAX_INVOICE" ? "ESTIMATE" : "TAX_INVOICE"))
                  }
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
                    docType === "ESTIMATE"
                      ? "border-indigo-500 bg-indigo-600 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                  title="Toggle Tax Invoice vs Quotation/Estimate"
                >
                  <FileText className="h-3 w-3" />
                  {docType === "ESTIMATE" ? "Estimate Mode" : "Estimate?"}
                </button>
                <button
                  type="button"
                  onClick={() => setShowNoteInput((v) => !v)}
                  className={`inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer ${
                    billNotes || showNoteInput
                      ? "text-indigo-700"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  <StickyNote className="h-3.5 w-3.5" />
                  Note
                </button>
                {cart.length > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={handleHoldBill}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 hover:underline cursor-pointer"
                      title="Park Bill (F4)"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      Hold [F4]
                    </button>
                    <button
                      type="button"
                      onClick={() => setCart([])}
                      className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Channel / Order Mode Selector (Controlled by Super Admin Category) */}
            {(feat.enableTablesKot || feat.enableOnlineOrders) && (
              <div className="mt-2 space-y-1.5">
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      { id: "COUNTER" as const, label: "Counter", show: true },
                      {
                        id: "DINE_IN" as const,
                        label: term.dineInModeLabel,
                        show: feat.enableTablesKot,
                      },
                      {
                        id: "TAKEAWAY" as const,
                        label: "Takeaway",
                        show: feat.enableOnlineOrders || feat.enableTablesKot,
                      },
                      {
                        id: "DELIVERY" as const,
                        label: "Delivery",
                        show: feat.enableOnlineOrders,
                      },
                      {
                        id: "SWIGGY" as const,
                        label: "Swiggy",
                        show: feat.enableOnlineOrders,
                      },
                      {
                        id: "ZOMATO" as const,
                        label: "Zomato",
                        show: feat.enableOnlineOrders,
                      },
                    ] as const
                  )
                    .filter((m) => m.show)
                    .map((mode) => (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setOrderType(mode.id)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition cursor-pointer ${
                          orderType === mode.id
                            ? "bg-slate-900 text-white"
                            : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {mode.label}
                      </button>
                    ))}
                </div>
                {orderType === "DINE_IN" && feat.enableTablesKot && (
                  <input
                    value={tableName}
                    onChange={(e) => setTableName(e.target.value)}
                    placeholder={`${term.tablesNavLabel} Name / No (e.g. T1, R-101)`}
                    className="w-full rounded-lg border border-orange-300 bg-orange-50/40 px-2.5 py-1 text-xs font-semibold text-slate-800 outline-none focus:border-orange-500"
                  />
                )}
              </div>
            )}

            <div className="relative mt-2 grid grid-cols-2 gap-2">
              <div className="relative">
                <User className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  ref={customerInputRef}
                  type="text"
                  value={customerName}
                  onFocus={() => setCustomerLookupOpen(true)}
                  onBlur={() => setTimeout(() => setCustomerLookupOpen(false), 180)}
                  onChange={(e) => {
                    setCustomerName(e.target.value);
                    setCustomerLookupOpen(true);
                  }}
                  placeholder="Customer Name [F3]"
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-2 text-xs text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>
              <input
                ref={phoneInputRef}
                type="tel"
                value={customerPhone}
                onFocus={() => setCustomerLookupOpen(true)}
                onBlur={() => setTimeout(() => setCustomerLookupOpen(false), 180)}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  setCustomerLookupOpen(true);
                }}
                placeholder={
                  paymentMode === "CREDIT"
                    ? "Mobile Number * (Required)"
                    : "Mobile Number (Optional)"
                }
                className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-600 ${
                  paymentMode === "CREDIT" && !customerPhone.trim()
                    ? "border-amber-400 ring-1 ring-amber-200"
                    : "border-slate-300"
                }`}
              />

              {(() => {
                const cachedCusts = offlineSync?.snapshot?.customers ?? [];
                const q = (customerPhone || customerName).trim().toLowerCase();
                if (!customerLookupOpen || !q || cachedCusts.length === 0) {
                  const matchedDue = customerPhone.trim()
                    ? cachedCusts.find(
                        (c) =>
                          c.phone === customerPhone.trim() && c.balanceDue > 0
                      )
                    : null;
                  if (!matchedDue) return null;
                  return (
                    <div className="col-span-2 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900">
                      <span>Saved Customer: {matchedDue.name}</span>
                      <span>Prev Due: {formatINR(matchedDue.balanceDue)}</span>
                    </div>
                  );
                }
                const hits = cachedCusts
                  .filter(
                    (c) =>
                      c.phone.toLowerCase().includes(q) ||
                      c.name.toLowerCase().includes(q)
                  )
                  .slice(0, 4);
                if (hits.length === 0) return null;
                return (
                  <div className="absolute left-0 right-0 top-9 z-20 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                    {hits.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setCustomerName(c.name);
                          setCustomerPhone(c.phone);
                          setCustomerGstin(c.gstin || "");
                          setCustomerLookupOpen(false);
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-slate-100 cursor-pointer"
                      >
                        <span>
                          <strong className="text-slate-900">{c.name}</strong>{" "}
                          <span className="text-slate-500">· {c.phone}</span>
                        </span>
                        {c.balanceDue > 0 && (
                          <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                            Due {formatINR(c.balanceDue)}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                );
              })()}
            </div>

            <div className="mt-1.5 flex items-center justify-between gap-2">
              {showGstinField || customerGstin.trim() ? (
                <input
                  type="text"
                  value={customerGstin}
                  onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                  placeholder="Customer GSTIN (Optional B2B)"
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] uppercase outline-none focus:border-emerald-600"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setShowGstinField(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-500 hover:border-emerald-400 hover:text-emerald-700 cursor-pointer"
                >
                  + B2B GSTIN
                </button>
              )}
              {cart.length > 0 && (
                <span className="ml-auto rounded-full bg-emerald-100 px-2 py-0.5 text-[10.5px] font-bold text-emerald-800 tabular-nums">
                  {totals.totalItems} item{totals.totalItems > 1 ? "s" : ""} ·{" "}
                  {Number(totals.totalUnits.toFixed(2))} qty
                </span>
              )}
            </div>

            {showNoteInput && (
              <input
                type="text"
                value={billNotes}
                onChange={(e) => setBillNotes(e.target.value)}
                placeholder={
                  isCloth
                    ? "Alteration, exchange, or gift wrap note (printed on invoice)..."
                    : "Delivery or order note (printed on invoice)..."
                }
                className="mt-2 w-full rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500"
              />
            )}
          </div>

          {/* Cart Items List (Auto-scrolls smoothly to new items) */}
          <div
            ref={cartListRef}
            className="min-h-0 flex-1 overflow-y-auto divide-y divide-slate-100 px-3 py-1"
          >
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center text-slate-400">
                <ShoppingCart className="h-10 w-10 text-slate-200" />
                <p className="mt-2 text-xs font-semibold text-slate-500">
                  No items in current bill
                </p>
                <p className="mt-0.5 text-[11px] max-w-[250px]">
                  {isGrocery
                    ? "Scan barcodes or select grocery items on the left to start billing."
                    : "Select garments or scan hang tags [F2] to start billing."}
                </p>
              </div>
            ) : (
              cart.map((line) => {
                const mode = getLineMode(line);
                const perPack = getPiecesPerPack(line.product);
                const hasPackBreakup = perPack > 1;
                const displayUnit =
                  line.customUnit?.trim() ||
                  getDefaultLineUnit(line.product, mode);
                const effectiveUnitPrice =
                  line.customPrice ?? getDefaultLineRate(line.product, mode);
                const minAllowedRate = getMinAllowedRate(line.product, mode);
                const belowMinRate =
                  minAllowedRate > 0 && effectiveUnitPrice + 0.001 < minAllowedRate;
                const grossLine = effectiveUnitPrice * line.qty;
                const netLine = grossLine * (1 - line.discountPct / 100);
                const cashDiscAmt = Math.max(
                  0,
                  Number((grossLine - netLine).toFixed(2))
                );
                const discMode = line.discMode ?? "CASH";
                const isWeightUnitLine =
                  mode === "PACK" &&
                  isProductWeightSold(
                    displayUnit,
                    line.product.allowDecimalQty
                  );
                const step = isWeightUnitLine ? 0.25 : 1;
                const isSvcLine =
                  isServiceUnit(line.product.unit) ||
                  (feat.isServiceIndustry && !line.product.isRawMaterial);
                const totalPacks = Math.max(
                  0,
                  Number(line.product.stockQty) || 0
                );
                const otherModeUsedPacks = cart
                  .filter(
                    (c) =>
                      c.product.id === line.product.id && !isSameCartLine(c, line)
                  )
                  .reduce((sum, c) => sum + getStockDeduction(c), 0);
                const modeScale = mode === "LOOSE" ? perPack : 1;
                const availableStock = isSvcLine
                  ? 999999
                  : Number(
                      Math.max(
                        0,
                        (totalPacks - otherModeUsedPacks) * modeScale
                      ).toFixed(3)
                    );
                const exceedsStock = !isSvcLine && line.qty > availableStock;
                const atMaxStock = !isSvcLine && line.qty >= availableStock;
                const isKg = displayUnit.trim().toLowerCase() === "kg";
                const gramLabel =
                  isKg && line.qty < 10
                    ? ` (${Math.round(line.qty * 1000)}g)`
                    : "";

                return (
                  <div
                    key={`${line.product.id}:${mode}`}
                    data-cart-item-id={line.product.id}
                    className="py-3 space-y-2 transition hover:bg-slate-50/50"
                  >
                    {/* Row 1: Full Product Name, Variant Tags & Line Total */}
                    <div className="flex items-start justify-between gap-2.5">
                      <ProductThumb
                        src={line.product.imageUrl}
                        alt={line.product.name}
                        sizeClass="h-9 w-9 shrink-0"
                        roundedClass="rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 text-[12.5px] font-bold leading-snug text-slate-900">
                          {line.product.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                          {line.product.packSize && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.2 font-semibold text-slate-600">
                              {line.product.packSize}
                            </span>
                          )}
                          {(line.product.size || line.product.color) && (
                            <span className="rounded bg-indigo-50 px-1.5 py-0.2 font-semibold text-indigo-700">
                              {[line.product.size, line.product.color]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          )}
                          {hasPackBreakup && (
                            <button
                              type="button"
                              onClick={() => {
                                const targetMode: CartSaleMode =
                                  mode === "PACK" ? "LOOSE" : "PACK";
                                setCart((prev) => {
                                  const targetExists = prev.some(
                                    (c) =>
                                      c.product.id === line.product.id &&
                                      getLineMode(c) === targetMode
                                  );
                                  if (targetExists) {
                                    return prev.filter((c) => !isSameCartLine(c, line));
                                  }
                                  return prev.map((c) => {
                                    if (!isSameCartLine(c, line)) return c;
                                    const nextMax = isSvcLine
                                      ? 999999
                                      : Math.floor(
                                          totalPacks *
                                            (targetMode === "LOOSE" ? perPack : 1)
                                        );
                                    const nextQty = Math.min(
                                      Math.max(1, c.qty),
                                      Math.max(1, nextMax)
                                    );
                                    return {
                                      ...c,
                                      saleMode: targetMode,
                                      qty: nextQty,
                                      customPrice: null,
                                      customUnit: null,
                                      rateDraft: undefined,
                                    };
                                  });
                                });
                              }}
                              title={`Switch between Full ${line.product.unit} and Single Loose ${line.product.looseUnit || "pcs"} (1 ${line.product.unit} = ${perPack} ${line.product.looseUnit || "pcs"})`}
                              className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-bold transition cursor-pointer ${
                                mode === "LOOSE"
                                  ? "bg-teal-100 text-teal-900 border border-teal-300"
                                  : "bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
                              }`}
                            >
                              {mode === "LOOSE"
                                ? `Loose ${line.product.looseUnit || "pcs"} (1=${perPack})`
                                : `${line.product.unit} (${perPack} ${line.product.looseUnit || "pcs"}) ⇄`}
                            </button>
                          )}
                          {typeof line.product.wholesalePrice === "number" &&
                            line.product.wholesalePrice > 0 &&
                            mode === "PACK" && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev.map((c) =>
                                      isSameCartLine(c, line)
                                        ? {
                                            ...c,
                                            customPrice: line.product.wholesalePrice!,
                                            rateDraft: undefined,
                                          }
                                        : c
                                    )
                                  )
                                }
                                title="Apply Wholesale Price"
                                className="rounded border border-violet-200 bg-violet-50 px-1.5 py-0.2 font-bold text-violet-800 hover:bg-violet-100 cursor-pointer"
                              >
                                WS {formatINR(line.product.wholesalePrice)}
                              </button>
                            )}
                          {belowMinRate && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.2 font-bold text-rose-800">
                              Min {formatINR(minAllowedRate)}
                            </span>
                          )}
                          {(atMaxStock || exceedsStock) && (
                            <span
                              className={`rounded px-1.5 py-0.2 font-bold ${
                                exceedsStock
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {exceedsStock
                                ? `Exceeds Stock (${availableStock})`
                                : `Max Stock (${availableStock})`}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <div className="text-right">
                          <div className="text-[13px] font-extrabold text-slate-900 tabular-nums">
                            {formatINR(netLine)}
                          </div>
                          {line.discountPct > 0 && (
                            <div className="text-[9.5px] font-bold text-emerald-700 tabular-nums">
                              -{formatINR(cashDiscAmt)} disc (
                              {Number(line.discountPct.toFixed(1))}%)
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev.filter((c) => !isSameCartLine(c, line))
                            )
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Remove Item"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Row 2: Single-Row Inline Controls (Rate, Unit, Editable Qty, Discount, GST) */}
                    <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50 px-2 py-1.5">
                      {/* Rate / Editable Unit */}
                      <div className="flex min-w-0 items-center gap-1 text-[11px]">
                        <span className="text-[10px] font-semibold text-slate-400">
                          Rate
                        </span>
                        <div
                          className={`inline-flex items-center rounded-md border bg-white px-1.5 py-0.5 focus-within:border-emerald-600 ${
                            belowMinRate ? "border-rose-400" : "border-slate-200"
                          }`}
                        >
                          <span className="text-[10.5px] font-semibold text-slate-500">
                            ₹
                          </span>
                          <input
                            type="number"
                            min={0}
                            step="0.5"
                            value={
                              line.rateDraft !== undefined
                                ? line.rateDraft
                                : String(effectiveUnitPrice)
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw.startsWith("-")) return;
                              const trimmed = raw.trim();
                              const num = Number(trimmed);
                              const parsed =
                                trimmed === "" || !Number.isFinite(num)
                                  ? null
                                  : Math.max(0, num);
                              setCart((prev) =>
                                prev.map((c) =>
                                  isSameCartLine(c, line)
                                    ? {
                                        ...c,
                                        rateDraft: raw,
                                        ...(parsed !== null
                                          ? { customPrice: parsed }
                                          : {}),
                                      }
                                    : c
                                )
                              );
                            }}
                            onBlur={() => {
                              setCart((prev) =>
                                prev.map((c) => {
                                  if (!isSameCartLine(c, line)) return c;
                                  if (c.rateDraft === undefined) return c;
                                  const raw = c.rateDraft.trim();
                                  const num = Number(raw);
                                  const parsed =
                                    raw === "" || !Number.isFinite(num)
                                      ? getDefaultLineRate(c.product, mode)
                                      : Math.max(0, num);
                                  return {
                                    ...c,
                                    customPrice: Number(parsed.toFixed(2)),
                                    rateDraft: undefined,
                                  };
                                })
                              );
                            }}
                            title="Type, scroll, or step Rate by 0.5 (minimum 0)"
                            className="w-13 bg-transparent pl-0.5 text-[11px] font-bold tabular-nums text-slate-900 outline-none"
                          />
                        </div>
                        {line.unitEditing ? (
                          <div className="inline-flex items-center rounded-md border border-emerald-500 bg-white px-1 py-0.5">
                            <span className="text-[10px] font-bold text-slate-400">
                              /
                            </span>
                            <input
                              type="text"
                              autoFocus
                              value={line.customUnit ?? displayUnit}
                              onChange={(e) => {
                                const val = e.target.value.slice(0, 16);
                                setCart((prev) =>
                                  prev.map((c) =>
                                    isSameCartLine(c, line)
                                      ? { ...c, customUnit: val }
                                      : c
                                  )
                                );
                              }}
                              onBlur={() =>
                                setCart((prev) =>
                                  prev.map((c) =>
                                    isSameCartLine(c, line)
                                      ? {
                                          ...c,
                                          customUnit:
                                            (c.customUnit || "").trim() || null,
                                          unitEditing: false,
                                        }
                                      : c
                                  )
                                )
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" || e.key === "Escape") {
                                  e.currentTarget.blur();
                                }
                              }}
                              placeholder={getDefaultLineUnit(line.product, mode)}
                              className="w-12 bg-transparent pl-0.5 text-[10.5px] font-bold text-slate-800 outline-none"
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  isSameCartLine(c, line)
                                    ? {
                                        ...c,
                                        customUnit: c.customUnit ?? displayUnit,
                                        unitEditing: true,
                                      }
                                    : c
                                )
                              )
                            }
                            title={`Unit: /${displayUnit}${gramLabel} — click to edit manually`}
                            className="max-w-[60px] truncate whitespace-nowrap rounded border border-transparent px-1 py-0.5 text-[10.5px] font-semibold text-slate-600 underline decoration-dotted decoration-slate-300 underline-offset-2 hover:border-slate-200 hover:bg-white hover:text-slate-900 cursor-pointer"
                          >
                            /{displayUnit}
                            {gramLabel}
                          </button>
                        )}
                        {isWeightUnitLine && (
                          <button
                            type="button"
                            onClick={() => openWeightEditor(line.product, line)}
                            className="shrink-0 rounded border border-amber-300 bg-amber-50 px-1 py-0.5 text-[9.5px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                            title="Enter ₹ Amount, Grams, or Custom Rate"
                          >
                            ₹/g
                          </button>
                        )}
                      </div>

                      {/* Qty Stepper (Manual Editable) + Disc + GST */}
                      <div className="flex shrink-0 items-center gap-1.5">
                        <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((c) =>
                                    isSameCartLine(c, line)
                                      ? {
                                          ...c,
                                          qtyDraft: undefined,
                                          qty: Number((c.qty - step).toFixed(3)),
                                        }
                                      : c
                                  )
                                  .filter((c) => c.qty > 0)
                              )
                            }
                            className="rounded p-1 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            title="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            step={isWeightUnitLine ? "0.001" : "1"}
                            min={isWeightUnitLine ? 0.001 : 1}
                            max={availableStock > 0 ? availableStock : undefined}
                            value={
                              line.qtyDraft !== undefined
                                ? line.qtyDraft
                                : String(line.qty)
                            }
                            onChange={(e) => {
                              const raw = e.target.value;
                              if (raw.startsWith("-")) return;
                              const trimmed = raw.trim();
                              const num = Number(trimmed);
                              let parsedQty: number | null = null;
                              if (trimmed !== "" && Number.isFinite(num) && num > 0) {
                                const clamped = Math.min(
                                  availableStock > 0 ? availableStock : num,
                                  isWeightUnitLine
                                    ? Number(num.toFixed(3))
                                    : Math.max(1, Math.round(num))
                                );
                                parsedQty = clamped;
                              }
                              setCart((prev) =>
                                prev.map((c) =>
                                  isSameCartLine(c, line)
                                    ? {
                                        ...c,
                                        qtyDraft: raw,
                                        ...(parsedQty !== null
                                          ? { qty: parsedQty }
                                          : {}),
                                      }
                                    : c
                                )
                              );
                            }}
                            onBlur={() =>
                              setCart((prev) =>
                                prev.map((c) => {
                                  if (!isSameCartLine(c, line)) return c;
                                  if (c.qtyDraft === undefined) return c;
                                  const raw = c.qtyDraft.trim();
                                  const num = Number(raw);
                                  const minQty = isWeightUnitLine ? 0.001 : 1;
                                  const valid =
                                    raw !== "" && Number.isFinite(num) && num > 0
                                      ? isWeightUnitLine
                                        ? Number(Math.max(minQty, num).toFixed(3))
                                        : Math.max(1, Math.round(num))
                                      : c.qty;
                                  const clamped =
                                    availableStock > 0
                                      ? Math.min(availableStock, valid)
                                      : valid;
                                  return {
                                    ...c,
                                    qty: clamped,
                                    qtyDraft: undefined,
                                  };
                                })
                              )
                            }
                            title="Type quantity manually or use +/-"
                            className={`${
                              isWeightUnitLine ? "w-12" : "w-10"
                            } bg-transparent text-center text-xs font-extrabold tabular-nums text-slate-900 outline-none`}
                          />
                          <button
                            type="button"
                            disabled={atMaxStock}
                            title={
                              atMaxStock
                                ? `Max available stock reached (${availableStock})`
                                : "Increase quantity"
                            }
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) => {
                                  if (!isSameCartLine(c, line)) return c;
                                  const nextQty = Number((c.qty + step).toFixed(3));
                                  if (nextQty > availableStock) return c;
                                  return { ...c, qtyDraft: undefined, qty: nextQty };
                                })
                              )
                            }
                            className="rounded p-1 text-slate-600 hover:bg-slate-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-35"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>

                        <div
                          className="flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50/50 px-1.5 py-1 text-[10.5px]"
                          title={
                            discMode === "CASH"
                              ? "Item Cash Discount (₹) — click ₹/% to switch"
                              : "Item Discount (%) — click ₹/% to switch"
                          }
                        >
                          <span className="text-[9.5px] font-semibold text-slate-500">
                            Disc
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={
                              line.discDraft !== undefined
                                ? line.discDraft
                                : line.discountPct > 0
                                ? String(
                                    discMode === "CASH"
                                      ? Number(cashDiscAmt.toFixed(2))
                                      : Number(line.discountPct.toFixed(2))
                                  )
                                : ""
                            }
                            onChange={(e) => {
                              const draft = sanitizeDecimalDraft(e.target.value);
                              const rawNum = Math.max(0, Number(draft) || 0);
                              const pct =
                                discMode === "CASH"
                                  ? grossLine > 0
                                    ? Math.min(100, (rawNum / grossLine) * 100)
                                    : 0
                                  : Math.min(100, rawNum);
                              setCart((prev) =>
                                prev.map((c) =>
                                  isSameCartLine(c, line)
                                    ? { ...c, discDraft: draft, discountPct: pct }
                                    : c
                                )
                              );
                            }}
                            onBlur={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  isSameCartLine(c, line)
                                    ? { ...c, discDraft: undefined }
                                    : c
                                )
                              )
                            }
                            placeholder="0"
                            className="w-12 sm:w-14 bg-transparent text-right font-bold tabular-nums text-slate-900 outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  isSameCartLine(c, line)
                                    ? {
                                        ...c,
                                        discDraft: undefined,
                                        discMode:
                                          (c.discMode ?? "CASH") === "CASH"
                                            ? "PCT"
                                            : "CASH",
                                      }
                                    : c
                                )
                              )
                            }
                            title="Switch Cash (₹) or Percent (%) discount"
                            className="rounded bg-emerald-600 px-1.5 py-0.5 text-[9px] font-extrabold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            {discMode === "CASH" ? "₹" : "%"}
                          </button>
                        </div>

                        <select
                          value={line.gstOverride ?? line.product.gstRate}
                          onChange={(e) => {
                            const rate = Number(e.target.value);
                            setCart((prev) =>
                              prev.map((c) =>
                                isSameCartLine(c, line)
                                  ? { ...c, gstOverride: rate }
                                  : c
                              )
                            );
                          }}
                          title="Item GST Slab %"
                          className="rounded-md border border-slate-200 bg-white px-1.5 py-1 text-[10.5px] font-bold text-slate-700 outline-none cursor-pointer"
                        >
                          {[0, 5, 12, 18, 28].map((r) => (
                            <option key={r} value={r}>
                              {r}% GST
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {isWeightUnitLine && (
                      <div className="flex items-center gap-1 text-[10px]">
                        <span className="text-slate-400">Quick weight:</span>
                        {[0.25, 0.5, 1, 2, 5].map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.product.id === line.product.id
                                    ? { ...c, qty: w }
                                    : c
                                )
                              )
                            }
                            className={`rounded border px-1.5 py-0.5 font-semibold cursor-pointer ${
                              line.qty === w
                                ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-50 text-slate-600"
                            }`}
                          >
                            {w} {line.product.unit}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Compact Bill Summary & Action Footer (Opens Payment & Print Modal) */}
          <div className="shrink-0 space-y-2 border-t border-slate-200 bg-slate-50 p-3">
            {error && !paymentModalOpen && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700">
                {error}
              </div>
            )}

            {/* Compact Totals Card */}
            <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-600">
                <span>
                  Subtotal ({totals.totalItems} items ·{" "}
                  {Number(totals.totalUnits.toFixed(2))} qty)
                </span>
                <span className="font-semibold tabular-nums">
                  {formatINR(totals.rawSubtotal)}
                </span>
              </div>
              {totals.billDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>
                    Bill Discount{appliedCoupon ? ` (${appliedCoupon.code})` : ""}
                  </span>
                  <span className="font-semibold tabular-nums">
                    -{formatINR(totals.billDiscount)}
                  </span>
                </div>
              )}
              {totals.serviceCharge + totals.packagingCharge > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Service / Packaging Charges</span>
                  <span className="tabular-nums">
                    +{formatINR(totals.serviceCharge + totals.packagingCharge)}
                  </span>
                </div>
              )}
              {store.gstEnabled && (
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>
                    GST ({store.taxInclusive ? "Included" : "Added"})
                  </span>
                  <span className="tabular-nums">
                    {formatINR(totals.taxAmount)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between border-t border-slate-200 pt-1.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-extrabold text-slate-900 sm:text-base">
                    Grand Total
                  </span>
                  {cart.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalOpen(true);
                        setTimeout(() => {
                          discountInputRef.current?.focus();
                          discountInputRef.current?.select();
                        }, 60);
                      }}
                      className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:border-emerald-400 hover:text-emerald-700 cursor-pointer"
                      title="Add Discount / Coupon [F7]"
                    >
                      + Disc / Coupon
                    </button>
                  )}
                </div>
                <span className="text-base font-extrabold tabular-nums text-emerald-700 sm:text-lg">
                  {formatINR(totals.grandTotal)}
                </span>
              </div>
              {totals.mrpSavings > 0 && (
                <div className="rounded-md bg-emerald-50 px-2 py-0.5 text-center text-[10.5px] font-bold text-emerald-800">
                  Customer Saves {formatINR(totals.mrpSavings)} on MRP!
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {(feat.enableTablesKot || feat.enableKdsKitchen) && (
                <button
                  type="button"
                  disabled={cart.length === 0 || firingKot || submitting}
                  onClick={async () => {
                    setFiringKot(true);
                    setError(null);
                    try {
                      const res = await fetch("/api/pos/kots", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          channel: orderType === "COUNTER" ? "DINE_IN" : orderType,
                          tableName: tableName.trim() || undefined,
                          customerName: customerName.trim() || "Walk-in",
                          customerPhone: customerPhone.trim() || undefined,
                          items: cart.map((l) => {
                            const mode = getLineMode(l);
                            return {
                              productId: l.product.id.startsWith("voice_") ? null : l.product.id,
                              productName: l.product.name,
                              unit: l.customUnit?.trim() || getDefaultLineUnit(l.product, mode),
                              qty: l.qty,
                              unitPrice: l.customPrice ?? getDefaultLineRate(l.product, mode),
                              gstRate: l.gstOverride ?? l.product.gstRate,
                              station: "MAIN_KITCHEN",
                            };
                          }),
                        }),
                      });
                      const d = await res.json();
                      if (!res.ok) {
                        setError(d.error || "Failed to fire KOT.");
                        return;
                      }
                      playScanBeep("success");
                      const kotObj = d.order ?? d.kot;
                      showToast(`${term.kotActionLabel} ${kotObj?.kotNo || ""} sent ✓`);
                    } catch {
                      setError(`Network error sending ${term.kotActionLabel}.`);
                    } finally {
                      setFiringKot(false);
                    }
                  }}
                  title={`Send ${term.kotActionLabel} to ${term.kdsNavLabel}`}
                  className="flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-orange-300 bg-orange-50 px-2.5 py-2.5 sm:py-3 text-xs font-bold text-orange-800 hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                >
                  <ChefHat className="h-3.5 w-3.5 text-orange-600" />
                  {firingKot ? "..." : term.kotActionLabel}
                </button>
              )}
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={() => handleCheckout("CASH")}
                title="Fast Cash Short Bill (F10)"
                className="flex shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-slate-300 bg-white px-3 py-2.5 sm:py-3 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                Fast Cash [F10]
              </button>
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={() => {
                  setError(null);
                  setPaymentModalOpen(true);
                  if (paymentMode === "UPI" && totals.grandTotal > 0 && !activePaymentQr) {
                    triggerUpiQr(totals.grandTotal);
                  }
                }}
                className="min-w-[160px] flex-1 rounded-xl bg-emerald-600 px-3 py-2.5 sm:py-3 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                {submitting
                  ? "Generating..."
                  : docType === "ESTIMATE"
                  ? `Review Estimate · ${formatINR(totals.grandTotal)} [F8]`
                  : `Pay & Print Bill · ${formatINR(totals.grandTotal)} [F8]`}
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Final Bill Payment, Discount & Print Checkout Modal */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-3 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex shrink-0 items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white sm:px-5">
              <div>
                <h3 className="text-sm font-bold sm:text-base">
                  {docType === "ESTIMATE"
                    ? "Finalize Estimate / Quotation"
                    : "Complete Payment & Print Bill"}
                </h3>
                <p className="text-[11px] text-slate-300">
                  {totals.totalItems} items ·{" "}
                  {Number(totals.totalUnits.toFixed(2))} qty ·{" "}
                  {customerName.trim() || "Walk-in Customer"}
                  {customerPhone.trim() ? ` (${customerPhone.trim()})` : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                title="Close (Esc)"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {error}
                </div>
              )}

              {(paymentMode === "CREDIT" ||
                (paymentMode === "SPLIT" && splitSum < totals.grandTotal)) && (
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[10.5px] font-bold uppercase text-amber-900">
                      Customer Name
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Customer Name"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-amber-600"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[10.5px] font-bold uppercase text-amber-900">
                      Customer Mobile (Required for Credit/Due) *
                    </label>
                    <input
                      ref={modalPhoneInputRef}
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="10-digit Mobile Number"
                      className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-amber-600"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Left Column: Discount, Coupon & Summary */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Bill Discount & Summary
                  </div>

                  {(feat.enableCrmLoyalty || feat.enableTablesKot || feat.enableOnlineOrders) && (
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      {feat.enableCrmLoyalty && (
                        <div className="col-span-2 flex gap-1">
                          <input
                            value={couponCodeInput}
                            onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                            placeholder="Promo Coupon"
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold uppercase outline-none focus:border-emerald-600"
                          />
                          <button
                            type="button"
                            disabled={!couponCodeInput.trim() || validatingCoupon || cart.length === 0}
                            onClick={async () => {
                              setValidatingCoupon(true);
                              setError(null);
                              try {
                                const res = await fetch("/api/pos/crm", {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    action: "VALIDATE_COUPON",
                                    code: couponCodeInput.trim(),
                                    subtotal: totals.rawSubtotal,
                                  }),
                                });
                                const d = await res.json();
                                if (!res.ok) {
                                  setAppliedCoupon(null);
                                  setError(d.error || "Invalid coupon code.");
                                  return;
                                }
                                setAppliedCoupon({
                                  code: d.coupon.code,
                                  discountAmount: Number(d.discountAmount) || 0,
                                });
                                showToast(`Coupon ${d.coupon.code} applied (-${formatINR(d.discountAmount)})`);
                              } catch {
                                setError("Coupon validation requires internet.");
                              } finally {
                                setValidatingCoupon(false);
                              }
                            }}
                            className="shrink-0 rounded-lg bg-slate-800 px-2.5 py-1.5 text-[10.5px] font-bold text-white hover:bg-slate-900 disabled:opacity-50 cursor-pointer"
                          >
                            {appliedCoupon ? "✓" : validatingCoupon ? "..." : "Apply"}
                          </button>
                        </div>
                      )}
                      {(feat.enableTablesKot || feat.enableOnlineOrders) && (
                        <input
                          type="number"
                          min={0}
                          value={orderType === "DINE_IN" ? serviceChargeInput : packagingChargeInput}
                          onChange={(e) =>
                            orderType === "DINE_IN"
                              ? setServiceChargeInput(e.target.value)
                              : setPackagingChargeInput(e.target.value)
                          }
                          placeholder={orderType === "DINE_IN" ? "Svc Chg ₹" : "Pack ₹"}
                          className={`rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right text-[11px] font-semibold outline-none focus:border-emerald-600 ${
                            feat.enableCrmLoyalty ? "" : "col-span-3"
                          }`}
                        />
                      )}
                    </div>
                  )}

                  {/* Discount Row */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700">
                      Bill Discount [F7]
                    </span>
                    <div className="flex items-center gap-1">
                      <select
                        value={discountType}
                        onChange={(e) =>
                          setDiscountType(e.target.value as DiscountType)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold outline-none"
                      >
                        <option value="FLAT">₹ Flat</option>
                        <option value="PERCENT">% Off</option>
                      </select>
                      <input
                        ref={discountInputRef}
                        type="number"
                        min={0}
                        value={discountValue}
                        onChange={(e) => setDiscountValue(e.target.value)}
                        placeholder="0"
                        className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right text-xs font-bold tabular-nums outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  {/* Full Breakdown */}
                  <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Subtotal ({totals.totalItems} items)</span>
                      <span className="tabular-nums font-semibold">
                        {formatINR(totals.rawSubtotal)}
                      </span>
                    </div>
                    {totals.billDiscount > 0 && (
                      <div className="flex justify-between text-emerald-700">
                        <span>
                          Discount{appliedCoupon ? ` (${appliedCoupon.code})` : ""}
                        </span>
                        <span className="tabular-nums font-semibold">
                          -{formatINR(totals.billDiscount)}
                        </span>
                      </div>
                    )}
                    {totals.serviceCharge + totals.packagingCharge > 0 && (
                      <div className="flex justify-between text-slate-600">
                        <span>Service / Packaging</span>
                        <span className="tabular-nums">
                          +{formatINR(totals.serviceCharge + totals.packagingCharge)}
                        </span>
                      </div>
                    )}
                    {store.gstEnabled && (
                      <div className="flex justify-between text-slate-500">
                        <span>GST ({store.taxInclusive ? "Included" : "Added"})</span>
                        <span className="tabular-nums">
                          {formatINR(totals.taxAmount)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-extrabold text-slate-900">
                      <span>Net Payable</span>
                      <span className="tabular-nums text-emerald-700">
                        {formatINR(totals.grandTotal)}
                      </span>
                    </div>
                    {totals.mrpSavings > 0 && (
                      <div className="rounded-md bg-emerald-50 px-2 py-1 text-center text-[11px] font-bold text-emerald-800">
                        Customer Saves {formatINR(totals.mrpSavings)} on MRP!
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Payment Mode & Live QR / Tender */}
                <div className="space-y-3">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Select Payment Mode
                  </div>

                  <div className={`grid gap-1.5 ${feat.enableCreditLedger ? "grid-cols-3 min-[400px]:grid-cols-5" : "grid-cols-2 min-[360px]:grid-cols-4"}`}>
                    {(
                      [
                        { key: "CASH", label: "Cash", icon: Banknote, show: true },
                        { key: "UPI", label: "UPI QR", icon: QrCode, show: true },
                        { key: "CARD", label: "Card", icon: CreditCard, show: true },
                        { key: "SPLIT", label: "Split", icon: Split, show: true },
                        { key: "CREDIT", label: "Credit", icon: BookOpen, show: feat.enableCreditLedger },
                      ] as const
                    )
                      .filter((m) => m.show)
                      .map((m) => {
                        const Icon = m.icon;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => {
                              setPaymentMode(m.key);
                              if (m.key === "UPI") {
                                if (totals.grandTotal > 0) {
                                  triggerUpiQr(totals.grandTotal);
                                }
                              } else if (activePaymentQr) {
                                cancelActivePaymentQr();
                              }
                            }}
                            className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-[11px] font-bold transition cursor-pointer ${
                              paymentMode === m.key
                                ? m.key === "CREDIT"
                                  ? "border-amber-600 bg-amber-600 text-white shadow-xs"
                                  : "border-emerald-600 bg-emerald-600 text-white shadow-xs"
                                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {m.label}
                          </button>
                        );
                      })}
                  </div>

                  {paymentMode === "CASH" && totals.grandTotal > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-700">Cash Received:</span>
                        <input
                          type="number"
                          min={0}
                          value={cashTendered}
                          onChange={(e) => setCashTendered(e.target.value)}
                          placeholder={String(totals.grandTotal)}
                          className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-right text-sm font-extrabold tabular-nums outline-none focus:border-emerald-600"
                        />
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setCashTendered(String(totals.grandTotal))}
                          className="rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                        >
                          Exact ({formatINR(totals.grandTotal)})
                        </button>
                        {[100, 200, 500, 1000, 2000].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => setCashTendered(String(amt))}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            ₹{amt}
                          </button>
                        ))}
                      </div>
                      {cashTenderNum >= totals.grandTotal && (
                        <div className="flex items-center justify-between rounded-lg bg-emerald-100/80 px-3 py-2 font-extrabold text-emerald-900">
                          <span>Return Change</span>
                          <span className="text-sm tabular-nums">{formatINR(cashChange)}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMode === "UPI" && liveShowUpiQrOnScanner && totals.grandTotal > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs">
                      {generatingQr ? (
                        <div className="flex items-center justify-center gap-2 py-6 font-semibold text-emerald-800">
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Generating Store UPI QR &amp; pushing to app...
                        </div>
                      ) : qrError ? (
                        <div className="space-y-2">
                          <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-700 font-medium">
                            {qrError}
                          </div>
                          <button
                            type="button"
                            onClick={() => triggerUpiQr(totals.grandTotal)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Retry UPI QR
                          </button>
                        </div>
                      ) : activePaymentQr ? (
                        <div className="flex flex-col items-center gap-2.5 text-center sm:flex-row sm:items-start sm:text-left">
                          <div className="shrink-0 rounded-xl border border-slate-200 bg-white p-2 shadow-xs">
                            {activePaymentQr.qrBase64 ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={`data:image/png;base64,${activePaymentQr.qrBase64}`}
                                alt="Store UPI QR"
                                width={128}
                                height={128}
                                className="h-[128px] w-[128px] object-contain"
                              />
                            ) : activePaymentQr.upiUri ? (
                              <QrCodeImage
                                value={activePaymentQr.upiUri}
                                size={128}
                                alt="Store UPI QR"
                              />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-sm font-extrabold text-emerald-950">
                                {formatINR(activePaymentQr.amount)}
                              </span>
                              {activePaymentQr.status === "PAID" ? (
                                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  PAID ✓
                                </span>
                              ) : activePaymentQr.status === "EXPIRED" ? (
                                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  EXPIRED
                                </span>
                              ) : (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                    qrRemainingSec <= 60
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-900 text-emerald-300"
                                  }`}
                                >
                                  <Clock className="h-2.5 w-2.5" />
                                  {String(Math.floor(qrRemainingSec / 60)).padStart(2, "0")}
                                  :{String(qrRemainingSec % 60).padStart(2, "0")}
                                </span>
                              )}
                            </div>
                            <div className="break-all text-[11px] font-semibold text-slate-700">
                              UPI: {activePaymentQr.upiId}
                            </div>
                            {activePaymentQr.amount !== totals.grandTotal &&
                              activePaymentQr.status === "ACTIVE" && (
                                <div className="text-[10.5px] font-bold text-amber-700">
                                  Total changed — tap Refresh QR!
                                </div>
                              )}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {activePaymentQr.status === "ACTIVE" && (
                                <button
                                  type="button"
                                  onClick={confirmUpiQrPaid}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                                >
                                  <CheckCircle2 className="h-3 w-3" />
                                  Mark Paid
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => triggerUpiQr(totals.grandTotal)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Refresh
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-emerald-900">
                            Store UPI QR ({formatINR(totals.grandTotal)})
                          </span>
                          <button
                            type="button"
                            onClick={() => triggerUpiQr(totals.grandTotal)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            Generate QR
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMode === "UPI" && !liveShowUpiQrOnScanner && liveUpiLink && (
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                      <div className="shrink-0 rounded-lg bg-white p-1.5 border border-emerald-200">
                        <QrCodeImage value={liveUpiLink} size={96} alt="Live UPI QR" />
                      </div>
                      <div className="text-xs text-slate-700 space-y-1">
                        <div className="font-bold text-emerald-900">
                          Scan &amp; Pay via UPI
                        </div>
                        <div className="text-sm font-extrabold text-slate-900">
                          {formatINR(totals.grandTotal)}
                        </div>
                        <div className="text-[11px] text-slate-500 break-all">
                          UPI ID: {store.upiId}
                        </div>
                      </div>
                    </div>
                  )}

                  {paymentMode === "UPI" && !liveShowUpiQrOnScanner && !liveUpiLink && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                      Accept UPI payment on counter QR / phone app, then click{" "}
                      <strong>Complete &amp; Print Bill</strong>. (Configure store UPI ID in Settings to display live QR here.)
                    </div>
                  )}

                  {paymentMode === "CARD" && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                      Swipe / Tap Debit or Credit Card for{" "}
                      <strong className="text-slate-900">{formatINR(totals.grandTotal)}</strong> on your POS terminal, then click <strong>Complete &amp; Print Bill</strong>.
                    </div>
                  )}

                  {paymentMode === "SPLIT" && (
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500">Cash ₹</label>
                          <input
                            type="number"
                            placeholder="0"
                            value={splitCash}
                            onChange={(e) => setSplitCash(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500">UPI ₹</label>
                          <input
                            type="number"
                            placeholder="0"
                            value={splitUpi}
                            onChange={(e) => setSplitUpi(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[10px] font-bold text-slate-500">Card ₹</label>
                          <input
                            type="number"
                            placeholder="0"
                            value={splitCard}
                            onChange={(e) => setSplitCard(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-bold outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>
                      {balanceDuePreview > 0 && (
                        <div className="text-right text-[11px] font-bold text-rose-700 tabular-nums">
                          Remaining Balance Due (added to ledger):{" "}
                          {formatINR(balanceDuePreview)}
                        </div>
                      )}
                    </div>
                  )}

                  {paymentMode === "CREDIT" && (
                    <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-amber-900">
                          Paid Now (Partial):
                        </span>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={0}
                            max={totals.grandTotal}
                            step="0.01"
                            value={creditPaidNow}
                            onChange={(e) => setCreditPaidNow(e.target.value)}
                            placeholder="0"
                            className="w-24 rounded-lg border border-amber-300 bg-white px-2 py-1 text-right text-xs font-bold tabular-nums outline-none focus:border-amber-600"
                          />
                          <select
                            value={creditUpfrontMethod}
                            onChange={(e) =>
                              setCreditUpfrontMethod(
                                e.target.value as "CASH" | "UPI" | "CARD"
                              )
                            }
                            className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold outline-none"
                          >
                            <option value="CASH">Cash</option>
                            <option value="UPI">UPI</option>
                            <option value="CARD">Card</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCreditPaidNow("0")}
                            className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            ₹0 Full Due
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setCreditPaidNow(String(Math.round(totals.grandTotal / 2)))
                            }
                            className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                          >
                            50% Half
                          </button>
                        </div>
                        <span className="font-extrabold text-rose-700 tabular-nums">
                          Due: {formatINR(balanceDuePreview)}
                        </span>
                      </div>
                      <div className="space-y-1 border-t border-amber-200/80 pt-2">
                        <div className="text-[11px] font-bold text-amber-900">
                          Udhaar Due Date (Auto Reminder):
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          {[
                            { label: "+3d", days: 3 },
                            { label: "+7d", days: 7 },
                            { label: "+15d", days: 15 },
                            { label: "+30d", days: 30 },
                          ].map((preset) => (
                            <button
                              key={preset.days}
                              type="button"
                              onClick={() =>
                                setCreditDueDate(defaultDateOffsetIso(preset.days))
                              }
                              className="rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[10px] font-bold text-amber-900 hover:bg-amber-100 cursor-pointer"
                            >
                              {preset.label}
                            </button>
                          ))}
                          <input
                            type="date"
                            value={creditDueDate}
                            onChange={(e) => setCreditDueDate(e.target.value)}
                            className="ml-auto rounded border border-amber-300 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-800 outline-none focus:border-amber-600"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Back to Cart
              </button>
              <button
                type="button"
                disabled={cart.length === 0 || submitting}
                onClick={() => handleCheckout()}
                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                {submitting
                  ? "Generating Bill..."
                  : docType === "ESTIMATE"
                  ? `Save & Print Estimate · ${formatINR(totals.grandTotal)}`
                  : `Complete & Print Bill · ${formatINR(totals.grandTotal)} [F8]`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Add Loose / Custom Product Modal */}
      {looseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl text-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900">
                Add Loose / Custom Item to Bill
              </h3>
              <button
                type="button"
                onClick={() => setLooseModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              value={looseForm.name}
              onChange={(e) => setLooseForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Item Name (e.g. Chaval / Paneer / Stitching) *"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                step="0.05"
                value={looseForm.qty}
                onChange={(e) => setLooseForm((f) => ({ ...f, qty: e.target.value }))}
                placeholder="Qty *"
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold"
              />
              <input
                list="bb-loose-units"
                value={looseForm.unit}
                onChange={(e) => setLooseForm((f) => ({ ...f, unit: e.target.value }))}
                placeholder="Unit (kg/pcs/tin/jar)"
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              />
              <datalist id="bb-loose-units">
                {Array.from(
                  new Set([
                    ...catMeta.unitPresets,
                    ...(store.categoryFeatures?.customUnits ?? []),
                    "pcs",
                    "pack",
                    "kg",
                    "g",
                    "ltr",
                    "ml",
                    "box",
                    "tin",
                    "jar",
                  ])
                ).map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
              <input
                type="number"
                step="0.5"
                value={looseForm.rate}
                onChange={(e) => setLooseForm((f) => ({ ...f, rate: e.target.value }))}
                placeholder="Rate ₹ *"
                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-bold"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-600">GST %:</span>
              <select
                value={looseForm.gstRate}
                onChange={(e) => setLooseForm((f) => ({ ...f, gstRate: e.target.value }))}
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                const name = looseForm.name.trim();
                const qty = Math.max(0.05, Number(looseForm.qty) || 1);
                const rate = Math.max(0.5, Number(looseForm.rate) || 0);
                const gst = Number(looseForm.gstRate) || 0;
                if (!name || rate <= 0) return;
                const prod: ProductDTO = {
                  id: `voice_${Date.now()}`,
                  storeId: store.id,
                  name,
                  sku: "LOOSE",
                  barcode: "LOOSE",
                  category: "Loose / Custom",
                  brand: null,
                  size: null,
                  color: null,
                  fabric: null,
                  unit: looseForm.unit.trim() || "pcs",
                  packSize: null,
                  allowDecimalQty: true,
                  batchNo: null,
                  expiryDate: null,
                  hsnCode: catMeta.defaultHsn,
                  imageUrl: null,
                  costPrice: 0,
                  mrp: rate,
                  sellingPrice: rate,
                  gstRate: gst,
                  stockQty: 9999,
                  lowStockAt: 0,
                  isActive: true,
                };
                setCart((prev) => [
                  ...prev,
                  { product: prod, qty, discountPct: 0, gstOverride: gst },
                ]);
                setLooseModalOpen(false);
                setLooseForm({ name: "", qty: "1", unit: "kg", rate: "", gstRate: "5" });
              }}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer"
            >
              Add to Current Bill
            </button>
          </div>
        </div>
      )}

      {/* Desktop Keyboard Shortcuts Strip */}
      {showShortcutsBar && (
        <div className="no-print hidden h-7 shrink-0 items-center justify-between border-t border-slate-800 bg-slate-900 px-3 text-[10.5px] text-slate-300 lg:flex">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 font-bold text-emerald-400">
              <Keyboard className="h-3.5 w-3.5" />
              Shortcuts:
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F2
              </kbd>{" "}
              Search/Scan
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F3
              </kbd>{" "}
              Customer
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F4
              </kbd>{" "}
              Hold/Resume
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F6
              </kbd>{" "}
              Camera
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F7
              </kbd>{" "}
              Discount
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F8
              </kbd>{" "}
              Generate Bill
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F9
              </kbd>{" "}
              Pay Mode
            </span>
            <span>
              <kbd className="rounded bg-slate-800 px-1 py-0.5 font-mono text-white">
                F10
              </kbd>{" "}
              Fast Cash
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcutsBar(false)}
            className="text-slate-400 hover:text-white cursor-pointer"
          >
            Hide [F1]
          </button>
        </div>
      )}

      {/* Mobile Camera Scanner Modal */}
      <MobileScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeLookup}
        continuousDefault={isGrocery}
        lastScanStatus={lastScanStatus}
      />

      {/* Quick-Add Newly Scanned Product Modal */}
      {quickAddDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-emerald-400" />
                <div>
                  <h3 className="text-sm font-bold">
                    New Scanned Product — Quick Add &amp; Bill
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Barcode: {quickAddDraft.barcode} ·{" "}
                    {quickAddDraft.source === "OPENFOODFACTS"
                      ? "Auto-fetched from OpenFoodFacts API"
                      : quickAddDraft.source === "OPENBEAUTYFACTS"
                      ? "Auto-fetched from OpenBeautyFacts API"
                      : quickAddDraft.source === "MASTER"
                      ? "Auto-filled from Master Catalog"
                      : "Enter details once to save & bill"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuickAddDraft(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQuickAdd} className="space-y-3 p-5 text-xs">
              {quickAddError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-700">
                  {quickAddError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1 block font-semibold text-slate-700">
                    Product Name *
                  </label>
                  <input
                    required
                    autoFocus
                    value={quickAddDraft.name}
                    onChange={(e) =>
                      setQuickAddDraft((d) =>
                        d ? { ...d, name: e.target.value } : d
                      )
                    }
                    placeholder="Enter product name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Brand
                  </label>
                  <input
                    value={quickAddDraft.brand}
                    onChange={(e) =>
                      setQuickAddDraft((d) =>
                        d ? { ...d, brand: e.target.value } : d
                      )
                    }
                    placeholder="Brand name"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Pack Size / Variant
                  </label>
                  <input
                    value={quickAddDraft.packSize}
                    onChange={(e) =>
                      setQuickAddDraft((d) =>
                        d ? { ...d, packSize: e.target.value } : d
                      )
                    }
                    placeholder="Size / Pack"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Selling Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0.5}
                    step="0.01"
                    value={quickAddDraft.sellingPrice}
                    onChange={(e) =>
                      setQuickAddDraft((d) =>
                        d ? { ...d, sellingPrice: e.target.value } : d
                      )
                    }
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    MRP (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={quickAddDraft.mrp}
                    onChange={(e) =>
                      setQuickAddDraft((d) =>
                        d ? { ...d, mrp: e.target.value } : d
                      )
                    }
                    placeholder="0.00"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-emerald-600"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Category
                  </label>
                  <select
                    value={quickAddDraft.category}
                    onChange={(e) =>
                      setQuickAddDraft((d) =>
                        d ? { ...d, category: e.target.value } : d
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none"
                  >
                    {catMeta.productCategories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    GST % / Opening Stock
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={quickAddDraft.gstRate}
                      onChange={(e) =>
                        setQuickAddDraft((d) =>
                          d ? { ...d, gstRate: e.target.value } : d
                        )
                      }
                      className="w-1/2 rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm outline-none"
                    >
                      <option value="0">0%</option>
                      <option value="5">5%</option>
                      <option value="12">12%</option>
                      <option value="18">18%</option>
                      <option value="28">28%</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={quickAddDraft.stockQty}
                      onChange={(e) =>
                        setQuickAddDraft((d) =>
                          d ? { ...d, stockQty: e.target.value } : d
                        )
                      }
                      className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-sm outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setQuickAddDraft(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingQuickAdd}
                  className="rounded-xl bg-emerald-600 px-5 py-2 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                >
                  {savingQuickAdd ? "Saving..." : "Save & Add to Bill"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Weight / Rupees / Custom Rate Modal (e.g. ₹20 Sugar -> exact grams deducted) */}
      {weightEditor && (() => {
        const p = weightEditor.product;
        const unitLower = p.unit.trim().toLowerCase();
        const isKgOrLtr = unitLower === "kg" || unitLower === "ltr";
        const rateNum = Math.max(0.01, Number(weightEditor.rate) || p.sellingPrice || 1);
        const rupeesNum = Math.max(0, Number(weightEditor.rupees) || 0);
        const gramsNum = Math.max(0, Number(weightEditor.grams) || 0);
        const directQtyNum = Math.max(0, Number(weightEditor.qty) || 0);

        const computedQty =
          weightEditor.mode === "RUPEES"
            ? Number((rupeesNum / rateNum).toFixed(3))
            : weightEditor.mode === "GRAMS"
            ? Number((isKgOrLtr ? gramsNum / 1000 : gramsNum).toFixed(3))
            : Number(directQtyNum.toFixed(3));

        const computedUnitPrice =
          weightEditor.mode === "RUPEES" && computedQty > 0
            ? Number((rupeesNum / computedQty).toFixed(2))
            : rateNum;
        const linePreviewTotal =
          weightEditor.mode === "RUPEES"
            ? rupeesNum
            : Number((computedQty * rateNum).toFixed(2));
        const gramsEq = isKgOrLtr ? Math.round(computedQty * 1000) : computedQty;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    {p.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Available: <strong>{p.stockQty} {p.unit}</strong> · Std Rate: {formatINR(p.sellingPrice)}/{p.unit}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setWeightEditor(null)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
                {(
                  [
                    { id: "RUPEES", label: "By ₹ Amount" },
                    { id: "GRAMS", label: isKgOrLtr ? "By Grams / ml" : "By Units" },
                    { id: "QTY", label: `By ${p.unit} & Price` },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      setWeightEditor((w) => (w ? { ...w, mode: m.id } : w))
                    }
                    className={`rounded-lg py-1.5 transition cursor-pointer ${
                      weightEditor.mode === m.id
                        ? "bg-emerald-600 text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {weightEditor.mode === "RUPEES" && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Customer wants for how much Rupees (₹)?
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="1"
                    autoFocus
                    value={weightEditor.rupees}
                    onChange={(e) =>
                      setWeightEditor((w) =>
                        w ? { ...w, rupees: e.target.value } : w
                      )
                    }
                    className="w-full rounded-xl border border-emerald-400 bg-emerald-50/40 px-3 py-2 text-lg font-extrabold text-slate-900 outline-none focus:border-emerald-600"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {[10, 20, 30, 50, 100, 200, 500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          setWeightEditor((w) =>
                            w ? { ...w, rupees: String(amt) } : w
                          )
                        }
                        className={`rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                          Number(weightEditor.rupees) === amt
                            ? "border-emerald-600 bg-emerald-600 text-white"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50"
                        }`}
                      >
                        ₹{amt}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {weightEditor.mode === "GRAMS" && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Enter Exact {unitLower === "ltr" ? "Millilitres (ml)" : "Grams (g)"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    step="10"
                    autoFocus
                    value={weightEditor.grams}
                    onChange={(e) =>
                      setWeightEditor((w) =>
                        w ? { ...w, grams: e.target.value } : w
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-lg font-extrabold text-slate-900 outline-none focus:border-emerald-600"
                  />
                  {isKgOrLtr && (
                    <div className="flex flex-wrap gap-1.5">
                      {[50, 100, 250, 500, 750, 1000, 2000].map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() =>
                            setWeightEditor((w) =>
                              w ? { ...w, grams: String(g) } : w
                            )
                          }
                          className={`rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            Number(weightEditor.grams) === g
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-emerald-50"
                          }`}
                        >
                          {g >= 1000 ? `${g / 1000}${p.unit}` : `${g}${unitLower === "ltr" ? "ml" : "g"}`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {weightEditor.mode === "QTY" && (
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-slate-700">
                    Quantity ({p.unit})
                  </label>
                  <input
                    type="number"
                    min={0.001}
                    step="0.05"
                    autoFocus
                    value={weightEditor.qty}
                    onChange={(e) =>
                      setWeightEditor((w) =>
                        w ? { ...w, qty: e.target.value } : w
                      )
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base font-bold text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>
              )}

              {/* Manual Price Override */}
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  Selling Rate Override (₹ per {p.unit})
                </label>
                <input
                  type="number"
                  min={0.5}
                  step="0.5"
                  value={weightEditor.rate}
                  onChange={(e) =>
                    setWeightEditor((w) =>
                      w ? { ...w, rate: e.target.value } : w
                    )
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-emerald-600"
                />
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-emerald-800">Stock Deducted:</span>
                  <strong className="text-emerald-950">
                    {computedQty} {p.unit}
                    {isKgOrLtr ? ` (${gramsEq}${unitLower === "ltr" ? "ml" : "g"})` : ""}
                  </strong>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="font-bold text-emerald-900">Bill Amount:</span>
                  <strong className="font-black text-emerald-700">
                    {formatINR(linePreviewTotal)}
                  </strong>
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setWeightEditor(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={computedQty <= 0}
                  onClick={() => {
                    if (computedQty <= 0) return;
                    const ok = addToCart(
                      p,
                      computedQty,
                      computedUnitPrice,
                      Boolean(weightEditor.isUpdate)
                    );
                    if (ok) setWeightEditor(null);
                  }}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  {weightEditor.isUpdate ? "Update Bill Item" : "Add to Bill"}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Invoice Receipt Modal */}
      <InvoiceReceiptModal
        invoice={createdInvoice}
        store={store}
        autoPrint={autoPrintInvoice}
        onAutoPrintComplete={() => setAutoPrintInvoice(false)}
        onClose={() => {
          setCreatedInvoice(null);
          setAutoPrintInvoice(false);
        }}
      />

      {/* USB / PeriPeri Thermal Printer Auto-Connect Setup */}
      <UsbPrinterSetupModal
        open={usbModalOpen}
        store={store}
        onClose={() => setUsbModalOpen(false)}
        onConnected={(label) => {
          setUsbPrinterReady(true);
          showToast(`Thermal Printer ready: ${label} (Auto-Print ON ✓)`);
        }}
      />

      {/* Return & Exchange Modal (with Barcode & Receipt QR Scan) */}
      <ReturnExchangeModal
        open={returnModalOpen}
        store={store}
        allProducts={displayedProducts}
        onCompleted={(_ret, updatedProducts) => {
          if (updatedProducts.length > 0) {
            const map = new Map(updatedProducts.map((p) => [p.id, p]));
            setProducts((prev) => prev.map((p) => map.get(p.id) ?? p));
          }
          showToast(
            `${_ret.type === "EXCHANGE" ? "Exchange" : "Return"} #${_ret.returnNo} saved ✓`
          );
        }}
        onClose={() => setReturnModalOpen(false)}
      />
    </div>
  );
}
