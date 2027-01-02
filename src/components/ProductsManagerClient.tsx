"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Boxes,
  Camera,
  CopyPlus,
  Download,
  Edit3,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  Package,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import type {
  BusinessCategoryDTO,
  ProductDTO,
  StockMovementDTO,
  StoreDTO,
} from "@/types/pos";
import {
  isWeightUnit,
  normalizeCustomCategories,
  normalizeCustomUnits,
  resolveStoreCategoryMeta,
} from "@/lib/categories";
import {
  HSN_GST_DIRECTORY,
  lookupGstFromHsn,
  type ProductGstType,
} from "@/lib/hsn-gst";
import { formatDateTime, formatINR, generateBarcodeValue } from "@/lib/format";
import { downloadStockCsv } from "@/lib/stock-export";
import { playScanBeep } from "@/lib/sound";
import { BarcodeCanvas } from "@/components/BarcodeCanvas";
import { BarcodeTagModal } from "@/components/BarcodeTagModal";
import { MobileScannerModal } from "@/components/MobileScannerModal";
import { ProductThumb } from "@/components/ProductThumb";
import { ConfirmModal } from "@/components/ConfirmModal";
import { useOfflineSync } from "@/components/OfflineSyncProvider";
import { generateClientOpId } from "@/lib/offline-store";
import {
  useScannerScreen,
  useScannerSync,
} from "@/components/ScannerSyncProvider";

interface CategoryCount {
  category: string;
  count: number;
  units: number;
}

interface StockSummary {
  totalSkus: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  stockValue: number;
  expiredCount?: number;
  exp7Count?: number;
  exp15Count?: number;
  exp30Count?: number;
}

type ExpiryFilterType = "ALL" | "EXPIRED" | "7D" | "15D" | "30D";
type ProductSortType =
  | "CATEGORY_ASC"
  | "NAME_ASC"
  | "NAME_DESC"
  | "STOCK_ASC"
  | "STOCK_DESC"
  | "PRICE_ASC"
  | "PRICE_DESC"
  | "NEWEST";

function getExpiryBadge(expiryDate?: string | null): {
  label: string;
  tone: "expired" | "urgent" | "warn" | "normal";
} | null {
  if (!expiryDate) return null;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(parsed);
  exp.setHours(23, 59, 59, 999);
  const daysLeft = Math.ceil((exp.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
  if (daysLeft < 0) return { label: `EXPIRED (${expiryDate.slice(0, 10)})`, tone: "expired" };
  if (daysLeft <= 7) return { label: `Exp in ${daysLeft}d`, tone: "urgent" };
  if (daysLeft <= 15) return { label: `Exp in ${daysLeft}d`, tone: "warn" };
  if (daysLeft <= 30) return { label: `Exp in ${daysLeft}d`, tone: "warn" };
  return { label: `Exp: ${expiryDate.slice(0, 7)}`, tone: "normal" };
}

interface ProductsManagerClientProps {
  store: StoreDTO;
  businessCategories?: BusinessCategoryDTO[];
  initialProducts: ProductDTO[];
  initialTotalCount: number;
  initialHasMore: boolean;
  initialCategoryCounts: CategoryCount[];
  initialStockSummary: StockSummary;
}

const PAGE_SIZE = 25;

export function ProductsManagerClient({
  store,
  businessCategories,
  initialProducts,
  initialTotalCount,
  initialHasMore,
  initialCategoryCounts,
  initialStockSummary,
}: ProductsManagerClientProps) {
  const catMeta = resolveStoreCategoryMeta(store, businessCategories);
  const feat = catMeta.features;
  const isGrocery = store.category === "GROCERY" || feat.hasLooseWeight;
  const isStationery = catMeta.code === "STATIONERY";
  const isHospitality =
    catMeta.code === "RESTAURANT_CAFE" ||
    catMeta.code === "HOTEL_RESORT" ||
    (feat.enableTablesKot && !feat.hasLooseWeight && catMeta.code !== "GENERAL");
  const isCloth = feat.hasSizeColor && !isHospitality;

  const [products, setProducts] = useState<ProductDTO[]>(initialProducts);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [categoryCounts, setCategoryCounts] = useState<CategoryCount[]>(
    initialCategoryCounts
  );
  const [stockSummary, setStockSummary] =
    useState<StockSummary>(initialStockSummary);

  useEffect(() => {
    setProducts(initialProducts);
    setTotalCount(initialTotalCount);
    setHasMore(initialHasMore);
    setCategoryCounts(initialCategoryCounts);
    setStockSummary(initialStockSummary);
  }, [
    initialProducts,
    initialTotalCount,
    initialHasMore,
    initialCategoryCounts,
    initialStockSummary,
  ]);
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(false);
  const [customUnits, setCustomUnits] = useState<string[]>(() => {
    const fromStore = normalizeCustomUnits(store.categoryFeatures?.customUnits);
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(`bb_custom_units_${store.id}`);
        if (raw) {
          return Array.from(
            new Set([...fromStore, ...normalizeCustomUnits(JSON.parse(raw))])
          );
        }
      } catch {
        // ignore storage errors
      }
    }
    return fromStore;
  });
  const [addUnitOpen, setAddUnitOpen] = useState(false);
  const [newUnitDraft, setNewUnitDraft] = useState("");
  const [savingUnit, setSavingUnit] = useState(false);

  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    const fromStore = normalizeCustomCategories(
      store.categoryFeatures?.customCategories
    );
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(`bb_custom_categories_${store.id}`);
        if (raw) {
          return Array.from(
            new Set([...fromStore, ...normalizeCustomCategories(JSON.parse(raw))])
          );
        }
      } catch {
        // ignore storage errors
      }
    }
    return fromStore;
  });
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [newCatDraft, setNewCatDraft] = useState("");
  const [savingCat, setSavingCat] = useState(false);

  async function handleAddCustomCategory() {
    const clean = newCatDraft.trim().slice(0, 40);
    if (!clean) return;
    setSavingCat(true);
    try {
      const nextLocal = Array.from(new Set([...customCategories, clean]));
      setCustomCategories(nextLocal);
      try {
        window.localStorage.setItem(
          `bb_custom_categories_${store.id}`,
          JSON.stringify(nextLocal)
        );
      } catch {
        // ignore storage errors
      }
      setForm((f) => ({ ...f, category: clean }));
      setNewCatDraft("");
      setAddCatOpen(false);

      if (typeof navigator === "undefined" || navigator.onLine) {
        const res = await fetch("/api/pos/categories", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ category: clean }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.customCategories)) {
            setCustomCategories(data.customCategories);
            try {
              window.localStorage.setItem(
                `bb_custom_categories_${store.id}`,
                JSON.stringify(data.customCategories)
              );
            } catch {
              // ignore storage errors
            }
          }
        }
      }
    } finally {
      setSavingCat(false);
    }
  }

  async function handleRemoveCustomCategory(catToRemove: string) {
    const nextLocal = customCategories.filter((c) => c !== catToRemove);
    setCustomCategories(nextLocal);
    try {
      window.localStorage.setItem(
        `bb_custom_categories_${store.id}`,
        JSON.stringify(nextLocal)
      );
    } catch {
      // ignore storage errors
    }
    if (form.category === catToRemove) {
      setForm((f) => ({
        ...f,
        category: catMeta.productCategories[0] || "General",
      }));
    }
    if (categoryFilter === catToRemove) {
      setCategoryFilter("ALL");
    }
    if (typeof navigator === "undefined" || navigator.onLine) {
      const res = await fetch(
        `/api/pos/categories?category=${encodeURIComponent(catToRemove)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.customCategories)) {
          setCustomCategories(data.customCategories);
        }
      }
    }
  }

  async function handleAddCustomUnit() {
    const clean = newUnitDraft
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\-_./ ]/g, "")
      .slice(0, 20);
    if (!clean) return;
    setSavingUnit(true);
    try {
      const nextLocal = customUnits.includes(clean)
        ? customUnits
        : [...customUnits, clean];
      setCustomUnits(nextLocal);
      try {
        window.localStorage.setItem(
          `bb_custom_units_${store.id}`,
          JSON.stringify(nextLocal)
        );
      } catch {
        // ignore storage errors
      }
      setForm((f) => ({
        ...f,
        unit: clean,
        allowDecimalQty: isWeightUnit(clean),
      }));
      setNewUnitDraft("");
      setAddUnitOpen(false);

      if (typeof navigator === "undefined" || navigator.onLine) {
        const res = await fetch("/api/pos/units", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ unit: clean }),
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.customUnits)) {
            setCustomUnits(data.customUnits);
            try {
              window.localStorage.setItem(
                `bb_custom_units_${store.id}`,
                JSON.stringify(data.customUnits)
              );
            } catch {
              // ignore storage errors
            }
          }
        }
      }
    } finally {
      setSavingUnit(false);
    }
  }

  async function handleRemoveCustomUnit(unitToRemove: string) {
    const nextLocal = customUnits.filter((u) => u !== unitToRemove);
    setCustomUnits(nextLocal);
    try {
      window.localStorage.setItem(
        `bb_custom_units_${store.id}`,
        JSON.stringify(nextLocal)
      );
    } catch {
      // ignore storage errors
    }
    if (form.unit === unitToRemove) {
      setForm((f) => ({ ...f, unit: "pcs", allowDecimalQty: false }));
    }
    if (typeof navigator === "undefined" || navigator.onLine) {
      const res = await fetch(
        `/api/pos/units?unit=${encodeURIComponent(unitToRemove)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.customUnits)) {
          setCustomUnits(data.customUnits);
        }
      }
    }
  }

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [stockStatus, setStockStatus] = useState<
    "ALL" | "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK"
  >("ALL");
  const [expiryFilter, setExpiryFilter] = useState<ExpiryFilterType>("ALL");
  const [sortBy, setSortBy] = useState<ProductSortType>("CATEGORY_ASC");

  const [modalOpen, setModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [lookupBanner, setLookupBanner] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductDTO | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProductDTO | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [tagProduct, setTagProduct] = useState<ProductDTO | null>(null);
  const [bulkTagProducts, setBulkTagProducts] = useState<ProductDTO[] | null>(
    null
  );
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [serverDuplicateMatches, setServerDuplicateMatches] = useState<ProductDTO[]>([]);
  const [duplicateNameCanOverride, setDuplicateNameCanOverride] = useState(false);
  const [hsnAutoHint, setHsnAutoHint] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageNote, setImageNote] = useState<string | null>(null);
  const [manualUrlDraft, setManualUrlDraft] = useState("");
  const [imageCandidates, setImageCandidates] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Stock Movement / Inward-Adjustment Modal
  const [stockProduct, setStockProduct] = useState<ProductDTO | null>(null);
  const [movements, setMovements] = useState<StockMovementDTO[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [stockAction, setStockAction] = useState<"INWARD" | "REDUCE">("INWARD");
  const [stockDeltaQty, setStockDeltaQty] = useState("10");
  const [stockReason, setStockReason] = useState("New supplier stock");
  const [savingStock, setSavingStock] = useState(false);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const [highlightedProductId, setHighlightedProductId] = useState<string | null>(
    null
  );
  const barcodeInputRef = useRef<HTMLInputElement | null>(null);
  const hidBufferRef = useRef<{ code: string; lastTs: number }>({
    code: "",
    lastTs: 0,
  });
  const lastLookedUpBarcodeRef = useRef<string>("");
  const hidHandlerRef = useRef<(code: string) => void>(() => {});

  const scannerSync = useScannerSync();
  const offlineSync = useOfflineSync();
  const isInitialMountRef = useRef(true);

  const displayedProducts = useMemo(() => {
    const snapProds = offlineSync?.snapshot?.products;
    let base = products;
    if (snapProds && snapProds.length > 0) {
      const snapMap = new Map(snapProds.map((p) => [p.id, p]));
      const updated = products.map((p) => snapMap.get(p.id) ?? p);
      if (
        !search.trim() &&
        categoryFilter === "ALL" &&
        stockStatus === "ALL" &&
        expiryFilter === "ALL" &&
        page === 1
      ) {
        const existingIds = new Set(updated.map((p) => p.id));
        const offlineExtras = snapProds.filter(
          (p) => !existingIds.has(p.id) && p.id.startsWith("offline_prod_")
        );
        base = offlineExtras.length > 0 ? [...offlineExtras, ...updated] : updated;
      } else {
        base = updated;
      }
    }
    return base;
  }, [offlineSync, products, search, categoryFilter, stockStatus, expiryFilter, page]);

  const allCategoryOptions = useMemo(
    () =>
      Array.from(
        new Set([...catMeta.productCategories, ...customCategories])
      ),
    [catMeta.productCategories, customCategories]
  );

  const mergedCategoryTabs = useMemo(() => {
    const existing = new Set(categoryCounts.map((c) => c.category));
    const extras: CategoryCount[] = customCategories
      .filter((c) => !existing.has(c))
      .map((category) => ({ category, count: 0, units: 0 }));
    return [...categoryCounts, ...extras];
  }, [categoryCounts, customCategories]);

  const [form, setForm] = useState({
    name: "",
    category: catMeta.productCategories[0] || "General",
    brand: feat.hasSizeColor && !feat.enableTablesKot ? store.name : "",
    size: feat.hasSizeColor ? catMeta.sizePresets[0] || "" : "",
    color: "",
    fabric: "",
    packSize: feat.hasLooseWeight ? catMeta.sizePresets[0] || "" : "",
    unit: catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs"),
    allowDecimalQty: isWeightUnit(
      catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs")
    ),
    batchNo: "",
    expiryDate: "",
    hsnCode: catMeta.defaultHsn,
    imageUrl: "",
    barcode: "",
    sku: "",
    shortcode: "",
    isRawMaterial: false,
    costPrice: "",
    mrp: "",
    sellingPrice: "",
    gstRate: store.gstEnabled ? String(catMeta.defaultGstRate) : "0",
    gstType: (store.gstEnabled ? "INCLUSIVE" : "EXEMPT") as ProductGstType,
    wholesalePrice: "",
    minSellingPrice: "",
    piecesPerPack: "",
    looseUnit: "pcs",
    loosePrice: "",
    looseBarcode: "",
    stockQty: feat.isServiceIndustry ? "999" : "20",
    lowStockAt: feat.isServiceIndustry ? "0" : "5",
  });

  const liveDuplicateMatches = useMemo(() => {
    if (!modalOpen || editingProduct) return serverDuplicateMatches;
    const nq = form.name.trim().toLowerCase();
    const bq = form.barcode.trim().toLowerCase();
    const pool = [...displayedProducts];
    const seenIds = new Set(pool.map((p) => p.id));
    for (const sp of offlineSync?.snapshot?.products ?? []) {
      if (!seenIds.has(sp.id)) {
        seenIds.add(sp.id);
        pool.push(sp);
      }
    }
    const localHits = pool.filter((p) => {
      if (bq && bq.length >= 3) {
        if (
          p.barcode.toLowerCase() === bq ||
          (p.looseBarcode && p.looseBarcode.toLowerCase() === bq)
        ) {
          return true;
        }
      }
      if (nq && nq.length >= 3) {
        return p.name.toLowerCase().includes(nq) || nq.includes(p.name.toLowerCase());
      }
      return false;
    });
    const combined = [...serverDuplicateMatches];
    const seenOut = new Set(combined.map((p) => p.id));
    for (const h of localHits) {
      if (!seenOut.has(h.id)) {
        seenOut.add(h.id);
        combined.push(h);
      }
    }
    return combined.slice(0, 6);
  }, [modalOpen, editingProduct, form.name, form.barcode, displayedProducts, offlineSync?.snapshot?.products, serverDuplicateMatches]);

  function applyHsnAutoGst(rawHsn: string) {
    const hit = lookupGstFromHsn(rawHsn);
    if (hit) {
      setForm((f) => ({
        ...f,
        hsnCode: rawHsn,
        gstRate: String(hit.gstRate),
        gstType: hit.gstRate === 0 ? "EXEMPT" : f.gstType === "EXEMPT" ? "INCLUSIVE" : f.gstType,
      }));
      setHsnAutoHint(`Auto-set ${hit.gstRate}% GST (${hit.description})`);
    } else {
      setForm((f) => ({ ...f, hsnCode: rawHsn }));
      setHsnAutoHint(null);
    }
  }

  const fetchProductsPage = useCallback(
    async (opts: {
      q: string;
      category: string;
      status: string;
      expiry: ExpiryFilterType;
      sort: ProductSortType;
      pageNum: number;
      append: boolean;
    }) => {
      const filterOffline = () => {
        const pool = offlineSync?.snapshot?.products ?? [];
        if (pool.length === 0) return;
        const ql = opts.q.trim().toLowerCase();
        const nowStart = new Date();
        nowStart.setHours(0, 0, 0, 0);
        const dayMs = 24 * 60 * 60 * 1000;
        const filtered = pool.filter((p) => {
          if (opts.category !== "ALL" && p.category !== opts.category) return false;
          if (opts.status === "OUT_OF_STOCK" && p.stockQty > 0) return false;
          if (opts.status === "LOW_STOCK" && (p.stockQty <= 0 || p.stockQty > p.lowStockAt)) return false;
          if (opts.status === "IN_STOCK" && p.stockQty <= 0) return false;
          if (opts.expiry !== "ALL") {
            if (!p.expiryDate) return false;
            const exp = new Date(p.expiryDate);
            if (Number.isNaN(exp.getTime())) return false;
            if (opts.expiry === "EXPIRED" && exp.getTime() >= nowStart.getTime()) return false;
            if (opts.expiry === "7D") {
              const lim = new Date(nowStart.getTime() + 7 * dayMs);
              lim.setHours(23, 59, 59, 999);
              if (exp.getTime() < nowStart.getTime() || exp.getTime() > lim.getTime()) return false;
            }
            if (opts.expiry === "15D") {
              const lim = new Date(nowStart.getTime() + 15 * dayMs);
              lim.setHours(23, 59, 59, 999);
              if (exp.getTime() < nowStart.getTime() || exp.getTime() > lim.getTime()) return false;
            }
            if (opts.expiry === "30D") {
              const lim = new Date(nowStart.getTime() + 30 * dayMs);
              lim.setHours(23, 59, 59, 999);
              if (exp.getTime() < nowStart.getTime() || exp.getTime() > lim.getTime()) return false;
            }
          }
          if (!ql) return true;
          return (
            p.name.toLowerCase().includes(ql) ||
            (p.brand ?? "").toLowerCase().includes(ql) ||
            p.barcode.toLowerCase().includes(ql) ||
            p.sku.toLowerCase().includes(ql)
          );
        });
        filtered.sort((a, b) => {
          switch (opts.sort) {
            case "NAME_ASC":
              return a.name.localeCompare(b.name);
            case "NAME_DESC":
              return b.name.localeCompare(a.name);
            case "STOCK_ASC":
              return a.stockQty - b.stockQty;
            case "STOCK_DESC":
              return b.stockQty - a.stockQty;
            case "PRICE_ASC":
              return a.sellingPrice - b.sellingPrice;
            case "PRICE_DESC":
              return b.sellingPrice - a.sellingPrice;
            case "NEWEST":
              return 0;
            default:
              return (
                a.category.localeCompare(b.category) ||
                a.name.localeCompare(b.name)
              );
          }
        });
        setProducts(filtered.slice(0, opts.pageNum * PAGE_SIZE));
        setTotalCount(filtered.length);
        setHasMore(filtered.length > opts.pageNum * PAGE_SIZE);
        setPage(opts.pageNum);
      };

      setLoadingList(true);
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
        if (opts.status !== "ALL") params.set("stockStatus", opts.status);
        if (opts.expiry !== "ALL") params.set("expiryFilter", opts.expiry);
        if (opts.sort !== "CATEGORY_ASC") params.set("sort", opts.sort);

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
        if (data.stockSummary) {
          setStockSummary(data.stockSummary);
        }
      } catch {
        filterOffline();
      } finally {
        setLoadingList(false);
      }
    },
    [offlineSync?.snapshot?.products]
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const st = sp.get("stockStatus");
    const ex = sp.get("expiryFilter");
    if (
      st === "LOW_STOCK" ||
      st === "OUT_OF_STOCK" ||
      st === "IN_STOCK"
    ) {
      setStockStatus(st);
    }
    if (
      ex === "EXPIRED" ||
      ex === "7D" ||
      ex === "15D" ||
      ex === "30D"
    ) {
      setExpiryFilter(ex);
    }
  }, []);

  useEffect(() => {
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchProductsPage({
        q: search,
        category: categoryFilter,
        status: stockStatus,
        expiry: expiryFilter,
        sort: sortBy,
        pageNum: 1,
        append: false,
      });
    }, 180);
    return () => clearTimeout(timer);
  }, [search, categoryFilter, stockStatus, expiryFilter, sortBy, fetchProductsPage]);

  async function refreshCurrentView() {
    await fetchProductsPage({
      q: search,
      category: categoryFilter,
      status: stockStatus,
      expiry: expiryFilter,
      sort: sortBy,
      pageNum: 1,
      append: false,
    });
  }

  // Live Flutter Mobile Scanner events for Stock Management & New Items (zero page reload)
  useScannerScreen("STOCK", (ev) => {
    if (
      (ev.action === "STOCK_ADDED" || ev.action === "STOCK_REDUCED") &&
      ev.payload.product
    ) {
      const updated = ev.payload.product;
      playScanBeep("success");
      setProducts((prev) => {
        const exists = prev.some((p) => p.id === updated.id);
        return exists
          ? prev.map((p) => (p.id === updated.id ? updated : p))
          : [updated, ...prev];
      });
      if (stockProduct && stockProduct.id === updated.id) {
        setStockProduct(updated);
        if (ev.payload.movement) {
          setMovements((prev) => [ev.payload.movement!, ...prev]);
        }
      }
      setHighlightedProductId(updated.id);
      setTimeout(() => {
        setHighlightedProductId((cur) => (cur === updated.id ? null : cur));
      }, 2600);
      setScanToast(
        ev.payload.message ||
          `${updated.name} stock updated → ${updated.stockQty} ${updated.unit}`
      );
      setTimeout(() => setScanToast(null), 4000);
      refreshCurrentView();
      return;
    }

    if (ev.action === "STOCK_FOUND" && ev.payload.product) {
      const found = ev.payload.product;
      playScanBeep("success");
      setProducts((prev) =>
        prev.some((p) => p.id === found.id) ? prev : [found, ...prev]
      );
      setHighlightedProductId(found.id);
      setTimeout(() => {
        setHighlightedProductId((cur) => (cur === found.id ? null : cur));
      }, 2600);
      openStockModal(found);
      return;
    }

    if (ev.action === "STOCK_NEW_ITEM") {
      playScanBeep("warn");
      const sug = ev.payload.suggestion;
      const newBarcode = ev.barcode;
      setEditingProduct(null);
      setFormError(null);
      setImageNote(null);
      setManualUrlDraft(sug?.imageUrl || "");
      setForm({
        name: sug?.name || "",
        category:
          sug?.category ||
          (categoryFilter !== "ALL"
            ? categoryFilter
            : catMeta.productCategories[0] || "General"),
        brand: sug?.brand || (isCloth ? store.name : ""),
        size: isCloth ? catMeta.sizePresets[0] || "M" : "",
        color: "",
        fabric: "",
        packSize: sug?.packSize || (isGrocery ? "100g" : isHospitality ? "Full Plate" : ""),
        unit: sug?.unit || catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs"),
        allowDecimalQty: false,
        batchNo: "",
        expiryDate: "",
        hsnCode: sug?.hsnCode || catMeta.defaultHsn,
        imageUrl: sug?.imageUrl || "",
        barcode: newBarcode,
        sku: `SKU-${newBarcode.slice(-6)}`,
        shortcode: "",
        isRawMaterial: false,
        costPrice: "",
        mrp: sug?.mrp ? String(sug.mrp) : "",
        sellingPrice: sug?.mrp ? String(sug.mrp) : "",
        gstRate: String(sug?.gstRate ?? catMeta.defaultGstRate),
        gstType: ((sug?.gstRate ?? catMeta.defaultGstRate) === 0 ? "EXEMPT" : "INCLUSIVE") as ProductGstType,
        wholesalePrice: "",
        minSellingPrice: "",
        piecesPerPack: "",
        looseUnit: "pcs",
        loosePrice: "",
        looseBarcode: "",
        stockQty: String(ev.payload.initialStockQty || 20),
        lowStockAt: "5",
      });
      setLookupBanner(
        sug?.name
          ? `Phone scanned "${newBarcode}" — auto-filled "${sug.name}". Confirm price & Save!`
          : `Phone scanned new barcode "${newBarcode}". Enter name & price to add to stock.`
      );
      setModalOpen(true);
    }
  });

  function openCreateModal() {
    const newBarcode = generateBarcodeValue(feat.barcodePrefix || "890");
    setEditingProduct(null);
    setFormError(null);
    setServerDuplicateMatches([]);
    setDuplicateNameCanOverride(false);
    setHsnAutoHint(null);
    setLookupBanner(null);
    setImageNote(null);
    setManualUrlDraft("");
    setForm({
      name: "",
      category:
        categoryFilter !== "ALL"
          ? categoryFilter
          : catMeta.productCategories[0] || "General",
      brand: isCloth ? store.name : "",
      size: isCloth ? catMeta.sizePresets[0] || "" : "",
      color: "",
      fabric: "",
      packSize: feat.hasLooseWeight || isHospitality ? catMeta.sizePresets[0] || "" : "",
      unit: catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs"),
      allowDecimalQty: isWeightUnit(
        catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs")
      ),
      batchNo: "",
      expiryDate: "",
      hsnCode: catMeta.defaultHsn,
      imageUrl: "",
      barcode: isGrocery ? "" : newBarcode,
      sku: `SKU-${newBarcode.slice(-6)}`,
      shortcode: "",
      isRawMaterial: false,
      costPrice: "",
      mrp: "",
      sellingPrice: "",
      gstRate: store.gstEnabled ? String(catMeta.defaultGstRate) : "0",
      gstType: (store.gstEnabled ? "INCLUSIVE" : "EXEMPT") as ProductGstType,
      wholesalePrice: "",
      minSellingPrice: "",
      piecesPerPack: "",
      looseUnit: "pcs",
      loosePrice: "",
      looseBarcode: "",
      stockQty: feat.isServiceIndustry ? "999" : "20",
      lowStockAt: feat.isServiceIndustry ? "0" : "5",
    });
    setModalOpen(true);
    setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 40);
  }

  function openEditModal(p: ProductDTO) {
    setEditingProduct(p);
    setFormError(null);
    setServerDuplicateMatches([]);
    setDuplicateNameCanOverride(false);
    setHsnAutoHint(null);
    setLookupBanner(null);
    setImageNote(null);
    setManualUrlDraft(p.imageUrl || "");
    setForm({
      name: p.name,
      category: p.category,
      brand: p.brand || "",
      size: p.size || "",
      color: p.color || "",
      fabric: p.fabric || "",
      packSize: p.packSize || "",
      unit: p.unit || "pcs",
      allowDecimalQty: p.allowDecimalQty,
      batchNo: p.batchNo || "",
      expiryDate: p.expiryDate ? p.expiryDate.slice(0, 10) : "",
      hsnCode: p.hsnCode || "",
      imageUrl: p.imageUrl || "",
      barcode: p.barcode,
      sku: p.sku,
      shortcode: p.shortcode || "",
      isRawMaterial: Boolean(p.isRawMaterial),
      costPrice: String(p.costPrice),
      mrp: String(p.mrp),
      sellingPrice: String(p.sellingPrice),
      gstRate: String(p.gstRate),
      gstType: (p.gstType ?? (p.gstRate === 0 ? "EXEMPT" : "INCLUSIVE")) as ProductGstType,
      wholesalePrice:
        p.wholesalePrice !== undefined && p.wholesalePrice !== null
          ? String(p.wholesalePrice)
          : "",
      minSellingPrice:
        p.minSellingPrice !== undefined && p.minSellingPrice !== null
          ? String(p.minSellingPrice)
          : "",
      piecesPerPack:
        p.piecesPerPack && p.piecesPerPack > 1 ? String(p.piecesPerPack) : "",
      looseUnit: p.looseUnit || "pcs",
      loosePrice:
        p.loosePrice !== undefined && p.loosePrice !== null
          ? String(p.loosePrice)
          : "",
      looseBarcode: p.looseBarcode || "",
      stockQty: String(p.stockQty),
      lowStockAt: String(p.lowStockAt),
    });
    setModalOpen(true);
    setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 40);
  }

  function openCloneSizeModal(p: ProductDTO) {
    const newBarcode = generateBarcodeValue("890");
    setEditingProduct(null);
    setFormError(null);
    setImageNote(null);
    setManualUrlDraft(p.imageUrl || "");
    setLookupBanner(
      `Cloned "${p.name}". Select the next size or color and save to generate a new barcode.`
    );
    setForm({
      name: p.name,
      category: p.category,
      brand: p.brand || "",
      size: p.size || "",
      color: p.color || "",
      fabric: p.fabric || "",
      packSize: p.packSize || "",
      unit: p.unit || "pcs",
      allowDecimalQty: p.allowDecimalQty,
      batchNo: p.batchNo || "",
      expiryDate: p.expiryDate ? p.expiryDate.slice(0, 10) : "",
      hsnCode: p.hsnCode || "",
      imageUrl: p.imageUrl || "",
      barcode: newBarcode,
      sku: `SKU-${newBarcode.slice(-6)}`,
      shortcode: "",
      isRawMaterial: Boolean(p.isRawMaterial),
      costPrice: String(p.costPrice),
      mrp: String(p.mrp),
      sellingPrice: String(p.sellingPrice),
      gstRate: String(p.gstRate),
      gstType: (p.gstType ?? (p.gstRate === 0 ? "EXEMPT" : "INCLUSIVE")) as ProductGstType,
      wholesalePrice:
        p.wholesalePrice !== undefined && p.wholesalePrice !== null
          ? String(p.wholesalePrice)
          : "",
      minSellingPrice:
        p.minSellingPrice !== undefined && p.minSellingPrice !== null
          ? String(p.minSellingPrice)
          : "",
      piecesPerPack:
        p.piecesPerPack && p.piecesPerPack > 1 ? String(p.piecesPerPack) : "",
      looseUnit: p.looseUnit || "pcs",
      loosePrice:
        p.loosePrice !== undefined && p.loosePrice !== null
          ? String(p.loosePrice)
          : "",
      looseBarcode: "",
      stockQty: String(p.stockQty),
      lowStockAt: String(p.lowStockAt),
    });
    setModalOpen(true);
    setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 40);
  }

  async function openStockModal(p: ProductDTO) {
    setStockProduct(p);
    setStockAction("INWARD");
    setStockDeltaQty("10");
    setStockReason("New supplier stock");
    setLoadingMovements(true);
    try {
      const res = await fetch(`/api/pos/products/${p.id}/stock`);
      if (res.ok) {
        const data = await res.json();
        setMovements(data.movements);
      }
    } finally {
      setLoadingMovements(false);
    }
  }

  async function handleSubmitStockAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!stockProduct) return;
    const rawQty = Math.abs(Number(stockDeltaQty) || 0);
    if (rawQty <= 0) return;

    const qtyDelta = stockAction === "INWARD" ? rawQty : -rawQty;
    setSavingStock(true);

    const queueOfflineStock = () => {
      const nextQty = Math.max(
        0,
        Number((stockProduct.stockQty + qtyDelta).toFixed(3))
      );
      const updated = { ...stockProduct, stockQty: nextQty };
      setStockProduct(updated);
      setProducts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      offlineSync?.updateCachedProducts((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      offlineSync?.enqueueOp({
        type: "STOCK_ADJUST",
        label: `Stock ${qtyDelta > 0 ? "+" : ""}${qtyDelta} • ${stockProduct.name}`,
        payload: {
          productId: stockProduct.id,
          type: stockAction === "INWARD" ? "INWARD" : "ADJUSTMENT",
          qtyDelta,
          reference: stockReason,
        },
      });
      setScanToast(
        `Offline: ${stockProduct.name} stock updated locally (${nextQty} ${stockProduct.unit}) • Queued for sync`
      );
      setTimeout(() => setScanToast(null), 3500);
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queueOfflineStock();
        return;
      }
      const res = await fetch(`/api/pos/products/${stockProduct.id}/stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: stockAction === "INWARD" ? "INWARD" : "ADJUSTMENT",
          qtyDelta,
          reference: stockReason,
        }),
      });
      const data = await res.json();
      if (res.ok && data.product) {
        setStockProduct(data.product);
        setProducts((prev) =>
          prev.map((item) =>
            item.id === data.product.id ? data.product : item
          )
        );
        offlineSync?.updateCachedProducts((prev) =>
          prev.map((item) =>
            item.id === data.product.id ? data.product : item
          )
        );
        if (data.movement) {
          setMovements((prev) => [data.movement, ...prev]);
        }
        await refreshCurrentView();
      }
    } catch {
      queueOfflineStock();
    } finally {
      setSavingStock(false);
    }
  }

  async function autoFindProductImage(opts?: {
    barcode?: string;
    name?: string;
    brand?: string;
  }) {
    const barcode = (opts?.barcode ?? form.barcode).trim();
    const name = (opts?.name ?? form.name).trim();
    const brand = (opts?.brand ?? form.brand).trim();
    if (!barcode && !name) {
      setImageNote("Enter barcode or product name first to auto-find image.");
      return;
    }
    setImageBusy(true);
    setImageNote("Searching product photo automatically...");
    try {
      const res = await fetch("/api/pos/product-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "search",
          barcode,
          query: name,
          brand,
          productId: editingProduct?.id || undefined,
        }),
      });
      const data = await res.json();
      const candList = Array.isArray(data?.candidates)
        ? data.candidates.filter((c: unknown): c is string => typeof c === "string")
        : [];
      setImageCandidates(candList);
      if (data?.ok && data.imageUrl) {
        setForm((f) => ({ ...f, imageUrl: data.imageUrl }));
        setManualUrlDraft(data.imageUrl);
        setImageNote("Original product image found & cached!");
      } else {
        setImageNote(
          "No verified image found yet — type full product name, Choose File, or paste Image URL."
        );
      }
    } catch {
      setImageNote(
        "Image search unavailable offline — choose file or paste an Image URL."
      );
    } finally {
      setImageBusy(false);
    }
  }

  async function handleUploadImageFile(file: File | null) {
    if (!file) return;
    setImageBusy(true);
    setImageNote("Uploading image...");
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (form.barcode.trim()) fd.append("barcode", form.barcode.trim());
      if (form.name.trim()) fd.append("name", form.name.trim());
      if (editingProduct?.id) fd.append("productId", editingProduct.id);

      const res = await fetch("/api/pos/product-image", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data?.imageUrl) {
        setImageNote(data?.error || "Upload failed. Choose JPG/PNG/WEBP under 5 MB.");
        return;
      }
      setForm((f) => ({ ...f, imageUrl: data.imageUrl }));
      setManualUrlDraft(data.imageUrl);
      setImageNote("Image uploaded & saved!");
    } catch {
      setImageNote("Upload failed. Check connection.");
    } finally {
      setImageBusy(false);
    }
  }

  async function applyManualImageUrl(overrideUrl?: string) {
    const raw = (overrideUrl ?? manualUrlDraft).trim();
    if (!raw) {
      setForm((f) => ({ ...f, imageUrl: "" }));
      setImageNote(null);
      return;
    }
    setImageBusy(true);
    setImageNote("Caching image URL...");
    try {
      const res = await fetch("/api/pos/product-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fromUrl",
          url: raw,
          barcode: form.barcode.trim(),
          productId: editingProduct?.id || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data?.imageUrl) {
        setForm((f) => ({ ...f, imageUrl: data.imageUrl }));
        setManualUrlDraft(data.imageUrl);
        setImageNote("Image URL saved!");
      } else {
        setForm((f) => ({ ...f, imageUrl: raw }));
        setImageNote(data?.error || "Using direct URL preview.");
      }
    } catch {
      setForm((f) => ({ ...f, imageUrl: raw }));
      setImageNote("Offline: Saved URL path cleanly.");
    } finally {
      setImageBusy(false);
    }
  }

  async function lookupBarcodeIntoForm(code: string) {
    const clean = code.trim();
    if (!clean) return;
    lastLookedUpBarcodeRef.current = clean;
    setFormError(null);
    setImageNote(null);
    setLookupBanner("Looking up barcode & product photo...");
    try {
      const res = await fetch(
        `/api/pos/barcode-lookup?code=${encodeURIComponent(clean)}`
      );
      const data = await res.json();
      if (data.inStore && data.product) {
        openEditModal(data.product);
        setLookupBanner(
          `Already in your store (${data.product.name}). Opened for editing.`
        );
        return;
      }
      const sug = data?.suggestion;
      if (sug) {
        const sugImg = typeof sug.imageUrl === "string" ? sug.imageUrl : "";
        setForm((f) => ({
          ...f,
          barcode: clean,
          sku: `SKU-${clean.slice(-6)}`,
          name: sug.name || f.name,
          brand: sug.brand || f.brand,
          category: sug.category || f.category,
          packSize: sug.packSize || f.packSize,
          unit: sug.unit || f.unit,
          allowDecimalQty: isWeightUnit(sug.unit || f.unit),
          hsnCode: sug.hsnCode || f.hsnCode,
          gstRate: String(sug.gstRate ?? f.gstRate),
          mrp: sug.mrp ? String(sug.mrp) : f.mrp,
          sellingPrice: sug.mrp ? String(sug.mrp) : f.sellingPrice,
          imageUrl: sugImg || f.imageUrl,
        }));
        if (sugImg) {
          setManualUrlDraft(sugImg);
          setImageNote("Auto-fetched product image & saved path!");
        }
        setLookupBanner(
          data.source === "OPENFOODFACTS"
            ? `Auto-filled "${sug.name || clean}" from OpenFoodFacts!`
            : data.source === "OPENBEAUTYFACTS"
            ? `Auto-filled "${sug.name || clean}" from OpenBeautyFacts!`
            : sug.name
            ? `Auto-filled "${sug.name}" from Master Catalog!`
            : `Scanned barcode ${clean} — enter product details.`
        );
      } else {
        setForm((f) => ({
          ...f,
          barcode: clean,
          sku: `SKU-${clean.slice(-6)}`,
        }));
        setLookupBanner(
          `Barcode ${clean} scanned. Enter product details & Save (photo optional).`
        );
      }
    } catch {
      setLookupBanner("Lookup failed; enter details manually.");
    }
  }

  async function openScannedBarcodeAction(code: string) {
    const clean = code.trim();
    if (!clean) return;
    try {
      const res = await fetch(
        `/api/pos/barcode-lookup?code=${encodeURIComponent(clean)}`
      );
      const data = await res.json();
      if (data.inStore && data.product) {
        playScanBeep("success");
        setHighlightedProductId(data.product.id);
        setTimeout(() => {
          setHighlightedProductId((cur) =>
            cur === data.product.id ? null : cur
          );
        }, 2600);
        await openStockModal(data.product);
        return;
      }
      playScanBeep("warn");
      const sug = data?.suggestion;
      const sugImg = typeof sug?.imageUrl === "string" ? sug.imageUrl : "";
      setEditingProduct(null);
      setFormError(null);
      setImageNote(
        sugImg ? "Auto-fetched product image & saved path!" : null
      );
      setManualUrlDraft(sugImg);
      setImageCandidates([]);
      lastLookedUpBarcodeRef.current = clean;
      setForm({
        name: sug?.name || "",
        category:
          sug?.category ||
          (categoryFilter !== "ALL"
            ? categoryFilter
            : catMeta.productCategories[0] || "General"),
        brand: sug?.brand || (feat.hasSizeColor && !feat.enableTablesKot ? store.name : ""),
        size: feat.hasSizeColor ? catMeta.sizePresets[0] || "" : "",
        color: "",
        fabric: "",
        packSize: sug?.packSize || (feat.hasLooseWeight ? catMeta.sizePresets[0] || "" : ""),
        unit: sug?.unit || catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs"),
        allowDecimalQty: isWeightUnit(
          sug?.unit || catMeta.unitPresets[0] || (isGrocery ? "pack" : "pcs")
        ),
        batchNo: "",
        expiryDate: "",
        hsnCode: sug?.hsnCode || catMeta.defaultHsn,
        imageUrl: sugImg,
        barcode: clean,
        sku: `SKU-${clean.slice(-6)}`,
        shortcode: "",
        isRawMaterial: false,
        costPrice: "",
        mrp: sug?.mrp ? String(sug.mrp) : "",
        sellingPrice: sug?.mrp ? String(sug.mrp) : "",
        gstRate: String(
          sug?.gstRate ?? (store.gstEnabled ? catMeta.defaultGstRate : 0)
        ),
        gstType: ((sug?.gstRate ?? (store.gstEnabled ? catMeta.defaultGstRate : 0)) === 0 ? "EXEMPT" : "INCLUSIVE") as ProductGstType,
        wholesalePrice: "",
        minSellingPrice: "",
        piecesPerPack: "",
        looseUnit: "pcs",
        loosePrice: "",
        looseBarcode: "",
        stockQty: feat.isServiceIndustry ? "999" : "20",
        lowStockAt: feat.isServiceIndustry ? "0" : "5",
      });
      setLookupBanner(
        sug?.name
          ? `Scanned "${clean}" — auto-filled "${sug.name}". Confirm price & Save!`
          : `Scanned new barcode "${clean}". Enter product details & Save (photo optional).`
      );
      setModalOpen(true);
    } catch {
      openCreateModal();
      setForm((f) => ({
        ...f,
        barcode: clean,
        sku: `SKU-${clean.slice(-6)}`,
      }));
      setLookupBanner(`Scanned barcode "${clean}". Enter product details.`);
    }
  }

  hidHandlerRef.current = (scanned: string) => {
    if (modalOpen) {
      setForm((f) => ({ ...f, barcode: scanned }));
      barcodeInputRef.current?.focus();
      void lookupBarcodeIntoForm(scanned);
    } else if (!stockProduct && !scannerOpen && !tagProduct && !bulkTagProducts) {
      void openScannedBarcodeAction(scanned);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const active = document.activeElement as HTMLElement | null;
      const tag = (active?.tagName || "").toUpperCase();
      const inputType =
        active instanceof HTMLInputElement
          ? (active.type || "text").toLowerCase()
          : "";
      const isTextTypingInput =
        (tag === "INPUT" &&
          !["button", "submit", "reset", "checkbox", "radio", "file"].includes(
            inputType
          )) ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        Boolean(active?.isContentEditable);

      if (isTextTypingInput) return;
      if (stockProduct || scannerOpen || tagProduct || bulkTagProducts) return;

      const now = Date.now();
      if (e.key === "Enter" || e.key === "Tab") {
        const scanned = hidBufferRef.current.code.trim();
        const gap = now - hidBufferRef.current.lastTs;
        hidBufferRef.current = { code: "", lastTs: 0 };
        if (scanned.length >= 4 && gap <= 250) {
          e.preventDefault();
          e.stopPropagation();
          hidHandlerRef.current(scanned);
        }
      } else if (e.key.length === 1) {
        const gap = now - hidBufferRef.current.lastTs;
        hidBufferRef.current = {
          code: gap > 120 ? e.key : hidBufferRef.current.code + e.key,
          lastTs: now,
        };
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [modalOpen, stockProduct, scannerOpen, tagProduct, bulkTagProducts]);

  useEffect(() => {
    if (!modalOpen || editingProduct) return;
    const t = setTimeout(() => {
      barcodeInputRef.current?.focus();
      barcodeInputRef.current?.select();
    }, 50);
    return () => clearTimeout(t);
  }, [modalOpen, editingProduct]);

  async function handleSave(e: React.FormEvent, forceAllowDuplicateName = false) {
    e.preventDefault();
    setFormError(null);
    setDuplicateNameCanOverride(false);
    const sellNum = Number(form.sellingPrice);
    const mrpNum = form.mrp.trim() ? Number(form.mrp) : sellNum;
    const minSellNum = form.minSellingPrice.trim() ? Number(form.minSellingPrice) : null;
    const wholesaleNum = form.wholesalePrice.trim() ? Number(form.wholesalePrice) : null;
    const piecesNum = form.piecesPerPack.trim() ? Math.round(Number(form.piecesPerPack)) : null;
    const loosePriceNum = form.loosePrice.trim()
      ? Number(form.loosePrice)
      : piecesNum && piecesNum > 1 && sellNum > 0
      ? Number((sellNum / piecesNum).toFixed(2))
      : null;

    if (!Number.isFinite(sellNum) || sellNum < 0) {
      setFormError("Selling price must be 0 or greater.");
      return;
    }
    if (form.mrp.trim() && Number.isFinite(mrpNum) && mrpNum > 0 && sellNum > mrpNum) {
      setFormError(`Selling Price (₹${sellNum}) cannot be higher than MRP (₹${mrpNum}).`);
      return;
    }
    if (minSellNum !== null && (!Number.isFinite(minSellNum) || minSellNum < 0 || minSellNum > sellNum)) {
      setFormError(`Minimum Selling Price must be between ₹0 and Selling Price (₹${sellNum}).`);
      return;
    }
    if (wholesaleNum !== null && (!Number.isFinite(wholesaleNum) || wholesaleNum < 0)) {
      setFormError("Wholesale price must be 0 or greater.");
      return;
    }

    setSaving(true);
    const payload = {
      ...form,
      expiryDate: form.expiryDate || null,
      costPrice: Number(form.costPrice) || 0,
      mrp: Number(form.mrp) || sellNum || 0,
      sellingPrice: sellNum || 0,
      gstRate: form.gstType === "EXEMPT" ? 0 : Number(form.gstRate) || 0,
      gstType: form.gstType,
      wholesalePrice: wholesaleNum,
      minSellingPrice: minSellNum,
      piecesPerPack: piecesNum && piecesNum > 1 ? piecesNum : null,
      looseUnit: piecesNum && piecesNum > 1 ? form.looseUnit.trim() || "pcs" : null,
      loosePrice: piecesNum && piecesNum > 1 ? loosePriceNum : null,
      looseBarcode: piecesNum && piecesNum > 1 ? form.looseBarcode.trim() || null : null,
      allowDuplicateName: forceAllowDuplicateName,
      stockQty: Number(form.stockQty) || 0,
      lowStockAt: Number(form.lowStockAt) || 5,
    };

    const queueOfflineCreate = () => {
      if (editingProduct) {
        setFormError(
          "Editing existing items requires internet. You can add new items or adjust stock offline."
        );
        return;
      }
      const localId = generateClientOpId("offline_prod");
      const cleanBarcode =
        payload.barcode.trim() || generateBarcodeValue(isGrocery ? "890" : "200");
      const cleanSku =
        payload.sku.trim().toUpperCase() || `SKU-${cleanBarcode.slice(-6)}`;
      const localProduct: ProductDTO = {
        id: localId,
        storeId: store.id,
        name: payload.name.trim() || `Product ${cleanBarcode}`,
        sku: cleanSku,
        barcode: cleanBarcode,
        category: payload.category || "General",
        brand: payload.brand.trim() || null,
        size: payload.size.trim() || null,
        color: payload.color.trim() || null,
        fabric: payload.fabric.trim() || null,
        unit: payload.unit.trim() || "pcs",
        packSize: payload.packSize.trim() || null,
        allowDecimalQty: Boolean(payload.allowDecimalQty),
        batchNo: null,
        expiryDate: payload.expiryDate,
        hsnCode: payload.hsnCode.trim() || null,
        imageUrl: payload.imageUrl.trim() || null,
        costPrice: payload.costPrice,
        mrp: payload.mrp,
        sellingPrice: payload.sellingPrice,
        gstRate: payload.gstRate,
        gstType: payload.gstType,
        wholesalePrice: payload.wholesalePrice,
        minSellingPrice: payload.minSellingPrice,
        piecesPerPack: payload.piecesPerPack,
        looseUnit: payload.looseUnit,
        loosePrice: payload.loosePrice,
        looseBarcode: payload.looseBarcode,
        stockQty: payload.stockQty,
        lowStockAt: payload.lowStockAt,
        isActive: true,
      };
      setProducts((prev) => [localProduct, ...prev]);
      offlineSync?.updateCachedProducts((prev) => [localProduct, ...prev]);
      offlineSync?.enqueueOp({
        type: "PRODUCT_CREATE",
        label: `New Product • ${localProduct.name}`,
        payload: {
          localId,
          ...payload,
          barcode: cleanBarcode,
          sku: cleanSku,
        },
      });
      setModalOpen(false);
      setScanToast(`Offline: "${localProduct.name}" saved locally & queued for sync`);
      setTimeout(() => setScanToast(null), 3500);
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queueOfflineCreate();
        return;
      }

      const url = editingProduct
        ? `/api/pos/products/${editingProduct.id}`
        : "/api/pos/products";
      const method = editingProduct ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        if (Array.isArray(data.existingProducts)) {
          setServerDuplicateMatches(data.existingProducts);
        }
        setDuplicateNameCanOverride(Boolean(data.duplicateName));
        setFormError(data.error || "Failed to save item.");
        return;
      }

      if (data.product) {
        offlineSync?.updateCachedProducts((prev) => {
          const exists = prev.some((item) => item.id === data.product.id);
          return exists
            ? prev.map((item) => (item.id === data.product.id ? data.product : item))
            : [data.product, ...prev];
        });
      }
      await refreshCurrentView();
      setModalOpen(false);
    } catch {
      queueOfflineCreate();
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStock(p: ProductDTO, delta: number) {
    // Optimistic update without page refresh + server stock movement log
    const nextQty = Math.max(0, Number((p.stockQty + delta).toFixed(3)));
    setProducts((prev) =>
      prev.map((item) =>
        item.id === p.id ? { ...item, stockQty: nextQty } : item
      )
    );
    offlineSync?.updateCachedProducts((prev) =>
      prev.map((item) =>
        item.id === p.id ? { ...item, stockQty: nextQty } : item
      )
    );

    const queueOfflineQuick = () => {
      offlineSync?.enqueueOp({
        type: "STOCK_ADJUST",
        label: `Stock ${delta > 0 ? "+" : ""}${delta} • ${p.name}`,
        payload: {
          productId: p.id,
          type: delta > 0 ? "INWARD" : "ADJUSTMENT",
          qtyDelta: delta,
          reference: "Quick counter adjust",
        },
      });
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        queueOfflineQuick();
        return;
      }
      const res = await fetch(`/api/pos/products/${p.id}/stock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: delta > 0 ? "INWARD" : "ADJUSTMENT",
          qtyDelta: delta,
          reference: "Quick counter adjust",
        }),
      });
      if (res.ok) {
        await refreshCurrentView();
      } else {
        queueOfflineQuick();
      }
    } catch {
      queueOfflineQuick();
    }
  }

  function handleDelete(p: ProductDTO) {
    setDeleteTarget(p);
  }

  async function confirmDeleteProduct() {
    if (!deleteTarget) return;
    setDeletingProduct(true);
    try {
      const res = await fetch(`/api/pos/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshCurrentView();
      }
      setDeleteTarget(null);
    } finally {
      setDeletingProduct(false);
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header & Stock Summary */}
      <div className="shrink-0 space-y-3 border-b border-slate-200 bg-white px-4 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {isGrocery
                ? "Grocery & Stock Management"
                : "Garments & Stock Management"}
            </h1>
            <p className="text-xs text-slate-500">
              Live category-wise inventory, remaining stock tracking, inward adjustments, and barcode tags
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {scannerSync && (
              <button
                type="button"
                onClick={scannerSync.openPairModal}
                className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
                  scannerSync.station?.phoneConnected
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Smartphone className="h-4 w-4 text-emerald-600" />
                {scannerSync.station?.phoneConnected
                  ? "Phone Scanner Live"
                  : "Pair Phone Scanner"}
              </button>
            )}
            {feat.enableBarcodeTags && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const fullList =
                      offlineSync?.snapshot?.products &&
                      offlineSync.snapshot.products.length > products.length &&
                      !search.trim() &&
                      categoryFilter === "ALL" &&
                      stockStatus === "ALL"
                        ? offlineSync.snapshot.products
                        : products;
                    downloadStockCsv({ store, products: fullList });
                    setScanToast(
                      `Downloaded Stock Sheet (${fullList.length} items) ✓`
                    );
                    setTimeout(() => setScanToast(null), 3000);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  title="Download full Excel/CSV Stock Sheet (Works Offline)"
                >
                  <Download className="h-4 w-4" />
                  Export Sheet
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const picked =
                      selectedIds.length > 0
                        ? products.filter((p) => selectedIds.includes(p.id))
                        : products;
                    if (picked.length > 0) setBulkTagProducts(picked);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 cursor-pointer"
                  title="Open Barcode Label Studio for selected or visible products"
                >
                  <Tag className="h-4 w-4" />
                  {selectedIds.length > 0
                    ? `Barcode Sheet (${selectedIds.length})`
                    : "Barcode Sheet"}
                </button>
              </>
            )}
            {!isHospitality && (
              <button
                type="button"
                onClick={() => {
                  openCreateModal();
                  setScannerOpen(true);
                }}
                className="flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <Camera className="h-4 w-4 text-emerald-400" />
                Scan &amp; Auto-Fill
              </button>
            )}
            <button
              type="button"
              onClick={openCreateModal}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              {isHospitality
                ? "Add Menu / Thali"
                : isStationery
                ? "Add Stationery / Book"
                : isGrocery
                ? "Add Grocery Item"
                : isCloth
                ? "Add Garment"
                : "Add Item"}
            </button>
          </div>
        </div>

        {/* Live Stock Summary Strip (Hidden on Cafe/Restaurant) */}
        {!isHospitality && (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Active SKUs
            </div>
            <div className="text-base font-extrabold text-slate-900 tabular-nums">
              {stockSummary.totalSkus}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-emerald-700">
              Available Units
            </div>
            <div className="text-base font-extrabold text-emerald-800 tabular-nums">
              {stockSummary.totalUnits}
            </div>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-amber-800">
              Low Stock
            </div>
            <div className="text-base font-extrabold text-amber-700 tabular-nums">
              {stockSummary.lowStockCount}
            </div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-rose-700">
              Out of Stock
            </div>
            <div className="text-base font-extrabold text-rose-700 tabular-nums">
              {stockSummary.outOfStockCount}
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="text-[10px] font-semibold uppercase text-slate-500">
              Stock Value
            </div>
            <div className="text-base font-extrabold text-slate-900 tabular-nums">
              {formatINR(stockSummary.stockValue)}
            </div>
          </div>
        </div>
        )}

        {/* Category Tabs (Load-Balanced Fetching) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("ALL")}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              categoryFilter === "ALL"
                ? "bg-slate-900 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All ({stockSummary.totalSkus})
          </button>
          {mergedCategoryTabs.map((c) => (
            <button
              key={c.category}
              type="button"
              onClick={() => setCategoryFilter(c.category)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                categoryFilter === c.category
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {c.category} ({c.count}) · {c.units} qty
            </button>
          ))}
        </div>

        {/* Search, Stock Status, Expiry Window & Sort Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[140px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  const clean = search.trim();
                  if (/^[A-Za-z0-9\-_]{6,32}$/.test(clean) && /\d/.test(clean)) {
                    e.preventDefault();
                    void openScannedBarcodeAction(clean);
                  }
                }
              }}
              placeholder={
                isHospitality
                  ? "Search dish, Fixed Thali, category, shortcode..."
                  : isGrocery
                  ? "Search product name, EAN barcode, brand..."
                  : "Search garment, barcode, SKU, size, color..."
              }
              className="w-full rounded-lg border border-slate-300 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600 focus:bg-white"
            />
          </div>

          {!isHospitality && (
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {(
              [
                { key: "ALL", label: "All Stock" },
                { key: "IN_STOCK", label: "In Stock" },
                {
                  key: "LOW_STOCK",
                  label: `Low Stock${stockSummary.lowStockCount ? ` (${stockSummary.lowStockCount})` : ""}`,
                },
                {
                  key: "OUT_OF_STOCK",
                  label: `Out${stockSummary.outOfStockCount ? ` (${stockSummary.outOfStockCount})` : ""}`,
                },
              ] as const
            ).map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setStockStatus(s.key)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-2 font-semibold transition cursor-pointer ${
                  stockStatus === s.key
                    ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {s.key === "LOW_STOCK" && (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                )}
                {s.label}
              </button>
            ))}
          </div>
          )}

          {/* Sort Dropdown */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ProductSortType)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-600"
            title="Sort Products"
          >
            <option value="CATEGORY_ASC">Sort: Category</option>
            <option value="NAME_ASC">Name: A → Z</option>
            <option value="NAME_DESC">Name: Z → A</option>
            <option value="STOCK_ASC">Stock: Low → High</option>
            <option value="STOCK_DESC">Stock: High → Low</option>
            <option value="PRICE_ASC">Price: Low → High</option>
            <option value="PRICE_DESC">Price: High → Low</option>
            <option value="NEWEST">Newest Added</option>
          </select>
        </div>

        {/* Expiry Filter Bar (Expired / 7 Days / 15 Days / 1 Month) */}
        {!isHospitality && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-bold text-slate-500">Expiry Filter:</span>
          {(
            [
              { key: "ALL", label: "All Expiry", count: undefined },
              {
                key: "EXPIRED",
                label: "Expired",
                count: stockSummary.expiredCount,
              },
              { key: "7D", label: "Expiring ≤ 7d", count: stockSummary.exp7Count },
              { key: "15D", label: "≤ 15 Days", count: stockSummary.exp15Count },
              { key: "30D", label: "≤ 1 Month", count: stockSummary.exp30Count },
            ] as const
          ).map((ef) => (
            <button
              key={ef.key}
              type="button"
              onClick={() => setExpiryFilter(ef.key)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-semibold transition cursor-pointer ${
                expiryFilter === ef.key
                  ? ef.key === "EXPIRED"
                    ? "border-rose-600 bg-rose-600 text-white"
                    : ef.key === "ALL"
                    ? "border-slate-800 bg-slate-900 text-white"
                    : "border-amber-600 bg-amber-500 text-white"
                  : ef.key === "EXPIRED" && (ef.count ?? 0) > 0
                  ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                  : (ef.count ?? 0) > 0
                  ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {ef.label}
              {typeof ef.count === "number" && ef.count > 0 && (
                <span className="rounded-full bg-black/15 px-1.5 py-0 text-[10px] font-bold">
                  {ef.count}
                </span>
              )}
            </button>
          ))}
        </div>
        )}
      </div>

      {/* Inventory Table */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        {scanToast && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 shadow-xs">
            <Smartphone className="h-4 w-4 shrink-0 text-emerald-600" />
            <span>{scanToast}</span>
          </div>
        )}
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-9 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={
                      products.length > 0 &&
                      products.every((p) => selectedIds.includes(p.id))
                    }
                    onChange={(e) => {
                      if (e.target.checked) {
                        setSelectedIds(products.map((p) => p.id));
                      } else {
                        setSelectedIds([]);
                      }
                    }}
                    className="accent-emerald-600 cursor-pointer"
                    title="Select all visible for bulk barcode printing"
                  />
                </th>
                <th className="px-4 py-3">Item &amp; Variant</th>
                <th className="px-4 py-3">Category</th>
                {!isHospitality && <th className="px-4 py-3">Barcode / SKU</th>}
                <th className="px-4 py-3 text-right">MRP</th>
                <th className="px-4 py-3 text-right">Sale Price</th>
                <th className="px-4 py-3 text-center">GST</th>
                {!isHospitality && (
                  <th className="px-4 py-3 text-center">Remaining Stock</th>
                )}
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedProducts.map((p) => {
                const isLow = p.stockQty <= p.lowStockAt;
                const isOut = p.stockQty <= 0;
                const isHighlighted = highlightedProductId === p.id;
                return (
                  <tr
                    key={p.id}
                    className={`transition-colors ${
                      isHighlighted
                        ? "bg-emerald-50 ring-1 ring-inset ring-emerald-300"
                        : "hover:bg-slate-50/80"
                    }`}
                  >
                    <td className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={(e) => {
                          setSelectedIds((prev) =>
                            e.target.checked
                              ? [...prev, p.id]
                              : prev.filter((id) => id !== p.id)
                          );
                        }}
                        className="accent-emerald-600 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <ProductThumb
                          src={p.imageUrl}
                          alt={p.name}
                          sizeClass={isHospitality ? "h-12 w-14" : "h-10 w-10"}
                          roundedClass={isHospitality ? "rounded-xl" : "rounded-lg"}
                          fitClass={isHospitality ? "object-cover" : "object-contain p-0.5"}
                        />
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900">{p.name}</div>
                          <div className="mt-0.5 flex flex-wrap gap-1 text-[10px] text-slate-500">
                            {p.packSize && (
                              <span className="rounded bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-800">
                                {p.packSize}
                              </span>
                            )}
                            {p.size && (
                              <span className="rounded bg-indigo-50 px-1.5 py-0.5 font-semibold text-indigo-700">
                                Size: {p.size}
                              </span>
                            )}
                            {p.color && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5">
                                {p.color}
                              </span>
                            )}
                            {p.brand && <span>· {p.brand}</span>}
                            {(() => {
                              const badge = getExpiryBadge(p.expiryDate);
                              if (!badge) return null;
                              return (
                                <span
                                  className={`rounded px-1.5 py-0.5 font-bold ${
                                    badge.tone === "expired"
                                      ? "bg-rose-100 text-rose-700"
                                      : badge.tone === "urgent"
                                      ? "bg-amber-100 text-amber-800"
                                      : badge.tone === "warn"
                                      ? "bg-yellow-50 text-yellow-800"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {badge.label}
                                </span>
                              );
                            })()}
                            {!isHospitality && (
                              <span className="text-slate-400">
                                · Alert ≤ {p.lowStockAt}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-700">
                      {p.category}
                    </td>
                    {!isHospitality && (
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        <div>{p.barcode}</div>
                        <div className="text-[10px] text-slate-400">{p.sku}</div>
                      </td>
                    )}
                    <td className="px-4 py-3 text-right text-slate-400 tabular-nums">
                      {formatINR(p.mrp)}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatINR(p.sellingPrice)}
                    </td>
                    <td className="px-4 py-3 text-center tabular-nums text-slate-600">
                      {p.gstRate}%
                    </td>
                    {!isHospitality && (
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQuickStock(p, -1)}
                          className="h-6 w-6 rounded border border-slate-200 bg-slate-50 font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          title="Reduce 1"
                        >
                          -
                        </button>
                        <button
                          type="button"
                          onClick={() => openStockModal(p)}
                          className={`min-w-[66px] rounded-full px-2 py-0.5 text-center text-[11px] font-bold tabular-nums cursor-pointer ${
                            isOut
                              ? "bg-rose-100 text-rose-700"
                              : isLow
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-50 text-emerald-700"
                          }`}
                          title="Open Stock Ledger & Inward Adjustment"
                        >
                          {p.stockQty} {p.unit}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleQuickStock(p, 1)}
                          className="h-6 w-6 rounded border border-slate-200 bg-slate-50 font-bold text-slate-700 hover:bg-slate-200 cursor-pointer"
                          title="Add 1"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    )}
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {!isHospitality && (
                          <>
                            <button
                              type="button"
                              onClick={() => openStockModal(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                              title="Stock Inward & Movement Log"
                            >
                              <Boxes className="h-3.5 w-3.5" />
                              Stock
                            </button>
                            <button
                              type="button"
                              onClick={() => openCloneSizeModal(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-500 hover:text-indigo-700 cursor-pointer"
                              title="Duplicate with New Size / Variant"
                            >
                              <CopyPlus className="h-3.5 w-3.5" />
                              {!isGrocery && <span>Size</span>}
                            </button>
                            <button
                              type="button"
                              onClick={() => setTagProduct(p)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-emerald-500 hover:text-emerald-700 cursor-pointer"
                              title="Print Barcode Hang Tag / Label"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Tag
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                          title="Edit"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(p)}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!loadingList && displayedProducts.length === 0 && (
            <div className="py-12 text-center text-sm text-slate-500">
              No items match your filter.
            </div>
          )}
        </div>

        {hasMore && (
          <div className="mt-4 flex justify-center">
            <button
              type="button"
              disabled={loadingList}
              onClick={() =>
                fetchProductsPage({
                  q: search,
                  category: categoryFilter,
                  status: stockStatus,
                  expiry: expiryFilter,
                  sort: sortBy,
                  pageNum: page + 1,
                  append: true,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
            >
              {loadingList && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Load More ({products.length} of {totalCount})
            </button>
          </div>
        )}
      </div>

      {/* Stock Inward / Adjustment & Movement History Modal */}
      {stockProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
              <div>
                <h3 className="text-sm font-bold">{stockProduct.name}</h3>
                <p className="text-[11px] text-slate-300">
                  Current Stock:{" "}
                  <strong className="text-emerald-400">
                    {stockProduct.stockQty} {stockProduct.unit}
                  </strong>{" "}
                  · Low Alert at {stockProduct.lowStockAt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStockProduct(null)}
                className="rounded-lg p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitStockAdjust}
              className="space-y-3 border-b border-slate-200 bg-slate-50 p-4 text-xs"
            >
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setStockAction("INWARD");
                    setStockReason("New supplier stock");
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-2 font-bold cursor-pointer ${
                    stockAction === "INWARD"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  <ArrowDownLeft className="h-4 w-4" />
                  Add Stock (Inward)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStockAction("REDUCE");
                    setStockReason("Damaged / Audit adjustment");
                  }}
                  className={`flex items-center justify-center gap-1 rounded-lg border py-2 font-bold cursor-pointer ${
                    stockAction === "REDUCE"
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-slate-300 bg-white text-slate-700"
                  }`}
                >
                  <ArrowUpRight className="h-4 w-4" />
                  Reduce Stock
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  required
                  min={0.05}
                  step="0.01"
                  value={stockDeltaQty}
                  onChange={(e) => setStockDeltaQty(e.target.value)}
                  placeholder="Qty"
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-emerald-600"
                />
                <input
                  type="text"
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value)}
                  placeholder="Reason / Supplier"
                  className="col-span-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-600"
                />
              </div>

              <button
                type="submit"
                disabled={savingStock}
                className="w-full rounded-xl bg-slate-900 py-2 font-semibold text-white hover:bg-emerald-600 disabled:opacity-60 cursor-pointer"
              >
                {savingStock
                  ? "Updating Stock..."
                  : stockAction === "INWARD"
                  ? "Add Stock Now"
                  : "Reduce Stock Now"}
              </button>
            </form>

            <div className="flex-1 overflow-y-auto p-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <History className="h-4 w-4 text-slate-400" />
                Recent Stock Movements
              </div>
              {loadingMovements ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  Loading stock history...
                </div>
              ) : movements.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No stock movement records yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {movements.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between py-2"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {m.type} · {m.reference || "Update"}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {formatDateTime(m.createdAt)}
                          {m.note ? ` · ${m.note}` : ""}
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`font-bold tabular-nums ${
                            m.qtyDelta >= 0
                              ? "text-emerald-700"
                              : "text-rose-600"
                          }`}
                        >
                          {m.qtyDelta >= 0 ? "+" : ""}
                          {m.qtyDelta}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          Bal: {m.balanceAfter}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Item Studio Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-2 sm:p-4 backdrop-blur-xs">
          <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-2xl">
            {/* Sticky Studio Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 px-5 py-3.5 sm:px-6 sm:py-4 text-white">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300">
                  <Package className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-extrabold tracking-tight sm:text-lg">
                    {editingProduct
                      ? "Edit Product Details"
                      : isStationery
                      ? "Add Stationery, Book or Paper Item"
                      : isGrocery
                      ? "Add Grocery / Packaged Product"
                      : isCloth
                      ? "Add Garment / Variant"
                      : "Add Catalog Product"}
                  </h2>
                  <p className="truncate text-[11.5px] text-slate-300">
                    Scan barcode or enter details · HSN auto-calculates GST · Supports Pack &amp; Single Loose Piece billing
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                {(() => {
                  const s = Number(form.sellingPrice) || 0;
                  const c = Number(form.costPrice) || 0;
                  if (s <= 0 || c <= 0) return null;
                  const profit = s - c;
                  const pct = (profit / c) * 100;
                  return (
                    <span
                      className={`hidden sm:inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold tabular-nums ${
                        profit >= 0
                          ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                          : "border-rose-400/40 bg-rose-500/20 text-rose-200"
                      }`}
                    >
                      <TrendingUp className="h-3.5 w-3.5" />
                      Profit {formatINR(profit)} ({pct >= 0 ? "+" : ""}
                      {pct.toFixed(1)}%)
                    </span>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
                  title="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSave}
              className="flex min-h-0 flex-1 flex-col"
            >
              {/* Scrollable Body */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
                {lookupBanner && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 shadow-2xs">
                    <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{lookupBanner}</span>
                  </div>
                )}

                {formError && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 shadow-2xs">
                    <span>{formError}</span>
                    {duplicateNameCanOverride && (
                      <button
                        type="button"
                        onClick={(ev) => void handleSave(ev, true)}
                        className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800 cursor-pointer"
                      >
                        Save Anyway as Separate Item
                      </button>
                    )}
                  </div>
                )}

                {!editingProduct && liveDuplicateMatches.length > 0 && (
                  <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 space-y-2.5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-amber-950">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4 text-amber-600" />
                        Already Exists in Store ({liveDuplicateMatches.length} matching item{liveDuplicateMatches.length > 1 ? "s" : ""}) — Select directly to Edit or Add Stock
                      </span>
                    </div>
                    <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {liveDuplicateMatches.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-white px-3 py-2 shadow-2xs"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2.5">
                            <ProductThumb
                              src={m.imageUrl}
                              alt={m.name}
                              sizeClass="h-9 w-9 shrink-0"
                              roundedClass="rounded-lg"
                            />
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-slate-900">
                                {m.name}
                                {m.packSize ? ` (${m.packSize})` : ""}
                              </div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                Rate: {formatINR(m.sellingPrice)} · Stock: {m.stockQty} {m.unit}
                                {m.hsnCode ? ` · HSN ${m.hsnCode}` : ""}
                              </div>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                            >
                              Select &amp; Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setModalOpen(false);
                                void openStockModal(m);
                              }}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              + Add Stock
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Main 2-Column Workspace */}
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* LEFT COLUMN (7 cols): Identity, Pricing, GST */}
                  <div className="space-y-4 lg:col-span-7">
                    {/* SECTION 1: Barcode & Basic Identity */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-extrabold text-white">
                            1
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            Product Identity &amp; Barcode
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold text-slate-400">
                          * Required
                        </span>
                      </div>

                      {!isHospitality && (
                        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                          <label className="mb-1.5 block text-xs font-bold text-slate-700">
                            Barcode (EAN-13 / Code128) — Scan, Lookup or Generate
                          </label>
                          <div className="flex flex-wrap gap-2">
                            <input
                              ref={barcodeInputRef}
                              autoFocus={!editingProduct}
                              value={form.barcode}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, barcode: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                const trimmed = form.barcode.trim();
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  if (trimmed) {
                                    void lookupBarcodeIntoForm(trimmed);
                                  }
                                } else if (
                                  e.key === "Tab" &&
                                  !editingProduct &&
                                  trimmed.length >= 4 &&
                                  lastLookedUpBarcodeRef.current !== trimmed
                                ) {
                                  void lookupBarcodeIntoForm(trimmed);
                                }
                              }}
                              placeholder="Scan barcode or click Generate"
                              className="min-w-0 w-full sm:w-auto sm:flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                            />
                            {!editingProduct && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => lookupBarcodeIntoForm(form.barcode)}
                                  className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700 cursor-pointer"
                                >
                                  Lookup
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setScannerOpen(true)}
                                  className="shrink-0 rounded-xl bg-slate-900 px-3 py-2.5 text-white hover:bg-slate-800 cursor-pointer"
                                  title="Open Camera Scanner"
                                >
                                  <Camera className="h-4 w-4 text-emerald-400" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const code = generateBarcodeValue("890");
                                setForm((f) => ({
                                  ...f,
                                  barcode: code,
                                  sku: f.sku || `SKU-${code.slice(-6)}`,
                                }));
                              }}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                              title="Generate valid 13-digit EAN-13 Store Barcode"
                            >
                              <RefreshCw className="h-3.5 w-3.5" />
                              Generate
                            </button>
                          </div>
                          {form.barcode.trim().length > 0 && (
                            <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-2">
                              <span className="text-[11px] font-semibold text-slate-500">
                                Scannable Label Preview:
                              </span>
                              <BarcodeCanvas
                                value={form.barcode.trim()}
                                height={28}
                                width={1.25}
                                fontSize={9}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      {isStationery && !editingProduct && (
                        <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-sky-950">
                              Quick Stationery Presets (1-Click Setup):
                            </span>
                            <span className="text-[10px] font-semibold text-sky-700">
                              Auto-fills Unit, HSN, GST &amp; Pack Breakup
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              {
                                label: "A4 Paper / Loose Sheet",
                                category: "A4 Paper, Sheets & Chart",
                                unit: "ream",
                                size: "75 GSM / 500 Sheets",
                                hsn: "4802",
                                gstRate: "12",
                                gstType: "INCLUSIVE" as ProductGstType,
                                piecesPerPack: "500",
                                looseUnit: "sheet",
                              },
                              {
                                label: "Printed Book (0% GST)",
                                category: "Printed Books & Guides",
                                unit: "book",
                                size: "Paperback",
                                hsn: "4901",
                                gstRate: "0",
                                gstType: "EXEMPT" as ProductGstType,
                                piecesPerPack: "",
                                looseUnit: "pcs",
                              },
                              {
                                label: "Notebook / Register",
                                category: "Notebooks & Registers",
                                unit: "pack",
                                size: "Long Book (172 Pgs)",
                                hsn: "4820",
                                gstRate: "12",
                                gstType: "INCLUSIVE" as ProductGstType,
                                piecesPerPack: "6",
                                looseUnit: "book",
                              },
                              {
                                label: "Pen Box (Pack ↔ Loose)",
                                category: "Pens & Markers",
                                unit: "box",
                                size: "0.7mm",
                                hsn: "9608",
                                gstRate: "18",
                                gstType: "INCLUSIVE" as ProductGstType,
                                piecesPerPack: "10",
                                looseUnit: "pcs",
                              },
                              {
                                label: "Pencil / Eraser Box",
                                category: "Pencils, Erasers & Geometry",
                                unit: "box",
                                size: "Standard",
                                hsn: "9609",
                                gstRate: "12",
                                gstType: "INCLUSIVE" as ProductGstType,
                                piecesPerPack: "10",
                                looseUnit: "pcs",
                              },
                              {
                                label: "Stapler / Pins / Clips",
                                category: "Staplers, Clips & Desk",
                                unit: "pcs",
                                size: "Standard",
                                hsn: "8305",
                                gstRate: "18",
                                gstType: "INCLUSIVE" as ProductGstType,
                                piecesPerPack: "",
                                looseUnit: "pcs",
                              },
                              {
                                label: "Glue / Tape Roll",
                                category: "Files, Folders & Tape",
                                unit: "roll",
                                size: "Standard",
                                hsn: "3919",
                                gstRate: "18",
                                gstType: "INCLUSIVE" as ProductGstType,
                                piecesPerPack: "",
                                looseUnit: "pcs",
                              },
                            ].map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  setForm((f) => {
                                    const sNum = Number(f.sellingPrice) || 0;
                                    const pCount = Number(preset.piecesPerPack) || 0;
                                    return {
                                      ...f,
                                      category: preset.category,
                                      unit: preset.unit,
                                      size: preset.size,
                                      hsnCode: preset.hsn,
                                      gstRate: preset.gstRate,
                                      gstType: preset.gstType,
                                      piecesPerPack: preset.piecesPerPack,
                                      looseUnit: preset.looseUnit,
                                      loosePrice:
                                        pCount > 1 && sNum > 0
                                          ? String(Number((sNum / pCount).toFixed(2)))
                                          : "",
                                    };
                                  });
                                  setHsnAutoHint(
                                    `${preset.label}: HSN ${preset.hsn} -> ${preset.gstRate}% GST`
                                  );
                                }}
                                className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-900 hover:bg-sky-100 cursor-pointer"
                              >
                                + {preset.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="mb-1.5 block text-xs font-bold text-slate-700">
                          Product Name <span className="text-rose-600">*</span>
                        </label>
                        <input
                          required
                          value={form.name}
                          onChange={(e) => {
                            const nextName = e.target.value;
                            setForm((f) => ({ ...f, name: nextName }));
                          }}
                          placeholder={
                            isStationery
                              ? "e.g. A4 Copier Paper Ream, Ball Pen Box, Long Notebook 172 Pgs, Stapler"
                              : isGrocery
                              ? "e.g. Packaged Biscuits, Cooking Oil 1L, Basmati Rice 5kg"
                              : "e.g. Slim Fit Indigo Denim Jeans"
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <div>
                          <div className="mb-1.5 flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-700">
                              Category
                            </label>
                            <button
                              type="button"
                              onClick={() => setAddCatOpen((o) => !o)}
                              className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                              Add Category
                            </button>
                          </div>
                          <select
                            value={form.category}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, category: e.target.value }))
                            }
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-emerald-600"
                          >
                            {allCategoryOptions.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>

                          {addCatOpen && (
                            <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 p-2">
                              <input
                                type="text"
                                value={newCatDraft}
                                onChange={(e) => setNewCatDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleAddCustomCategory();
                                  }
                                }}
                                placeholder="e.g. Organic Oils, Baby Care"
                                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs outline-none focus:border-emerald-600"
                              />
                              <button
                                type="button"
                                disabled={savingCat || !newCatDraft.trim()}
                                onClick={() => void handleAddCustomCategory()}
                                className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                              >
                                {savingCat ? "..." : "Add"}
                              </button>
                            </div>
                          )}

                          {customCategories.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {customCategories.map((cc) => (
                                <span
                                  key={cc}
                                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-700"
                                >
                                  {cc}
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveCustomCategory(cc)}
                                    className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                    title={`Remove custom category "${cc}"`}
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-slate-700">
                            Brand / Make
                          </label>
                          <input
                            value={form.brand}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, brand: e.target.value }))
                            }
                            placeholder={isGrocery ? "e.g. Amul, Tata, Britannia" : catMeta.shortLabel}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div>
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="text-xs font-bold text-slate-700">
                              Billing Unit
                            </label>
                            <button
                              type="button"
                              onClick={() => setAddUnitOpen((v) => !v)}
                              className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                            >
                              {addUnitOpen ? "Close" : "+ Custom Unit"}
                            </button>
                          </div>
                          <select
                            value={form.unit}
                            onChange={(e) => {
                              const nextUnit = e.target.value;
                              if (nextUnit === "__ADD_CUSTOM__") {
                                setAddUnitOpen(true);
                                return;
                              }
                              setForm((f) => ({
                                ...f,
                                unit: nextUnit,
                                allowDecimalQty: isWeightUnit(nextUnit),
                              }));
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium outline-none focus:border-emerald-600"
                          >
                            {Array.from(
                              new Set([
                                ...catMeta.unitPresets,
                                ...(feat.isServiceIndustry
                                  ? ["service", "job", "hr", "night", "session"]
                                  : []),
                                "pcs",
                                "pack",
                                "kg",
                                "box",
                                "tin",
                                "jar",
                                ...customUnits,
                                ...(form.unit ? [form.unit] : []),
                              ])
                            ).map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                            <option value="__ADD_CUSTOM__">+ Add Custom Unit...</option>
                          </select>
                          {addUnitOpen && (
                            <div className="mt-2 flex items-center gap-1.5">
                              <input
                                value={newUnitDraft}
                                onChange={(e) => setNewUnitDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void handleAddCustomUnit();
                                  }
                                }}
                                placeholder="e.g. bottle, crate, can, pouch"
                                className="flex-1 rounded-xl border border-emerald-400 bg-emerald-50/40 px-3 py-1.5 text-xs outline-none focus:border-emerald-600"
                              />
                              <button
                                type="button"
                                disabled={savingUnit || !newUnitDraft.trim()}
                                onClick={() => void handleAddCustomUnit()}
                                className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                              >
                                {savingUnit ? "..." : "Add"}
                              </button>
                            </div>
                          )}
                          {customUnits.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              <span className="text-[10px] font-semibold text-slate-400">
                                Your Units:
                              </span>
                              {customUnits.map((cu) => (
                                <span
                                  key={cu}
                                  className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800"
                                >
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setForm((f) => ({
                                        ...f,
                                        unit: cu,
                                        allowDecimalQty: isWeightUnit(cu),
                                      }))
                                    }
                                    className="cursor-pointer hover:underline"
                                  >
                                    {cu}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleRemoveCustomUnit(cu)}
                                    title={`Remove "${cu}"`}
                                    className="text-rose-500 hover:text-rose-700 cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        {feat.hasLooseWeight && (
                          <div>
                            <label className="mb-1.5 block text-xs font-bold text-slate-700">
                              Pack Size / Net Weight
                            </label>
                            <input
                              value={form.packSize}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, packSize: e.target.value }))
                              }
                              placeholder="e.g. 200g / 1kg / 500ml"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                            />
                          </div>
                        )}

                        {(feat.hasShortcodes || feat.enableTablesKot) && (
                          <div>
                            <label className="mb-1.5 block text-xs font-bold text-slate-700">
                              Quick Shortcode (Fast #Code)
                            </label>
                            <input
                              value={form.shortcode}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, shortcode: e.target.value }))
                              }
                              placeholder="e.g. 101 or PNR (type #101 in billing)"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                            />
                          </div>
                        )}

                        {feat.hasSerialImei && (
                          <div>
                            <label className="mb-1.5 block text-xs font-bold text-slate-700">
                              Serial / IMEI / Warranty Tag
                            </label>
                            <input
                              value={form.batchNo}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, batchNo: e.target.value }))
                              }
                              placeholder="IMEI / Serial / Warranty period"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                            />
                          </div>
                        )}

                        {isCloth && (
                          <>
                            <div>
                              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                                {isStationery ? "Size / Format / Pages" : "Size / Variant"}
                              </label>
                              <div className="flex gap-1.5">
                                <input
                                  value={form.size}
                                  onChange={(e) =>
                                    setForm((f) => ({ ...f, size: e.target.value }))
                                  }
                                  placeholder={catMeta.sizePresets[0] || "Standard"}
                                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                                />
                                <select
                                  value=""
                                  onChange={(e) => {
                                    if (e.target.value)
                                      setForm((f) => ({ ...f, size: e.target.value }));
                                  }}
                                  className="rounded-xl border border-slate-300 bg-slate-50 px-2.5 text-xs outline-none"
                                >
                                  <option value="">Preset</option>
                                  {catMeta.sizePresets.map((s) => (
                                    <option key={s} value={s}>
                                      {s}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                            <div>
                              <label className="mb-1.5 block text-xs font-bold text-slate-700">
                                {isStationery ? "Ink Color / Ruling / Edition" : "Color / Style"}
                              </label>
                              <input
                                value={form.color}
                                onChange={(e) =>
                                  setForm((f) => ({ ...f, color: e.target.value }))
                                }
                                placeholder={
                                  isStationery
                                    ? "e.g. Blue, Single Line, Class 10"
                                    : "Optional"
                                }
                                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                              />
                            </div>
                          </>
                        )}
                      </div>

                      {isHospitality && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-extrabold text-amber-900">
                                Menu Portion / Fixed-Price Thali &amp; Combo Details
                              </p>
                              <p className="text-[11px] text-amber-700">
                                Single plate price ya Fixed Thali combo contents set karein (NO cloth sizes)
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {["Fixed Thali", "Half Plate", "Full Plate", "1 Piece", "Combo Meal", "Single Cup"].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() =>
                                    setForm((f) => ({
                                      ...f,
                                      packSize: preset,
                                      unit: preset.includes("Thali")
                                        ? "thali"
                                        : preset.includes("Combo")
                                        ? "combo"
                                        : preset.includes("Cup")
                                        ? "cup"
                                        : preset.includes("Piece")
                                        ? "pcs"
                                        : "plate",
                                    }))
                                  }
                                  className={`rounded-lg border px-2 py-1 text-[10.5px] font-bold cursor-pointer ${
                                    form.packSize === preset
                                      ? "border-amber-600 bg-amber-600 text-white"
                                      : "border-amber-200 bg-white text-amber-900 hover:bg-amber-100"
                                  }`}
                                >
                                  {preset}
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10px] font-bold text-amber-800">Thali Quick Add:</span>
                            {["4 Chapati", "2 Butter Roti", "2 Sabzi", "Dal Fry", "Jeera Rice", "Papad & Salad", "Sweet", "Chaas"].map((item) => (
                              <button
                                key={item}
                                type="button"
                                onClick={() =>
                                  setForm((f) => ({
                                    ...f,
                                    packSize: f.packSize.trim() && !["Fixed Thali", "Half Plate", "Full Plate", "1 Piece", "Combo Meal", "Single Cup"].includes(f.packSize.trim())
                                      ? f.packSize.includes(item)
                                        ? f.packSize
                                        : `${f.packSize} + ${item}`
                                      : item,
                                  }))
                                }
                                className="rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
                              >
                                + {item}
                              </button>
                            ))}
                          </div>
                          <input
                            value={form.packSize}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, packSize: e.target.value }))
                            }
                            placeholder="e.g. 4 Chapati + Dal Fry + 2 Sabzi + Jeera Rice + Salad or 1 Piece"
                            className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs font-medium outline-none focus:border-amber-500"
                          />
                        </div>
                      )}
                    </div>

                    {/* SECTION 2: Pricing, Profit & Rate Guardrails */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-600 text-[11px] font-extrabold text-white">
                            2
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            Pricing, Margin &amp; Rate Limits
                          </h3>
                        </div>
                        {(() => {
                          const s = Number(form.sellingPrice) || 0;
                          const m = Number(form.mrp) || 0;
                          if (s > 0 && m > s) {
                            const save = m - s;
                            const pct = (save / m) * 100;
                            return (
                              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 tabular-nums">
                                Customer Saves {formatINR(save)} ({pct.toFixed(0)}% OFF MRP)
                              </span>
                            );
                          }
                          return null;
                        })()}
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                        <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/35 p-3">
                          <label className="mb-1 block text-xs font-extrabold text-emerald-950">
                            Selling Price (₹) <span className="text-rose-600">*</span>
                          </label>
                          <input
                            type="number"
                            required
                            min={0}
                            step="0.01"
                            value={form.sellingPrice}
                            onChange={(e) => {
                              const nextSell = e.target.value;
                              setForm((f) => {
                                const pieces = Math.round(Number(f.piecesPerPack));
                                const sNum = Number(nextSell);
                                const shouldSyncLoose =
                                  pieces > 1 &&
                                  Number.isFinite(sNum) &&
                                  sNum >= 0 &&
                                  (!f.loosePrice ||
                                    Number(f.loosePrice) ===
                                      Number(((Number(f.sellingPrice) || 0) / pieces).toFixed(2)));
                                return {
                                  ...f,
                                  sellingPrice: nextSell,
                                  ...(shouldSyncLoose
                                    ? { loosePrice: String(Number((sNum / pieces).toFixed(2))) }
                                    : {}),
                                };
                              });
                            }}
                            placeholder="e.g. 120"
                            className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-base font-extrabold text-slate-900 tabular-nums outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            MRP (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={form.mrp}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, mrp: e.target.value }))
                            }
                            placeholder="e.g. 140"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Cost / Purchase (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={form.costPrice}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, costPrice: e.target.value }))
                            }
                            placeholder="e.g. 95"
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 tabular-nums outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Wholesale / B2B Price (₹){" "}
                            <span className="font-normal text-slate-400">(Optional)</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={form.wholesalePrice}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, wholesalePrice: e.target.value }))
                            }
                            placeholder="Bulk rate — 1-tap apply in POS"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-xs font-bold text-slate-700">
                            Minimum Selling Price (₹){" "}
                            <span className="font-normal text-slate-400">(Optional)</span>
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={form.minSellingPrice}
                            onChange={(e) =>
                              setForm((f) => ({ ...f, minSellingPrice: e.target.value }))
                            }
                            placeholder="Floor price — blocks billing lower"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                          />
                        </div>
                      </div>
                    </div>

                    {/* SECTION 3: HSN & GST Configuration */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-[11px] font-extrabold text-white">
                            3
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            HSN Code &amp; GST Tax
                          </h3>
                        </div>
                        {hsnAutoHint && (
                          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                            {hsnAutoHint}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-slate-700">
                            HSN Code
                          </label>
                          <div className="flex gap-1.5">
                            <input
                              value={form.hsnCode}
                              onChange={(e) => applyHsnAutoGst(e.target.value)}
                              placeholder="e.g. 2106"
                              className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 font-mono text-sm outline-none focus:border-emerald-600"
                            />
                            <select
                              value=""
                              onChange={(e) => {
                                if (e.target.value) applyHsnAutoGst(e.target.value);
                              }}
                              className="max-w-[95px] rounded-xl border border-slate-300 bg-slate-50 px-2 py-2.5 text-xs font-semibold outline-none"
                              title="Pick Indian HSN code to auto-fill GST"
                            >
                              <option value="">List</option>
                              {HSN_GST_DIRECTORY.map((h) => (
                                <option key={h.code} value={h.code}>
                                  {h.code} ({h.gstRate}%) — {h.description}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-slate-700">
                            GST Rate (%)
                          </label>
                          <select
                            value={form.gstRate}
                            onChange={(e) => {
                              const val = e.target.value;
                              setHsnAutoHint(null);
                              setForm((f) => ({
                                ...f,
                                gstRate: val,
                                gstType:
                                  val === "0"
                                    ? "EXEMPT"
                                    : f.gstType === "EXEMPT"
                                    ? "INCLUSIVE"
                                    : f.gstType,
                              }));
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-emerald-600"
                          >
                            <option value="0">0% (Exempt)</option>
                            <option value="3">3% (Precious / Jewellery)</option>
                            <option value="5">5% (Essential / Apparel)</option>
                            <option value="12">12% (Packaged / Dairy)</option>
                            <option value="18">18% (Personal Care / Snacks)</option>
                            <option value="28">28% (Aerated / Luxury)</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1.5 block text-xs font-bold text-slate-700">
                            GST Type
                          </label>
                          <select
                            value={form.gstType}
                            onChange={(e) => {
                              const nextType = e.target.value as ProductGstType;
                              setForm((f) => ({
                                ...f,
                                gstType: nextType,
                                gstRate:
                                  nextType === "EXEMPT"
                                    ? "0"
                                    : f.gstRate === "0"
                                    ? "5"
                                    : f.gstRate,
                              }));
                            }}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-emerald-600"
                          >
                            <option value="INCLUSIVE">Inclusive of GST (MRP)</option>
                            <option value="EXCLUSIVE">Exclusive (+GST extra)</option>
                            <option value="EXEMPT">Exempt / Zero GST (0%)</option>
                          </select>
                        </div>
                      </div>

                      {(() => {
                        const rate = Number(form.sellingPrice) || 0;
                        const gst = form.gstType === "EXEMPT" ? 0 : Number(form.gstRate) || 0;
                        if (rate <= 0) return null;
                        const taxAmt =
                          gst <= 0
                            ? 0
                            : form.gstType === "INCLUSIVE"
                            ? rate - rate / (1 + gst / 100)
                            : rate * (gst / 100);
                        const baseAmt =
                          form.gstType === "INCLUSIVE" ? rate - taxAmt : rate;
                        const finalAmt =
                          form.gstType === "INCLUSIVE" ? rate : rate + taxAmt;
                        return (
                          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50/70 border border-indigo-100 px-3 py-2 text-[11px] font-semibold text-indigo-900 tabular-nums">
                            <Receipt className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
                            <span>
                              Per {form.unit || "unit"} Tax Split: Base {formatINR(baseAmt)} + GST {formatINR(taxAmt)} ({gst}% {form.gstType}) = Final {formatINR(finalAmt)}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  {/* RIGHT COLUMN (5 cols): Photo, Live POS Card Preview, Stock & Pack Breakup */}
                  <div className="space-y-4 lg:col-span-5">
                    {/* SECTION 4: Product Photo */}
                    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-600 text-[11px] font-extrabold text-white">
                            4
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            Product Photo &amp; Live Card
                          </h3>
                        </div>
                        {form.imageUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setForm((f) => ({ ...f, imageUrl: "" }));
                              setManualUrlDraft("");
                              setImageNote(null);
                            }}
                            className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>

                      <div className="flex items-start gap-3.5">
                        <ProductThumb
                          src={form.imageUrl}
                          alt={form.name || "Product"}
                          sizeClass="h-20 w-20 shrink-0"
                          roundedClass="rounded-2xl"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              disabled={imageBusy}
                              onClick={() => void autoFindProductImage()}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60 cursor-pointer"
                            >
                              {imageBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Sparkles className="h-3.5 w-3.5" />
                              )}
                              Auto Find
                            </button>

                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0] ?? null;
                                void handleUploadImageFile(file);
                                e.target.value = "";
                              }}
                            />
                            <button
                              type="button"
                              disabled={imageBusy}
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                            >
                              <Upload className="h-3.5 w-3.5 text-emerald-600" />
                              Choose File
                            </button>
                          </div>

                          <div className="flex gap-1.5">
                            <div className="relative flex-1">
                              <Link2 className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                              <input
                                type="text"
                                value={manualUrlDraft}
                                onChange={(e) => setManualUrlDraft(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    void applyManualImageUrl();
                                  }
                                }}
                                placeholder="Paste Image URL (https://...)"
                                className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-8 pr-2 text-xs outline-none focus:border-emerald-600"
                              />
                            </div>
                            <button
                              type="button"
                              disabled={imageBusy}
                              onClick={() => void applyManualImageUrl()}
                              className="shrink-0 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 cursor-pointer"
                            >
                              Apply
                            </button>
                          </div>
                        </div>
                      </div>

                      {imageCandidates.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                          <span className="text-[11px] font-semibold text-slate-500">
                            Matches:
                          </span>
                          {imageCandidates.slice(0, 4).map((cand, idx) => (
                            <button
                              key={cand}
                              type="button"
                              onClick={() => void applyManualImageUrl(cand)}
                              className={`rounded-xl border p-0.5 cursor-pointer transition ${
                                form.imageUrl === cand
                                  ? "border-emerald-600 ring-2 ring-emerald-200"
                                  : "border-slate-200 hover:border-emerald-400"
                              }`}
                              title={`Use image option ${idx + 1}`}
                            >
                              <ProductThumb
                                src={cand}
                                alt={`Match ${idx + 1}`}
                                sizeClass="h-10 w-10"
                                roundedClass="rounded-lg"
                              />
                            </button>
                          ))}
                        </div>
                      )}

                      {imageNote && (
                        <p className="text-xs font-semibold text-emerald-700">
                          {imageNote}
                        </p>
                      )}

                      {/* Live Mini POS Card Preview */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                        <div className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                          POS Counter Preview
                        </div>
                        <div className="flex items-center justify-between gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2">
                          <div className="min-w-0">
                            <div className="truncate text-xs font-bold text-slate-900">
                              {form.name.trim() || "Product Name Preview"}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {form.category}
                              {form.packSize ? ` · ${form.packSize}` : ""}
                              {Number(form.piecesPerPack) > 1
                                ? ` · 1 ${form.unit} = ${Math.round(Number(form.piecesPerPack))} ${form.looseUnit || "pcs"}`
                                : ""}
                            </div>
                          </div>
                          <div className="shrink-0 text-right">
                            <div className="text-xs font-extrabold text-emerald-700 tabular-nums">
                              {formatINR(Number(form.sellingPrice) || 0)}
                              <span className="font-semibold text-slate-500">
                                /{form.unit || "pcs"}
                              </span>
                            </div>
                            {Number(form.mrp) > (Number(form.sellingPrice) || 0) && (
                              <div className="text-[10px] text-slate-400 line-through tabular-nums">
                                MRP {formatINR(Number(form.mrp) || 0)}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SECTION 5: Stock, Low Alert & Expiry */}
                    {!isHospitality && (
                      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-2xs space-y-3.5">
                        <div className="flex items-center gap-2 border-b border-slate-100 pb-2.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-600 text-[11px] font-extrabold text-white">
                            5
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900">
                            Stock &amp; Expiry Alerts
                          </h3>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1.5 block text-xs font-bold text-slate-700">
                              Opening / Current Stock
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={form.stockQty}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, stockQty: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold outline-none focus:border-emerald-600"
                            />
                          </div>

                          <div>
                            <label className="mb-1.5 block text-xs font-bold text-slate-700">
                              Low Stock Alert At
                            </label>
                            <input
                              type="number"
                              min={0}
                              value={form.lowStockAt}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, lowStockAt: e.target.value }))
                              }
                              placeholder="e.g. 5"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold outline-none focus:border-emerald-600"
                            />
                          </div>
                        </div>

                        {(feat.hasExpiryBatch || isGrocery || form.expiryDate) && (
                          <div>
                            <label className="mb-1.5 block text-xs font-bold text-slate-700">
                              Expiry Date{" "}
                              <span className="font-normal text-slate-400">(Optional)</span>
                            </label>
                            <input
                              type="date"
                              value={form.expiryDate}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, expiryDate: e.target.value }))
                              }
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600"
                            />
                          </div>
                        )}

                        {feat.hasLooseWeight && (
                          <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 cursor-pointer text-xs font-semibold text-slate-700 hover:bg-slate-100/70">
                            <input
                              type="checkbox"
                              checked={form.allowDecimalQty}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  allowDecimalQty: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 rounded accent-emerald-600"
                            />
                            Allow Decimal / Loose Weight Qty (e.g., 0.25 kg, 0.5 kg)
                          </label>
                        )}
                      </div>
                    )}

                    {/* SECTION 6: Multi-Pack / Box to Single Loose Piece Breakup */}
                    {!isHospitality && (
                      <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/60 via-white to-sky-50/40 p-4 sm:p-5 shadow-2xs space-y-3.5">
                        <div className="flex items-start justify-between gap-2 border-b border-indigo-100 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-indigo-700 text-[11px] font-extrabold text-white">
                              6
                            </span>
                            <div>
                              <h3 className="text-sm font-extrabold text-indigo-950">
                                Pack ↔ Loose Piece Breakup
                              </h3>
                              <p className="text-[11px] text-slate-600">
                                Sell full {form.unit || "pack"} or individual loose units from one stock
                              </p>
                            </div>
                          </div>
                          {Number(form.piecesPerPack) > 1 && (
                            <span className="shrink-0 rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-extrabold text-indigo-800">
                              1 {form.unit || "pack"} = {Math.round(Number(form.piecesPerPack))} {form.looseUnit || "pcs"}
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Pieces per {form.unit || "Pack"}
                            </label>
                            <input
                              type="number"
                              min={0}
                              step={1}
                              value={form.piecesPerPack}
                              onChange={(e) => {
                                const val = e.target.value;
                                const count = Math.round(Number(val));
                                const sellNum = Number(form.sellingPrice) || 0;
                                setForm((f) => ({
                                  ...f,
                                  piecesPerPack: val,
                                  ...(count > 1 && sellNum > 0
                                    ? {
                                        loosePrice: String(
                                          Number((sellNum / count).toFixed(2))
                                        ),
                                      }
                                    : {}),
                                }));
                              }}
                              placeholder="e.g. 4, 6, 12"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Single Unit Label
                            </label>
                            <input
                              value={form.looseUnit}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, looseUnit: e.target.value }))
                              }
                              placeholder="pcs / unit / strip"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Single Unit Price (₹)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={form.loosePrice}
                              onChange={(e) =>
                                setForm((f) => ({ ...f, loosePrice: e.target.value }))
                              }
                              placeholder="Auto / Manual"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold outline-none focus:border-indigo-500"
                            />
                          </div>

                          <div>
                            <label className="mb-1 block text-xs font-bold text-slate-700">
                              Single Unit Barcode
                            </label>
                            <div className="flex gap-1">
                              <input
                                value={form.looseBarcode}
                                onChange={(e) =>
                                  setForm((f) => ({ ...f, looseBarcode: e.target.value }))
                                }
                                placeholder="Scan or Gen"
                                className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs outline-none focus:border-indigo-500"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setForm((f) => ({
                                    ...f,
                                    looseBarcode: generateBarcodeValue("891"),
                                  }))
                                }
                                className="shrink-0 rounded-xl border border-indigo-300 bg-indigo-100 px-2.5 py-2 text-[11px] font-bold text-indigo-800 hover:bg-indigo-200 cursor-pointer"
                                title="Generate single-piece barcode"
                              >
                                Gen
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {feat.enableRecipes && (
                      <label className="flex items-center gap-2.5 rounded-2xl border border-teal-200 bg-teal-50/60 px-4 py-3 cursor-pointer text-xs font-semibold text-slate-800">
                        <input
                          type="checkbox"
                          checked={form.isRawMaterial}
                          onChange={(e) =>
                            setForm((f) => ({
                              ...f,
                              isRawMaterial: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded accent-teal-600"
                        />
                        Raw Material / Consumable Ingredient (for Recipe / BOM auto-deduction)
                      </label>
                    )}
                  </div>
                </div>
              </div>

              {/* Sticky Action Footer */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3.5 sm:px-6">
                <div className="text-xs text-slate-500">
                  {Number(form.minSellingPrice) > 0 &&
                  Number(form.sellingPrice) > 0 &&
                  Number(form.minSellingPrice) > Number(form.sellingPrice) ? (
                    <span className="font-bold text-rose-600">
                      Warning: Minimum Selling Price cannot exceed Selling Price.
                    </span>
                  ) : (
                    <span>
                      Unit: <strong className="text-slate-700">{form.unit || "pcs"}</strong> · GST:{" "}
                      <strong className="text-slate-700">
                        {form.gstType === "EXEMPT" ? "0% Exempt" : `${form.gstRate}% ${form.gstType}`}
                      </strong>
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 cursor-pointer"
                  >
                    {saving
                      ? "Saving..."
                      : editingProduct
                      ? "Update Product"
                      : "Save Product"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Camera Scanner for Inventory Add */}
      <MobileScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        continuousDefault={false}
        onScan={(code) => {
          lookupBarcodeIntoForm(code);
        }}
      />

      {/* Barcode Tag Printer */}
      <BarcodeTagModal
        product={tagProduct}
        bulkProducts={bulkTagProducts ?? undefined}
        store={store}
        onClose={() => {
          setTagProduct(null);
          setBulkTagProducts(null);
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Product from Catalog?"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.name}" from active catalog? Existing historical bills remain intact.`
            : ""
        }
        confirmLabel="Remove Product"
        busy={deletingProduct}
        onCancel={() => {
          if (!deletingProduct) setDeleteTarget(null);
        }}
        onConfirm={confirmDeleteProduct}
      />
    </div>
  );
}
