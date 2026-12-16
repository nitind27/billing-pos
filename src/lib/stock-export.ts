import type { ProductDTO, StoreDTO } from "@/types/pos";

function csvCell(value: unknown): string {
  const raw = value == null ? "" : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildStockCsvContent(products: ProductDTO[]): string {
  const headers = [
    "Product Name",
    "SKU",
    "Barcode",
    "Category",
    "Brand",
    "Pack / Size",
    "Color",
    "Unit",
    "HSN Code",
    "GST %",
    "Cost Price",
    "MRP",
    "Selling Price",
    "Stock Qty",
    "Low Stock Alert",
    "Stock Value",
    "Stock Status",
  ];

  const rows = products.map((p) => {
    const qty = Number(p.stockQty) || 0;
    const price = Number(p.sellingPrice) || 0;
    const value = (qty * price).toFixed(2);
    const status =
      qty <= 0 ? "OUT_OF_STOCK" : qty <= p.lowStockAt ? "LOW_STOCK" : "IN_STOCK";
    return [
      p.name,
      p.sku,
      `="${p.barcode}"`,
      p.category,
      p.brand ?? "",
      p.packSize || p.size || "",
      p.color ?? "",
      p.unit,
      p.hsnCode ?? "",
      p.gstRate,
      p.costPrice,
      p.mrp,
      price,
      qty,
      p.lowStockAt,
      value,
      status,
    ]
      .map(csvCell)
      .join(",");
  });

  // UTF-8 BOM ensures Excel opens Rupee symbol & Unicode cleanly offline
  return "\uFEFF" + [headers.map(csvCell).join(","), ...rows].join("\r\n");
}

export function downloadStockCsv(params: {
  store: StoreDTO | null;
  products: ProductDTO[];
}): void {
  const csv = buildStockCsvContent(params.products);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const slug = (params.store?.name || "store")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const datePart = new Date().toISOString().slice(0, 10);

  const a = document.createElement("a");
  a.href = url;
  a.download = `${slug}-stock-sheet-${datePart}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
