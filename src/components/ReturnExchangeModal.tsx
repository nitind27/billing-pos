"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import type {
  InvoiceDTO,
  ProductDTO,
  ReturnExchangeDTO,
  ReturnLineItemDTO,
  StoreDTO,
} from "@/types/pos";
import { formatDateTime, formatINR } from "@/lib/format";
import { generateClientOpId } from "@/lib/offline-store";
import { playScanBeep } from "@/lib/sound";
import { MobileScannerModal } from "@/components/MobileScannerModal";
import { ProductThumb } from "@/components/ProductThumb";
import { useOfflineSync } from "@/components/OfflineSyncProvider";

interface ReturnExchangeModalProps {
  open: boolean;
  store: StoreDTO;
  initialInvoice?: InvoiceDTO | null;
  allProducts?: ProductDTO[];
  onCompleted?: (
    ret: ReturnExchangeDTO,
    updatedProducts: ProductDTO[]
  ) => void;
  onClose: () => void;
}

const REASONS = [
  "Size / Fit Exchange",
  "Customer Returned",
  "Defective / Damaged",
  "Wrong Item",
  "Quality / Expiry Issue",
];

function parseBillQrOrNo(raw: string): { invoiceNo?: string; barcode?: string } {
  const clean = raw.trim();
  if (!clean) return {};
  if (clean.startsWith("{")) {
    try {
      const obj = JSON.parse(clean) as Record<string, unknown>;
      if (obj.inv) return { invoiceNo: String(obj.inv).trim() };
    } catch {
      // Not valid JSON
    }
  }
  if (/^[a-zA-Z]+-\d+$/.test(clean) || /^OFF-\d+$/i.test(clean)) {
    return { invoiceNo: clean.toUpperCase() };
  }
  return { invoiceNo: clean, barcode: clean };
}

function findInvoiceItemByCode(inv: InvoiceDTO, code: string) {
  const clean = code.trim().toLowerCase();
  if (!clean) return undefined;
  return (
    inv.items.find((it) => (it.barcode ?? "").toLowerCase() === clean) ??
    inv.items.find((it) => it.productName.toLowerCase() === clean)
  );
}

function itemKey(it: { productId: string | null; productName: string }) {
  return it.productId || it.productName;
}

export function ReturnExchangeModal(props: ReturnExchangeModalProps) {
  if (!props.open) return null;
  return (
    <ReturnExchangeModalInner
      key={props.initialInvoice?.id ?? "blank"}
      {...props}
    />
  );
}

function ReturnExchangeModalInner({
  store,
  initialInvoice = null,
  allProducts = [],
  onCompleted,
  onClose,
}: ReturnExchangeModalProps) {
  const offlineSync = useOfflineSync();

  const [lookupInput, setLookupInput] = useState(
    initialInvoice?.invoiceNo ?? ""
  );
  const [searching, setSearching] = useState(false);
  const [candidateInvoices, setCandidateInvoices] = useState<InvoiceDTO[]>([]);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceDTO | null>(
    initialInvoice
  );

  // Selected return qtys keyed by productId || productName
  const [returnQtyMap, setReturnQtyMap] = useState<Record<string, number>>({});
  const [existingReturns, setExistingReturns] = useState<ReturnExchangeDTO[]>([]);

  // Replacement / Exchange items
  const [exchangeSearch, setExchangeSearch] = useState("");
  const [exchangeCart, setExchangeCart] = useState<
    Array<{ product: ProductDTO; qty: number }>
  >([]);

  const [reason, setReason] = useState(REASONS[0]);
  const [settlementMode, setSettlementMode] = useState<
    "CASH" | "UPI" | "CARD" | "CREDIT"
  >("CASH");

  const [scannerTarget, setScannerTarget] = useState<
    "FIND_BILL" | "MARK_RETURN" | "ADD_EXCHANGE" | null
  >(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedReturn, setCompletedReturn] =
    useState<ReturnExchangeDTO | null>(null);
  /** Item barcode scanned while picking between several bills that contain it. */
  const [pendingScanCode, setPendingScanCode] = useState<string | null>(null);
  const [lastMarkedKey, setLastMarkedKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (typeof navigator !== "undefined" && navigator.onLine) {
      fetch("/api/pos/returns")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!cancelled && Array.isArray(data?.returns)) {
            setExistingReturns(data.returns);
          }
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, []);

  const catalogPool = useMemo(() => {
    const map = new Map<string, ProductDTO>();
    for (const p of offlineSync?.snapshot?.products ?? []) map.set(p.id, p);
    for (const p of allProducts) if (!map.has(p.id)) map.set(p.id, p);
    return Array.from(map.values());
  }, [offlineSync?.snapshot?.products, allProducts]);

  const allReturns = useMemo(() => {
    const seenIds = new Set<string>();
    const list: ReturnExchangeDTO[] = [];
    for (const ret of [...(offlineSync?.snapshot?.returns ?? []), ...existingReturns]) {
      if (seenIds.has(ret.id)) continue;
      seenIds.add(ret.id);
      list.push(ret);
    }
    return list;
  }, [existingReturns, offlineSync?.snapshot?.returns]);

  const returnedMapFor = useCallback(
    (inv: InvoiceDTO) => {
      const map = new Map<string, number>();
      for (const ret of allReturns) {
        if (ret.originalInvoiceId !== inv.id && ret.originalInvoiceNo !== inv.invoiceNo) {
          continue;
        }
        for (const item of ret.returnedItems) {
          const key = itemKey(item);
          map.set(key, Number(((map.get(key) ?? 0) + item.qty).toFixed(3)));
        }
      }
      return map;
    },
    [allReturns]
  );

  const previouslyReturnedMap = useMemo(
    () => (selectedInvoice ? returnedMapFor(selectedInvoice) : new Map<string, number>()),
    [selectedInvoice, returnedMapFor]
  );

  /** Opens a bill; if it came from an item scan, that item is pre-added to the return list (not returned yet). */
  const selectInvoice = useCallback(
    (inv: InvoiceDTO, scannedCode?: string | null) => {
      setSelectedInvoice(inv);
      setCandidateInvoices([]);
      setPendingScanCode(null);
      setLastMarkedKey(null);
      setReturnQtyMap({});
      if (!scannedCode) return;
      const item = findInvoiceItemByCode(inv, scannedCode);
      if (!item) return;
      const key = itemKey(item);
      const maxRet = Math.max(
        0,
        Number((item.qty - (returnedMapFor(inv).get(key) ?? 0)).toFixed(3))
      );
      if (maxRet <= 0) {
        playScanBeep("warn");
        setError(`${item.productName} is bill #${inv.invoiceNo} se pehle hi poora return ho chuka hai.`);
        return;
      }
      playScanBeep("success");
      setError(null);
      setReturnQtyMap({ [key]: Math.min(1, maxRet) });
      setLastMarkedKey(key);
      setLookupInput("");
    },
    [returnedMapFor]
  );

  /** Picks the bill from search results; an item-barcode match also pre-fills the return list. */
  const applyBillMatches = useCallback(
    (list: InvoiceDTO[], query: string) => {
      const parsed = parseBillQrOrNo(query);
      const billNo = (parsed.invoiceNo ?? "").replace(/^#/, "").toLowerCase();
      const exact = billNo
        ? list.find((inv) => inv.invoiceNo.toLowerCase() === billNo)
        : undefined;
      if (exact) {
        playScanBeep("success");
        selectInvoice(exact);
        return;
      }
      const code = parsed.barcode;
      const byItem = code ? list.filter((inv) => findInvoiceItemByCode(inv, code)) : [];
      if (byItem.length === 1) {
        selectInvoice(byItem[0], code);
        return;
      }
      if (byItem.length > 1) {
        setSelectedInvoice(null);
        setReturnQtyMap({});
        setCandidateInvoices(byItem.slice(0, 12));
        setPendingScanCode(code ?? null);
        return;
      }
      if (list.length === 1) {
        playScanBeep("success");
        selectInvoice(list[0]);
        return;
      }
      if (list.length > 1) {
        setSelectedInvoice(null);
        setReturnQtyMap({});
        setCandidateInvoices(list.slice(0, 12));
        setPendingScanCode(null);
        return;
      }
      playScanBeep("warn");
      setCandidateInvoices([]);
      setError(`"${query}" se koi bill nahi mila (bill no, phone ya item barcode check karein).`);
    },
    [selectInvoice]
  );

  const searchBillOffline = useCallback(
    (query: string) => {
      const parsed = parseBillQrOrNo(query);
      const qLower = (parsed.invoiceNo || query).trim().toLowerCase();
      const invPool = offlineSync?.snapshot?.invoices ?? [];
      const matches = invPool.filter(
        (inv) =>
          inv.status === "PAID" &&
          (inv.invoiceNo.toLowerCase().includes(qLower) ||
            inv.customerName.toLowerCase().includes(qLower) ||
            (inv.customerPhone ?? "").toLowerCase().includes(qLower) ||
            (parsed.barcode && findInvoiceItemByCode(inv, parsed.barcode)))
      );
      applyBillMatches(matches, query);
    },
    [offlineSync?.snapshot?.invoices, applyBillMatches]
  );

  const incrementReturnByBarcode = useCallback(
    (code: string) => {
      if (!selectedInvoice) return;
      const match = findInvoiceItemByCode(selectedInvoice, code);
      if (!match) {
        playScanBeep("warn");
        setError(`Scanned barcode (${code}) bill #${selectedInvoice.invoiceNo} mein nahi hai.`);
        return;
      }
      const key = itemKey(match);
      const prevRet = previouslyReturnedMap.get(key) ?? 0;
      const maxReturnable = Math.max(0, Number((match.qty - prevRet).toFixed(3)));
      const cur = returnQtyMap[key] ?? 0;
      if (cur >= maxReturnable) {
        playScanBeep("warn");
        setError(`${match.productName} ki max return qty ${maxReturnable} hai.`);
        return;
      }
      playScanBeep("success");
      setError(null);
      const next = Number(Math.min(maxReturnable, cur + 1).toFixed(3));
      setReturnQtyMap((prev) => ({ ...prev, [key]: next }));
      setLastMarkedKey(key);
    },
    [selectedInvoice, previouslyReturnedMap, returnQtyMap]
  );

  const handleFindBill = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) return;
      setError(null);
      // Scanning another item of the open bill just adds it to the return list.
      if (selectedInvoice && findInvoiceItemByCode(selectedInvoice, q)) {
        incrementReturnByBarcode(q);
        setLookupInput("");
        return;
      }
      setSearching(true);
      const parsed = parseBillQrOrNo(q);

      try {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          searchBillOffline(q);
          return;
        }
        const params = new URLSearchParams();
        if (parsed.invoiceNo) params.set("invoiceNo", parsed.invoiceNo);
        if (parsed.barcode) params.set("barcode", parsed.barcode);
        const res = await fetch(`/api/pos/returns?${params.toString()}`);
        if (!res.ok) {
          searchBillOffline(q);
          return;
        }
        const data = await res.json();
        const list = Array.isArray(data.matchedInvoices)
          ? (data.matchedInvoices as InvoiceDTO[]).filter(
              (i) => i.status === "PAID"
            )
          : [];
        if (list.length > 0) {
          applyBillMatches(list, q);
        } else {
          // Also check offline bills (e.g. OFF-...) not yet synced
          searchBillOffline(q);
        }
      } catch {
        searchBillOffline(q);
      } finally {
        setSearching(false);
      }
    },
    [searchBillOffline, applyBillMatches, selectedInvoice, incrementReturnByBarcode]
  );

  const addExchangeProduct = useCallback(
    (product: ProductDTO) => {
      const available = Number(product.stockQty) || 0;
      if (available <= 0) {
        playScanBeep("warn");
        setError(`${product.name} is out of stock (0 ${product.unit}).`);
        return;
      }
      setError(null);
      setExchangeCart((prev) => {
        const idx = prev.findIndex((c) => c.product.id === product.id);
        if (idx >= 0) {
          const step = product.allowDecimalQty ? 0.5 : 1;
          const next = Number((prev[idx].qty + step).toFixed(3));
          if (next > available) {
            playScanBeep("warn");
            setError(`Only ${available} ${product.unit} available for ${product.name}.`);
            return prev;
          }
          playScanBeep("success");
          const copy = [...prev];
          copy[idx] = { ...copy[idx], qty: next };
          return copy;
        }
        playScanBeep("success");
        return [...prev, { product, qty: 1 }];
      });
    },
    []
  );

  const addExchangeByBarcode = useCallback(
    (code: string) => {
      const clean = code.trim().toLowerCase();
      const prod = catalogPool.find(
        (p) => p.barcode.toLowerCase() === clean || p.sku.toLowerCase() === clean
      );
      if (!prod) {
        playScanBeep("warn");
        setError(`Barcode (${code}) not found in store inventory.`);
        return;
      }
      addExchangeProduct(prod);
    },
    [catalogPool, addExchangeProduct]
  );

  const exchangeSuggestions = useMemo(() => {
    const q = exchangeSearch.trim().toLowerCase();
    if (!q) return catalogPool.slice(0, 8);
    return catalogPool
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.barcode.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [catalogPool, exchangeSearch]);

  const { returnTotal, exchangeTotal, netAmount, selectedReturnLines } = useMemo(() => {
    if (!selectedInvoice) {
      return {
        returnTotal: 0,
        exchangeTotal: 0,
        netAmount: 0,
        selectedReturnLines: [] as Array<{
          productId: string | null;
          productName: string;
          barcode: string | null;
          unit: string;
          qty: number;
          unitPrice: number;
          lineTotal: number;
        }>,
      };
    }

    const totalLinesRaw = selectedInvoice.items.reduce(
      (s, it) => s + it.lineTotal,
      0
    );
    const billDisc = Math.max(0, Number(selectedInvoice.discountAmount) || 0);
    const ratio =
      billDisc > 0 && totalLinesRaw > 0
        ? Math.max(0, Math.min(1, (totalLinesRaw - billDisc) / totalLinesRaw))
        : 1;

    const rLines: ReturnLineItemDTO[] = [];
    let rSum = 0;
    for (const it of selectedInvoice.items) {
      const key = it.productId || it.productName;
      const qty = returnQtyMap[key] ?? 0;
      if (qty <= 0) continue;
      const perUnit = Number(
        ((it.lineTotal / Math.max(0.001, it.qty)) * ratio).toFixed(2)
      );
      const lineCredit = Number((perUnit * qty).toFixed(2));
      rSum += lineCredit;
      rLines.push({
        productId: it.productId,
        productName: it.productName,
        barcode: it.barcode,
        unit: it.unit,
        qty,
        unitPrice: perUnit,
        lineTotal: lineCredit,
      });
    }
    const rTotal = Math.round(rSum);

    let eSum = 0;
    for (const ex of exchangeCart) {
      const rate = store.gstEnabled ? ex.product.gstRate : 0;
      const raw = ex.product.sellingPrice * ex.qty;
      const total = rate > 0 && !store.taxInclusive ? raw * (1 + rate / 100) : raw;
      eSum += total;
    }
    const eTotal = Math.round(eSum);

    return {
      returnTotal: rTotal,
      exchangeTotal: eTotal,
      netAmount: eTotal - rTotal,
      selectedReturnLines: rLines,
    };
  }, [selectedInvoice, returnQtyMap, exchangeCart, store]);

  async function handleConfirmReturnExchange() {
    if (!selectedInvoice || selectedReturnLines.length === 0 || submitting) return;
    setError(null);
    setSubmitting(true);

    const reqPayload = {
      originalInvoiceId: selectedInvoice.id,
      originalInvoiceNo: selectedInvoice.invoiceNo,
      returnedItems: selectedReturnLines.map((l) => ({
        productId: l.productId,
        productName: l.productName,
        barcode: l.barcode,
        qty: l.qty,
      })),
      exchangedItems: exchangeCart.map((ex) => ({
        productId: ex.product.id,
        qty: ex.qty,
      })),
      settlementMode: netAmount === 0 ? "NONE" : settlementMode,
      reason,
    };

    const saveOfflineReturn = () => {
      const type: "RETURN" | "EXCHANGE" =
        exchangeCart.length > 0 ? "EXCHANGE" : "RETURN";
      const prefix = type === "EXCHANGE" ? "EXC-OFF" : "RET-OFF";
      const returnNo = `${prefix}-${String(Date.now()).slice(-4)}`;
      const localRecord: ReturnExchangeDTO = {
        id: generateClientOpId("offline_ret"),
        storeId: store.id,
        returnNo,
        type,
        originalInvoiceId: selectedInvoice.id,
        originalInvoiceNo: selectedInvoice.invoiceNo,
        customerId: null,
        customerName: selectedInvoice.customerName,
        customerPhone: selectedInvoice.customerPhone,
        returnedItems: selectedReturnLines,
        exchangedItems: exchangeCart.map((ex) => ({
          productId: ex.product.id,
          productName: ex.product.name,
          barcode: ex.product.barcode,
          unit: ex.product.unit,
          qty: ex.qty,
          unitPrice: ex.product.sellingPrice,
          lineTotal: Number((ex.product.sellingPrice * ex.qty).toFixed(2)),
        })),
        returnTotal,
        exchangeTotal,
        netAmount,
        settlementMode: netAmount === 0 ? "NONE" : settlementMode,
        reason,
        cashierName: store.ownerName,
        createdAt: new Date().toISOString(),
      };

      const deltaByPid = new Map<string, number>();
      for (const r of selectedReturnLines) {
        if (r.productId) {
          deltaByPid.set(r.productId, (deltaByPid.get(r.productId) ?? 0) + r.qty);
        }
      }
      for (const e of exchangeCart) {
        deltaByPid.set(
          e.product.id,
          (deltaByPid.get(e.product.id) ?? 0) - e.qty
        );
      }

      const updatedList: ProductDTO[] = [];
      offlineSync?.updateCachedProducts((prev) =>
        prev.map((p) => {
          const d = deltaByPid.get(p.id);
          if (!d) return p;
          const next = {
            ...p,
            stockQty: Math.max(0, Number((p.stockQty + d).toFixed(3))),
          };
          updatedList.push(next);
          return next;
        })
      );
      offlineSync?.prependCachedReturn(localRecord);
      offlineSync?.enqueueOp({
        type: "RETURN_EXCHANGE",
        label: `${type} #${returnNo} • ${formatINR(Math.abs(netAmount))}`,
        payload: reqPayload,
      });

      setCompletedReturn(localRecord);
      onCompleted?.(localRecord, updatedList);
    };

    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        saveOfflineReturn();
        return;
      }
      const res = await fetch("/api/pos/returns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(reqPayload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to process return/exchange.");
        return;
      }
      const rec = data.returnRecord as ReturnExchangeDTO;
      const updatedProds = Array.isArray(data.updatedProducts)
        ? (data.updatedProducts as ProductDTO[])
        : [];
      if (updatedProds.length > 0) {
        const uMap = new Map(updatedProds.map((p) => [p.id, p]));
        offlineSync?.updateCachedProducts((prev) =>
          prev.map((p) => uMap.get(p.id) ?? p)
        );
      }
      offlineSync?.prependCachedReturn(rec);
      setCompletedReturn(rec);
      onCompleted?.(rec, updatedProds);
    } catch {
      saveOfflineReturn();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-900 px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <ArrowLeftRight className="h-5 w-5 text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold">
                Product Return &amp; Exchange Desk (With Scan)
              </h3>
              <p className="text-[11px] text-slate-300">
                Item barcode / bill QR scan karein — item return list mein aayega, Confirm dabane par hi return hoga
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Completed Return / Exchange Credit Note Receipt */}
        {completedReturn ? (
          <div className="flex-1 overflow-y-auto bg-slate-100 p-5">
            <div className="no-print mx-auto mb-3 flex max-w-md items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                {completedReturn.type === "EXCHANGE"
                  ? "Exchange completed & stock updated ✓"
                  : "Return recorded & stock restored ✓"}
              </span>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-white hover:bg-emerald-700 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Slip
              </button>
            </div>

            <div
              id="printable-area"
              className="mx-auto max-w-[340px] rounded-xl border border-slate-300 bg-white p-4 font-mono text-[11px] text-slate-900 shadow-sm"
            >
              <div className="border-b border-dashed border-slate-300 pb-2 text-center">
                <div className="text-sm font-extrabold uppercase">
                  {store.name}
                </div>
                <div className="mt-0.5 font-bold uppercase">
                  {completedReturn.type === "EXCHANGE"
                    ? "EXCHANGE NOTE"
                    : "SALES RETURN / CREDIT NOTE"}
                </div>
                <div>Slip No: {completedReturn.returnNo}</div>
                <div>Orig Bill: #{completedReturn.originalInvoiceNo}</div>
                <div>{formatDateTime(completedReturn.createdAt)}</div>
              </div>

              <div className="border-b border-dashed border-slate-300 py-2">
                <div className="font-bold">RETURNED ITEMS (Stock Restored):</div>
                {completedReturn.returnedItems.map((it, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {it.productName} ×{it.qty}
                    </span>
                    <span>-{formatINR(it.lineTotal)}</span>
                  </div>
                ))}
              </div>

              {completedReturn.exchangedItems.length > 0 && (
                <div className="border-b border-dashed border-slate-300 py-2">
                  <div className="font-bold">NEW EXCHANGED ITEMS:</div>
                  {completedReturn.exchangedItems.map((it, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>
                        {it.productName} ×{it.qty}
                      </span>
                      <span>+{formatINR(it.lineTotal)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1 py-2">
                <div className="flex justify-between">
                  <span>Return Credit:</span>
                  <span>{formatINR(completedReturn.returnTotal)}</span>
                </div>
                {completedReturn.exchangeTotal > 0 && (
                  <div className="flex justify-between">
                    <span>Exchange Value:</span>
                    <span>{formatINR(completedReturn.exchangeTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-slate-300 pt-1 text-xs font-extrabold">
                  <span>
                    {completedReturn.netAmount > 0
                      ? "CUSTOMER PAID:"
                      : completedReturn.netAmount < 0
                      ? "REFUND / CREDIT:"
                      : "EVEN SWAP:"}
                  </span>
                  <span>
                    {formatINR(Math.abs(completedReturn.netAmount))} (
                    {completedReturn.settlementMode})
                  </span>
                </div>
                {completedReturn.reason && (
                  <div className="pt-1 text-[10px] text-slate-600">
                    Reason: {completedReturn.reason}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700">
                {error}
              </div>
            )}

            {/* Step 1: Lookup Original Invoice */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[210px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleFindBill(lookupInput);
                      }
                    }}
                    autoFocus
                    placeholder="Item barcode scan karein, ya Bill No / Phone / Receipt QR..."
                    className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 outline-none focus:border-emerald-600"
                  />
                </div>
                <button
                  type="button"
                  disabled={searching}
                  onClick={() => handleFindBill(lookupInput)}
                  className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
                >
                  {searching ? "Finding..." : "Find Bill"}
                </button>
                <button
                  type="button"
                  onClick={() => setScannerTarget("FIND_BILL")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Camera className="h-4 w-4 text-emerald-400" />
                  Scan Bill QR / Item
                </button>
              </div>

              {candidateInvoices.length > 0 && (
                <div className="space-y-1.5">
                  {pendingScanCode && (
                    <div className="text-[11px] font-bold text-slate-700">
                      Scanned item ({pendingScanCode}) {candidateInvoices.length} bills mein
                      hai — customer ka bill chuniye:
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {candidateInvoices.map((inv) => {
                      const scannedItem = pendingScanCode
                        ? findInvoiceItemByCode(inv, pendingScanCode)
                        : undefined;
                      return (
                        <button
                          key={inv.id}
                          type="button"
                          onClick={() => selectInvoice(inv, pendingScanCode)}
                          className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-emerald-500 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-slate-900">
                              #{inv.invoiceNo}
                            </div>
                            <div className="truncate text-[11px] text-slate-500">
                              {inv.customerName}
                              {inv.customerPhone ? ` · ${inv.customerPhone}` : ""} ·{" "}
                              {formatDateTime(inv.createdAt)}
                            </div>
                            {scannedItem && (
                              <div className="truncate text-[11px] font-semibold text-rose-700">
                                {scannedItem.productName} ×{scannedItem.qty} ·{" "}
                                {formatINR(scannedItem.unitPrice)}
                              </div>
                            )}
                          </div>
                          <div className="shrink-0 text-right font-bold text-emerald-700">
                            {formatINR(inv.grandTotal)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {selectedInvoice && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {/* Left: Items to Return */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                        <RotateCcw className="h-3.5 w-3.5 text-rose-600" />
                        1. Select Items to Return (#{selectedInvoice.invoiceNo})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {selectedInvoice.customerName}
                        {selectedInvoice.customerPhone
                          ? ` · ${selectedInvoice.customerPhone}`
                          : ""}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannerTarget("MARK_RETURN")}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5 text-emerald-600" />
                      Scan Return Item
                    </button>
                  </div>

                  {selectedReturnLines.length > 0 ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-900">
                      <span className="font-extrabold">
                        Return list: {selectedReturnLines.length} item
                        {selectedReturnLines.length > 1 ? "s" : ""} ·{" "}
                        {formatINR(returnTotal)}
                      </span>{" "}
                      — abhi sirf list hai, neeche Confirm dabane par hi return hoga.
                    </div>
                  ) : (
                    <div className="rounded-lg border border-dashed border-slate-300 px-2.5 py-1.5 text-[11px] text-slate-500">
                      Item ka barcode scan karein (ya + dabayein) — woh return list mein aa
                      jayega.
                    </div>
                  )}

                  <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                    {[...selectedInvoice.items]
                      .sort(
                        (a, b) =>
                          Number((returnQtyMap[itemKey(b)] ?? 0) > 0) -
                          Number((returnQtyMap[itemKey(a)] ?? 0) > 0)
                      )
                      .map((item, idx) => {
                      const key = itemKey(item);
                      const prevRet = previouslyReturnedMap.get(key) ?? 0;
                      const maxRet = Math.max(
                        0,
                        Number((item.qty - prevRet).toFixed(3))
                      );
                      const selQty = returnQtyMap[key] ?? 0;
                      return (
                        <div
                          key={item.id || idx}
                          className={`flex items-center justify-between gap-2 px-1.5 py-2 text-xs ${
                            selQty > 0 ? "bg-rose-50" : ""
                          } ${lastMarkedKey === key ? "ring-2 ring-inset ring-rose-300" : ""}`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-bold text-slate-900">
                              {selQty > 0 && (
                                <span className="mr-1 rounded bg-rose-600 px-1 py-0.5 text-[9px] font-extrabold text-white">
                                  RETURN ×{selQty}
                                </span>
                              )}
                              {item.productName}
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Billed: {item.qty} {item.unit}
                              {item.barcode ? ` · ${item.barcode}` : ""}
                              {prevRet > 0 ? ` (${prevRet} prev returned)` : ""} ·{" "}
                              <span className="font-semibold text-emerald-700">
                                Return Rate: {formatINR(
                                  Number(
                                    (
                                      (item.lineTotal / Math.max(0.001, item.qty)) *
                                      (selectedInvoice.discountAmount > 0
                                        ? Math.max(
                                            0,
                                            Math.min(
                                              1,
                                              (selectedInvoice.items.reduce((s, x) => s + x.lineTotal, 0) -
                                                selectedInvoice.discountAmount) /
                                                Math.max(
                                                  0.01,
                                                  selectedInvoice.items.reduce((s, x) => s + x.lineTotal, 0)
                                                )
                                            )
                                          )
                                        : 1)
                                    ).toFixed(2)
                                  )
                                )}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={selQty <= 0}
                              onClick={() =>
                                setReturnQtyMap((prev) => ({
                                  ...prev,
                                  [key]: Math.max(0, selQty - 1),
                                }))
                              }
                              className="rounded border border-slate-200 p-1 text-slate-600 disabled:opacity-35 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-7 text-center font-bold tabular-nums">
                              {selQty}
                            </span>
                            <button
                              type="button"
                              disabled={selQty >= maxRet}
                              onClick={() =>
                                setReturnQtyMap((prev) => ({
                                  ...prev,
                                  [key]: Math.min(maxRet, selQty + 1),
                                }))
                              }
                              className="rounded border border-slate-200 p-1 text-slate-600 disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right: Optional Exchange Replacement Items */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900">
                      <ArrowLeftRight className="h-3.5 w-3.5 text-indigo-600" />
                      2. Replacement Items (Optional for Exchange)
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannerTarget("ADD_EXCHANGE")}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5 text-emerald-400" />
                      Scan New Item
                    </button>
                  </div>

                  <input
                    type="text"
                    value={exchangeSearch}
                    onChange={(e) => setExchangeSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && exchangeSearch.trim()) {
                        e.preventDefault();
                        addExchangeByBarcode(exchangeSearch);
                        setExchangeSearch("");
                      }
                    }}
                    placeholder="Scan barcode or search replacement item in store..."
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs outline-none focus:border-emerald-600"
                  />

                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {exchangeSuggestions.map((p) => {
                      const out = p.stockQty <= 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={out}
                          onClick={() => addExchangeProduct(p)}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-800 hover:border-emerald-500 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {p.name} ({formatINR(p.sellingPrice)} ·{" "}
                          {out ? "Out" : `${p.stockQty}`})
                        </button>
                      );
                    })}
                  </div>

                  {exchangeCart.length > 0 && (
                    <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2">
                      {exchangeCart.map((ex) => (
                        <div
                          key={ex.product.id}
                          className="flex items-center justify-between gap-2 py-1.5 text-xs"
                        >
                          <ProductThumb
                            src={ex.product.imageUrl}
                            alt={ex.product.name}
                            sizeClass="h-7 w-7"
                            roundedClass="rounded-md"
                          />
                          <div className="min-w-0 flex-1 truncate font-bold">
                            {ex.product.name} ({formatINR(ex.product.sellingPrice)})
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExchangeCart((prev) =>
                                  prev
                                    .map((c) =>
                                      c.product.id === ex.product.id
                                        ? { ...c, qty: c.qty - 1 }
                                        : c
                                    )
                                    .filter((c) => c.qty > 0)
                                )
                              }
                              className="rounded border border-slate-200 p-1 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-6 text-center font-bold">
                              {ex.qty}
                            </span>
                            <button
                              type="button"
                              disabled={ex.qty >= ex.product.stockQty}
                              onClick={() => addExchangeProduct(ex.product)}
                              className="rounded border border-slate-200 p-1 disabled:opacity-35 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 3: Net Settlement Bar */}
            {selectedInvoice && (
              <div className="rounded-xl border border-slate-200 bg-slate-900 p-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-6 text-xs">
                    <div>
                      <div className="text-slate-400">Return Credit</div>
                      <div className="text-base font-extrabold text-emerald-400">
                        {formatINR(returnTotal)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">New Exchange Total</div>
                      <div className="text-base font-extrabold text-indigo-300">
                        {formatINR(exchangeTotal)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">
                        {netAmount > 0
                          ? "Customer Pays"
                          : netAmount < 0
                          ? "Refund to Customer"
                          : "Net Balance"}
                      </div>
                      <div className="text-lg font-black text-amber-300">
                        {formatINR(Math.abs(netAmount))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-white"
                    >
                      {REASONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    {netAmount !== 0 && (
                      <select
                        value={settlementMode}
                        onChange={(e) =>
                          setSettlementMode(
                            e.target.value as "CASH" | "UPI" | "CARD" | "CREDIT"
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-white"
                      >
                        <option value="CASH">Cash</option>
                        <option value="UPI">UPI</option>
                        <option value="CARD">Card</option>
                        <option value="CREDIT">Credit / Ledger</option>
                      </select>
                    )}
                    <button
                      type="button"
                      disabled={selectedReturnLines.length === 0 || submitting}
                      onClick={handleConfirmReturnExchange}
                      className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                    >
                      {submitting
                        ? "Processing..."
                        : exchangeCart.length > 0
                        ? "Complete Exchange & Print"
                        : "Confirm Return & Restore Stock"}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <MobileScannerModal
        key={scannerTarget ?? "closed"}
        open={scannerTarget !== null}
        onClose={() => setScannerTarget(null)}
        continuousDefault={scannerTarget !== "FIND_BILL"}
        onScan={(code) => {
          if (scannerTarget === "FIND_BILL") {
            setLookupInput(code);
            handleFindBill(code);
          } else if (scannerTarget === "MARK_RETURN") {
            incrementReturnByBarcode(code);
          } else if (scannerTarget === "ADD_EXCHANGE") {
            addExchangeByBarcode(code);
          }
        }}
      />
    </div>
  );
}
