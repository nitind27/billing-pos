import { NextResponse } from "next/server";
import { execFile } from "node:child_process";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { getEffectiveStoreId, getSession } from "@/lib/auth";
import {
  buildEscPosReceiptBytes,
  isTsplLabelWindowsPrinter,
} from "@/lib/thermal-printer";
import type { InvoiceDTO, StoreDTO } from "@/types/pos";

const execFileAsync = promisify(execFile);

interface WindowsPrinterInfo {
  Name: string;
  DriverName: string;
  PortName: string;
  Default?: boolean;
  PrinterStatus?: number | string;
}

interface UsbPnpDeviceInfo {
  Class?: string;
  FriendlyName?: string;
  Status?: string;
}

function normalizeArray<T>(val: T | T[] | null | undefined): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

async function runEncodedPowerShell(script: string): Promise<string> {
  const encoded = Buffer.from(script, "utf16le").toString("base64");
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", encoded],
    { timeout: 10000, windowsHide: true, maxBuffer: 2 * 1024 * 1024 }
  );
  return stdout.trim();
}

async function listWindowsPrintersAndUsb(): Promise<{
  printers: WindowsPrinterInfo[];
  usbDevices: UsbPnpDeviceInfo[];
}> {
  const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$printers = @(Get-CimInstance -ClassName Win32_Printer | Select-Object Name, DriverName, PortName, Default, @{Name='PrinterStatus';Expression={ if ($_.WorkOffline) { 'Offline' } else { 'Ready' } }})
if ($printers.Count -eq 0) {
  $printers = @(Get-Printer | Select-Object Name, DriverName, PortName, @{Name='Default';Expression={$false}}, @{Name='PrinterStatus';Expression={$_.PrinterStatus.ToString()}})
}
$usb = @(Get-CimInstance -ClassName Win32_PnPEntity | Where-Object { $_.Status -eq 'OK' -and $_.Name -match 'Print|POS|Serial|USB|COM|Peri|58|80|Thermal|CH340|CP210|Prolific' -and $_.PNPClass -in @('Printer','PrintQueue','Ports','USB') } | Select-Object -First 20 @{Name='Class';Expression={$_.PNPClass}}, @{Name='FriendlyName';Expression={$_.Name}}, Status)
@{ printers = $printers; usbDevices = $usb } | ConvertTo-Json -Depth 4 -Compress
`;
  const clean = await runEncodedPowerShell(psScript);
  if (!clean) return { printers: [], usbDevices: [] };
  const jsonStart = clean.indexOf("{");
  const jsonPayload = jsonStart >= 0 ? clean.slice(jsonStart) : clean;
  const parsed = JSON.parse(jsonPayload) as {
    printers?: WindowsPrinterInfo | WindowsPrinterInfo[];
    usbDevices?: UsbPnpDeviceInfo | UsbPnpDeviceInfo[];
  };
  return {
    printers: normalizeArray(parsed.printers).filter((p) => Boolean(p?.Name)),
    usbDevices: normalizeArray(parsed.usbDevices).filter((d) =>
      Boolean(d?.FriendlyName)
    ),
  };
}

function buildReadableTextLines(
  invoice: InvoiceDTO,
  store: StoreDTO | null,
  is58mm: boolean
): Array<{ text: string; bold?: boolean; center?: boolean; large?: boolean }> {
  const activeSt = invoice.store ?? store;
  const cols = is58mm ? 30 : 44;
  const sep = "-".repeat(cols);
  const storeName = (activeSt?.name || "BillBadshah Store").toUpperCase();

  const padLine = (left: string, right: string) => {
    const l = left.trim();
    const r = right.trim();
    if (l.length + r.length + 1 <= cols) {
      return `${l}${" ".repeat(cols - l.length - r.length)}${r}`;
    }
    return `${l.slice(0, Math.max(8, cols - r.length - 1))} ${r}`;
  };

  const lines: Array<{
    text: string;
    bold?: boolean;
    center?: boolean;
    large?: boolean;
  }> = [];

  lines.push({ text: storeName, bold: true, center: true, large: true });
  if (invoice.docType === "ESTIMATE") {
    lines.push({ text: "** ESTIMATE / QUOTATION **", bold: true, center: true });
  }
  if (activeSt?.address) {
    lines.push({ text: activeSt.address, center: true });
  }
  if (activeSt?.phone) {
    lines.push({ text: `Ph: ${activeSt.phone}`, center: true });
  }
  if (activeSt?.gstin) {
    lines.push({ text: `GSTIN: ${activeSt.gstin}`, bold: true, center: true });
  }

  lines.push({ text: sep });
  lines.push({
    text: padLine(`Bill: ${invoice.invoiceNo}`, invoice.paymentMode),
    bold: true,
  });
  lines.push({
    text: new Date(invoice.createdAt).toLocaleString("en-IN", {
      dateStyle: "short",
      timeStyle: "short",
    }),
  });
  lines.push({
    text: `Cust: ${invoice.customerName}${
      invoice.customerPhone ? ` (${invoice.customerPhone})` : ""
    }`,
  });
  if (invoice.tableName) {
    lines.push({ text: `Table: ${invoice.tableName}` });
  }
  lines.push({ text: sep });

  for (const it of invoice.items) {
    lines.push({ text: it.productName.slice(0, cols), bold: true });
    lines.push({
      text: padLine(
        ` ${it.qty} ${it.unit || "pcs"} x ₹${it.unitPrice.toFixed(2)}`,
        `₹${it.lineTotal.toFixed(2)}`
      ),
    });
  }

  lines.push({ text: sep });
  lines.push({ text: padLine("Subtotal", `₹${invoice.subtotal.toFixed(2)}`) });
  if (invoice.discountAmount > 0) {
    lines.push({
      text: padLine("Discount", `-₹${invoice.discountAmount.toFixed(2)}`),
    });
  }
  if (invoice.taxAmount > 0) {
    const half = (invoice.taxAmount / 2).toFixed(2);
    lines.push({ text: padLine("CGST + SGST", `₹${half} + ₹${half}`) });
  }
  lines.push({
    text: padLine("GRAND TOTAL", `₹${invoice.grandTotal.toFixed(2)}`),
    bold: true,
    large: true,
  });
  if (invoice.dueAmount > 0 || invoice.paymentMode === "CREDIT") {
    lines.push({
      text: padLine("Paid Now", `₹${invoice.paidAmount.toFixed(2)}`),
    });
    lines.push({
      text: padLine("Balance Due", `₹${invoice.dueAmount.toFixed(2)}`),
      bold: true,
    });
  }
  lines.push({ text: sep });
  if (activeSt?.upiId) {
    lines.push({ text: `UPI: ${activeSt.upiId}`, center: true });
  }
  lines.push({
    text: activeSt?.footerNote || "Thank You! Visit Again",
    center: true,
  });
  return lines;
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Please log in first." }, { status: 401 });
  }

  if (process.platform !== "win32") {
    return NextResponse.json({
      supported: false,
      platform: process.platform,
      printers: [],
      usbDevices: [],
    });
  }

  try {
    const data = await listWindowsPrintersAndUsb();
    return NextResponse.json({
      supported: true,
      platform: process.platform,
      ...data,
    });
  } catch (err) {
    return NextResponse.json(
      {
        supported: true,
        error:
          err instanceof Error
            ? err.message
            : "Failed to read Windows printers.",
        printers: [],
        usbDevices: [],
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSession();
  const storeId = await getEffectiveStoreId(session);
  if (!session || !storeId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (process.platform !== "win32") {
    return NextResponse.json(
      {
        error:
          "Windows USB spooler printing is available only when BillBadshah runs on Windows.",
      },
      { status: 400 }
    );
  }

  let jobFile: string | null = null;
  let psFile: string | null = null;
  try {
    const body = (await request.json()) as {
      printerName?: string;
      format?: "THERMAL_58" | "THERMAL_80";
      paperWidthMm?: number;
      mode?: "GDI" | "RAW";
      testPrint?: boolean;
      rawBase64?: string;
      logoBase64?: string;
      invoice?: InvoiceDTO;
      store?: StoreDTO | null;
    };

    const requestedName = (body.printerName || "").trim();
    const { printers } = await listWindowsPrintersAndUsb();
    const matched = printers.find((p) => p.Name === requestedName);
    if (!matched) {
      return NextResponse.json(
        { error: `Printer "${requestedName || "(empty)"}" not found on Windows.` },
        { status: 404 }
      );
    }

    const is58mm = body.format !== "THERMAL_80";
    const mode = body.mode === "RAW" ? "RAW" : "GDI";

    const testInvoice: InvoiceDTO = body.invoice ?? {
      id: "test",
      storeId,
      invoiceNo: "TEST-001",
      customerName: "USB Printer Test",
      customerPhone: null,
      customerGstin: null,
      docType: "TAX_INVOICE",
      orderType: "COUNTER",
      subtotal: 100,
      discountType: "FLAT",
      discountValue: 0,
      discountAmount: 0,
      taxAmount: 0,
      roundOff: 0,
      grandTotal: 100,
      paymentMode: "CASH",
      paymentStatus: "PAID",
      paidAmount: 100,
      dueAmount: 0,
      cashPaid: 100,
      upiPaid: 0,
      cardPaid: 0,
      status: "PAID",
      notes: "Test print successful! Ready for billing.",
      createdAt: new Date().toISOString(),
      store: body.store ?? undefined,
      items: [
        {
          id: "t1",
          productId: "t1",
          productName: "Sample Item (58mm Test)",
          barcode: null,
          size: null,
          color: null,
          unit: "pcs",
          packSize: null,
          hsnCode: null,
          qty: 1,
          costPrice: 80,
          mrp: 100,
          unitPrice: 100,
          discountPct: 0,
          gstRate: 0,
          taxAmount: 0,
          lineTotal: 100,
        },
      ],
    };

    const tsplPrinter = isTsplLabelWindowsPrinter(
      matched.Name,
      matched.DriverName
    );
    if (tsplPrinter) {
      // Label+receipt printers switch language with the paper mode; sending the
      // wrong one prints garbage over the whole roll. Only the bridge probes the mode.
      return NextResponse.json(
        {
          error:
            "Is printer ke liye BillBadshah USB Bridge chalu rakhiye — woh printer ka Receipt/Label mode check karke hi print karta hai.",
        },
        { status: 409 }
      );
    }
    const paperWidthMm =
      typeof body.paperWidthMm === "number" && body.paperWidthMm > 0
        ? Math.min(80, Math.max(40, Math.round(body.paperWidthMm)))
        : is58mm
        ? 56
        : 72;
    const printIs58mm = paperWidthMm < 64;
    const lines = buildReadableTextLines(
      testInvoice,
      body.store ?? null,
      printIs58mm
    );
    const clientRaw =
      typeof body.rawBase64 === "string" && body.rawBase64.trim()
        ? body.rawBase64.trim()
        : null;
    const rawBase64Payload =
      clientRaw ??
      Buffer.from(
        buildEscPosReceiptBytes(
          testInvoice,
          body.store ?? null,
          printIs58mm ? "THERMAL_58" : "THERMAL_80"
        )
      ).toString("base64");

    const id = randomUUID();
    jobFile = path.join(os.tmpdir(), `bb-job-${id}.json`);
    psFile = path.join(os.tmpdir(), `bb-print-${id}.ps1`);

    await fs.writeFile(
      jobFile,
      JSON.stringify({
        printerName: matched.Name,
        mode,
        widthHundredths: Math.round(paperWidthMm / 0.254),
        fontSize: printIs58mm ? 8.2 : 9.0,
        rawBase64: rawBase64Payload,
        logoBase64: typeof body.logoBase64 === "string" ? body.logoBase64 : "",
        lines,
      }),
      "utf8"
    );

    const psCode = `
param([string]$JobPath)
$ErrorActionPreference = 'Stop'
$job = Get-Content -Path $JobPath -Raw -Encoding UTF8 | ConvertFrom-Json

if ($job.mode -eq 'RAW') {
  Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class RawSpoolPrinter {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  public class DOCINFOW {
    [MarshalAs(UnmanagedType.LPWStr)] public string pDocName;
    [MarshalAs(UnmanagedType.LPWStr)] public string pOutputFile;
    [MarshalAs(UnmanagedType.LPWStr)] public string pDataType;
  }
  [DllImport("winspool.Drv", EntryPoint = "OpenPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool OpenPrinter(string szPrinter, out IntPtr hPrinter, IntPtr pd);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool ClosePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", EntryPoint = "StartDocPrinterW", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool StartDocPrinter(IntPtr hPrinter, Int32 level, [In, MarshalAs(UnmanagedType.LPStruct)] DOCINFOW di);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool EndDocPrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool StartPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool EndPagePrinter(IntPtr hPrinter);
  [DllImport("winspool.Drv", SetLastError = true)]
  public static extern bool WritePrinter(IntPtr hPrinter, IntPtr pBytes, Int32 dwCount, out Int32 dwWritten);

  public static void SendBytes(string printerName, byte[] bytes) {
    IntPtr hPrinter;
    if (!OpenPrinter(printerName, out hPrinter, IntPtr.Zero)) {
      throw new Exception("OpenPrinter failed for " + printerName);
    }
    try {
      var di = new DOCINFOW { pDocName = "BillBadshah Receipt", pDataType = "RAW" };
      if (!StartDocPrinter(hPrinter, 1, di)) throw new Exception("StartDocPrinter failed");
      try {
        if (!StartPagePrinter(hPrinter)) throw new Exception("StartPagePrinter failed");
        try {
          IntPtr ptr = Marshal.AllocCoTaskMem(bytes.Length);
          try {
            Marshal.Copy(bytes, 0, ptr, bytes.Length);
            int written;
            if (!WritePrinter(hPrinter, ptr, bytes.Length, out written)) {
              throw new Exception("WritePrinter failed");
            }
          } finally { Marshal.FreeCoTaskMem(ptr); }
        } finally { EndPagePrinter(hPrinter); }
      } finally { EndDocPrinter(hPrinter); }
    } finally { ClosePrinter(hPrinter); }
  }
}
"@
  $raw = [Convert]::FromBase64String($job.rawBase64)
  [RawSpoolPrinter]::SendBytes($job.printerName, $raw)
  exit 0
}

Add-Type -AssemblyName System.Drawing
$pd = New-Object System.Drawing.Printing.PrintDocument
$pd.PrinterSettings.PrinterName = $job.printerName
if (-not $pd.PrinterSettings.IsValid) {
  throw "Selected Windows printer is not valid or offline."
}
$pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController

$baseSize = [float]$job.fontSize
$largeSize = $baseSize + 1.5
$regularFont = New-Object System.Drawing.Font("Consolas", $baseSize, [System.Drawing.FontStyle]::Regular)
$boldFont = New-Object System.Drawing.Font("Consolas", $baseSize, [System.Drawing.FontStyle]::Bold)
$largeFont = New-Object System.Drawing.Font("Consolas", $largeSize, [System.Drawing.FontStyle]::Bold)

$paperW = [int]$job.widthHundredths
$gdiLogoBmp = $null
$gdiLogoW = 0
$gdiLogoH = 0
if (-not [string]::IsNullOrWhiteSpace([string]$job.logoBase64)) {
  try {
    $lTxt = ([string]$job.logoBase64) -replace '^data:image/\w+;base64,', ''
    $lMs = New-Object System.IO.MemoryStream (, [Convert]::FromBase64String($lTxt))
    $tmpLogo = [System.Drawing.Bitmap]::FromStream($lMs)
    $gdiLogoBmp = New-Object System.Drawing.Bitmap($tmpLogo)
    $tmpLogo.Dispose()
    $lMs.Dispose()
    $maxLogoW = [float][Math]::Max(48, $paperW - 16)
    $logoScale = [Math]::Min(1.0, [Math]::Min(($maxLogoW / [double][Math]::Max(1, $gdiLogoBmp.Width)), (84.0 / [double][Math]::Max(1, $gdiLogoBmp.Height))))
    $gdiLogoW = [float]([Math]::Max(20, $gdiLogoBmp.Width * $logoScale))
    $gdiLogoH = [float]([Math]::Max(20, $gdiLogoBmp.Height * $logoScale))
    $bwLogo = New-Object System.Drawing.Bitmap $gdiLogoBmp.Width, $gdiLogoBmp.Height
    for ($ly = 0; $ly -lt $gdiLogoBmp.Height; $ly++) {
      for ($lx = 0; $lx -lt $gdiLogoBmp.Width; $lx++) {
        $c = $gdiLogoBmp.GetPixel($lx, $ly)
        $a = [double]$c.A / 255.0
        $lum = (0.299 * $c.R + 0.587 * $c.G + 0.114 * $c.B) * $a + 255.0 * (1.0 - $a)
        $bwLogo.SetPixel($lx, $ly, $(if ($lum -lt 205) { [System.Drawing.Color]::Black } else { [System.Drawing.Color]::White }))
      }
    }
    $gdiLogoBmp.Dispose()
    $gdiLogoBmp = $bwLogo
  } catch { $gdiLogoBmp = $null; $gdiLogoH = 0 }
}

$totalLines = @($job.lines).Count
$estHeight = [Math]::Max(200, ($totalLines * 18) + [int]$gdiLogoH + 85)
$pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("BillBadshahReceipt", $paperW, $estHeight)
$pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(4, 4, 6, 12)

$linesArr = @($job.lines)
$pd.add_PrintPage({
  param($sender, $ev)
  $g = $ev.Graphics
  $y = [float]4
  $w = [float]($paperW - 10)
  if ($gdiLogoBmp -and $gdiLogoH -gt 0) {
    $lx = [float][Math]::Max(2, ($paperW - 10 - $gdiLogoW) / 2)
    $g.DrawImage($gdiLogoBmp, $lx, $y, $gdiLogoW, $gdiLogoH)
    $y += $gdiLogoH + 5
  }
  foreach ($ln in $linesArr) {
    $f = $regularFont
    if ($ln.large) { $f = $largeFont }
    elseif ($ln.bold) { $f = $boldFont }
    $sf = New-Object System.Drawing.StringFormat
    if ($ln.center) { $sf.Alignment = [System.Drawing.StringAlignment]::Center }
    else { $sf.Alignment = [System.Drawing.StringAlignment]::Near }
    $rect = New-Object System.Drawing.RectangleF(2, $y, $w, 60)
    $measured = $g.MeasureString([string]$ln.text, $f, [int]$w, $sf)
    $g.DrawString([string]$ln.text, $f, [System.Drawing.Brushes]::Black, $rect, $sf)
    $y += [Math]::Max(13, $measured.Height + 2)
  }
  $ev.HasMorePages = $false
})
$pd.Print()
`;
    await fs.writeFile(psFile, psCode, "utf8");

    await execFileAsync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", psFile, "-JobPath", jobFile],
      { timeout: 15000, windowsHide: true }
    );

    return NextResponse.json({
      ok: true,
      printerName: matched.Name,
      mode,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to print to Windows USB printer.",
      },
      { status: 500 }
    );
  } finally {
    if (jobFile) await fs.unlink(jobFile).catch(() => {});
    if (psFile) await fs.unlink(psFile).catch(() => {});
  }
}
