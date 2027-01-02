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
  buildPrintReadableLines,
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
      qrData?: string;
      qrModules?: string[];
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
    const lines = buildPrintReadableLines(
      testInvoice,
      body.store ?? null,
      printIs58mm ? "THERMAL_58" : "THERMAL_80",
      paperWidthMm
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
        fontSize: printIs58mm ? 8.2 : 8.8,
        rawBase64: rawBase64Payload,
        logoBase64: typeof body.logoBase64 === "string" ? body.logoBase64 : "",
        qrModules: Array.isArray(body.qrModules) ? body.qrModules : [],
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

function Get-ReceiptCells([string]$text) {
  $trimmed = ([string]$text).Trim()
  if ([string]::IsNullOrWhiteSpace($trimmed)) { return @('') }
  if ($trimmed -notmatch '\s{2,}') { return @($trimmed) }
  return @([regex]::Split($trimmed, '\s{2,}') | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
}
function Get-ReceiptColumnWidths([int]$count, [double]$width) {
  $ratios = switch ($count) {
    5 { @(0.46, 0.10, 0.14, 0.15, 0.15) }
    4 { @(0.46, 0.16, 0.18, 0.20) }
    3 { @(0.50, 0.25, 0.25) }
    2 { @(0.62, 0.38) }
    default { @() }
  }
  if ($ratios.Count -eq 0) { return @() }
  $widths = New-Object System.Collections.Generic.List[double]
  $used = 0.0
  for ($i = 0; $i -lt ($ratios.Count - 1); $i++) {
    $part = [Math]::Floor($width * [double]$ratios[$i])
    $widths.Add($part)
    $used += $part
  }
  $widths.Add([Math]::Max(8, $width - $used))
  return $widths
}
function Get-ExactReceiptColumnWidths($ln, [int]$count, [double]$width) {
  if ($ln -and $ln.colWidthsPct -and @($ln.colWidthsPct).Count -eq $count) {
    $pcts = @($ln.colWidthsPct | ForEach-Object { [double]$_ })
    $sumPct = ($pcts | Measure-Object -Sum).Sum
    if ($sumPct -gt 0) {
      $widths = New-Object System.Collections.Generic.List[double]
      $used = 0.0
      for ($i = 0; $i -lt ($count - 1); $i++) {
        $part = [Math]::Floor($width * ($pcts[$i] / $sumPct))
        $widths.Add($part)
        $used += $part
      }
      $widths.Add([Math]::Max(8, $width - $used))
      return $widths
    }
  }
  return @(Get-ReceiptColumnWidths $count $width)
}
function Draw-ReceiptCells($g, $cells, $font, [double]$x, [double]$y, [double]$w, [double]$h, $ln = $null) {
  $count = @($cells).Count
  if ($count -le 1) {
    $sf = New-Object System.Drawing.StringFormat
    $sf.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $rect = New-Object System.Drawing.RectangleF $x, $y, $w, $h
    $g.DrawString([string]$cells[0], $font, [System.Drawing.Brushes]::Black, $rect, $sf)
    return
  }
  $widths = @(Get-ExactReceiptColumnWidths $ln $count $w)
  $aligns = if ($ln -and $ln.alignments) { @($ln.alignments) } else { @() }
  $cx = $x
  for ($i = 0; $i -lt $count; $i++) {
    $cw = [double]$widths[$i]
    $sf = New-Object System.Drawing.StringFormat
    $sf.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $alStr = if ($i -lt $aligns.Count) { ([string]$aligns[$i]).ToLower() } elseif ($i -eq 0) { 'left' } else { 'right' }
    $sf.Alignment = switch ($alStr) {
      'center' { [System.Drawing.StringAlignment]::Center }
      'left' { [System.Drawing.StringAlignment]::Near }
      default { [System.Drawing.StringAlignment]::Far }
    }
    $useFont = $font
    $cell = [string]$cells[$i]
    while ($g.MeasureString($cell, $useFont).Width -gt ($cw - 2) -and $useFont.Size -gt 6) {
      $useFont = New-Object System.Drawing.Font($useFont.FontFamily, ($useFont.Size - 0.4), $useFont.Style)
    }
    $rect = New-Object System.Drawing.RectangleF $cx, $y, $cw, $h
    $g.DrawString($cell, $useFont, [System.Drawing.Brushes]::Black, $rect, $sf)
    $cx += $cw
  }
}

$baseSize = [float]$job.fontSize
$largeSize = $baseSize + 1.2
$regularFont = New-Object System.Drawing.Font("Arial", $baseSize, [System.Drawing.FontStyle]::Regular)
$boldFont = New-Object System.Drawing.Font("Arial", $baseSize, [System.Drawing.FontStyle]::Bold)
$largeFont = New-Object System.Drawing.Font("Arial", $largeSize, [System.Drawing.FontStyle]::Bold)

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
$qrRows = @($job.qrModules | Where-Object { $_ })
$gdiQrSize = 0
$gdiQrCell = if ($paperW -ge 240) { 3 } else { 2 }
if ($qrRows.Count -gt 0) {
  $gdiQrSize = $qrRows.Count * $gdiQrCell
  if ($gdiQrSize -gt ($paperW - 24)) {
    $gdiQrCell = [Math]::Max(2, [int][Math]::Floor(($paperW - 24) / $qrRows.Count))
    $gdiQrSize = $qrRows.Count * $gdiQrCell
  }
}
$estHeight = [Math]::Max(220, ($totalLines * 18) + [int]$gdiLogoH + $(if ($gdiQrSize -gt 0) { $gdiQrSize + 24 } else { 0 }) + 85)
$pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("BillBadshahReceipt", $paperW, $estHeight)
$pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(6, 6, 8, 14)

$linesArr = @($job.lines)
$pd.add_PrintPage({
  param($sender, $ev)
  $g = $ev.Graphics
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
  $padX = [float]6
  $y = [float]6
  $w = [float][Math]::Max(60, ($paperW - 14))
  if ($gdiLogoBmp -and $gdiLogoH -gt 0) {
    $lx = [float][Math]::Max($padX, $padX + (($w - $gdiLogoW) / 2))
    $g.DrawImage($gdiLogoBmp, $lx, $y, $gdiLogoW, $gdiLogoH)
    $y += $gdiLogoH + 5
  }
  $qrDrawn = $false
  foreach ($ln in $linesArr) {
    if ($ln.qr) {
      if ($qrRows.Count -gt 0 -and -not $qrDrawn) {
        $qrDrawn = $true
        $qx = [int][Math]::Floor($padX + (($w - $gdiQrSize) / 2))
        $qy = [int]($y + 4)
        for ($rr = 0; $rr -lt $qrRows.Count; $rr++) {
          $qrow = [string]$qrRows[$rr]
          for ($cc = 0; $cc -lt $qrow.Length; $cc++) {
            if ($qrow[$cc] -eq '1') {
              $g.FillRectangle([System.Drawing.Brushes]::Black, ($qx + ($cc * $gdiQrCell)), ($qy + ($rr * $gdiQrCell)), $gdiQrCell, $gdiQrCell)
            }
          }
        }
        $y += $gdiQrSize + 10
      }
      continue
    }
    $f = $regularFont
    if ($ln.large) { $f = $largeFont }
    elseif ($ln.bold) { $f = $boldFont }
    $sf = New-Object System.Drawing.StringFormat
    $sf.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
    if ($ln.center) { $sf.Alignment = [System.Drawing.StringAlignment]::Center }
    else { $sf.Alignment = [System.Drawing.StringAlignment]::Near }
    $lineText = ([string]$ln.text).Replace([string][char]0x20B9, 'Rs.')
    $rowH = [Math]::Max(14, $f.GetHeight($g) + 1)
    if ($lineText -match '^-+$') {
      $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Black, 1)
      $midY = [int]($y + ($rowH / 2))
      $g.DrawLine($pen, $padX, $midY, ($w + $padX), $midY)
      $pen.Dispose()
      $y += $rowH
      continue
    }
    if ($ln.cells -and @($ln.cells).Count -ge 2) {
      $cleanCells = @($ln.cells | ForEach-Object { ([string]$_).Replace([string][char]0x20B9, 'Rs.') })
      Draw-ReceiptCells $g $cleanCells $f $padX $y $w $rowH $ln
    } else {
      $cells = @(Get-ReceiptCells $lineText)
      if (-not $ln.center -and $cells.Count -ge 2) {
        Draw-ReceiptCells $g $cells $f $padX $y $w $rowH $ln
      } else {
        $useFont = $f
        while ($g.MeasureString($lineText, $useFont).Width -gt $w -and $useFont.Size -gt 6) {
          $useFont = New-Object System.Drawing.Font($useFont.FontFamily, ($useFont.Size - 0.4), $useFont.Style)
        }
        $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
        $rect = New-Object System.Drawing.RectangleF($padX, $y, $w, $rowH)
        $g.DrawString($lineText, $useFont, [System.Drawing.Brushes]::Black, $rect, $sf)
      }
    }
    $y += $rowH
  }
  if ($qrRows.Count -gt 0 -and -not $qrDrawn) {
    $qx = [int][Math]::Floor($padX + (($w - $gdiQrSize) / 2))
    $qy = [int]($y + 4)
    for ($rr = 0; $rr -lt $qrRows.Count; $rr++) {
      $qrow = [string]$qrRows[$rr]
      for ($cc = 0; $cc -lt $qrow.Length; $cc++) {
        if ($qrow[$cc] -eq '1') {
          $g.FillRectangle([System.Drawing.Brushes]::Black, ($qx + ($cc * $gdiQrCell)), ($qy + ($rr * $gdiQrCell)), $gdiQrCell, $gdiQrCell)
        }
      }
    }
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
