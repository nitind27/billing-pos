@echo off
title BillBadshah USB Printer Bridge (Silent Auto-Print)
echo ========================================================
echo   BillBadshah USB Thermal Printer Bridge
echo   Keep this window minimized for automatic USB printing
echo ========================================================
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$lines = Get-Content -LiteralPath '%~f0' -Encoding UTF8; $idx = [Array]::IndexOf($lines, '#__PS_START__'); if ($idx -ge 0) { $code = ($lines[($idx + 1)..($lines.Length - 1)]) -join [Environment]::NewLine; Invoke-Expression $code }"
pause
exit /b
#__PS_START__
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName System.Drawing

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public class BbRawSpoolPrinter {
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

function Get-PrintersPayload {
  $printers = @(Get-CimInstance -ClassName Win32_Printer | Select-Object Name, DriverName, PortName, Default, @{Name='PrinterStatus';Expression={ if ($_.WorkOffline) { 'Offline' } else { 'Ready' } }})
  if ($printers.Count -eq 0) {
    $printers = @(Get-Printer | Select-Object Name, DriverName, PortName, @{Name='Default';Expression={$false}}, @{Name='PrinterStatus';Expression={$_.PrinterStatus.ToString()}})
  }
  $usb = @(Get-CimInstance -ClassName Win32_PnPEntity | Where-Object { $_.Status -eq 'OK' -and $_.Name -match 'Print|POS|Serial|USB|COM|Peri|58|80|Thermal|CH340|CP210|Prolific' -and $_.PNPClass -in @('Printer','PrintQueue','Ports','USB') } | Select-Object -First 20 @{Name='Class';Expression={$_.PNPClass}}, @{Name='FriendlyName';Expression={$_.Name}}, Status)
  return @{ supported = $true; bridge = $true; printers = $printers; usbDevices = $usb } | ConvertTo-Json -Depth 4 -Compress
}

function Invoke-BridgePrint($job) {
  $printerName = [string]$job.printerName
  if ([string]::IsNullOrWhiteSpace($printerName)) {
    throw "No printerName provided."
  }
  if ($job.mode -eq 'RAW' -and -not [string]::IsNullOrWhiteSpace($job.rawBase64)) {
    $raw = [Convert]::FromBase64String([string]$job.rawBase64)
    [BbRawSpoolPrinter]::SendBytes($printerName, $raw)
    return
  }

  $pd = New-Object System.Drawing.Printing.PrintDocument
  $pd.PrinterSettings.PrinterName = $printerName
  if (-not $pd.PrinterSettings.IsValid) {
    throw "Printer '$printerName' is offline or invalid."
  }
  $pd.PrintController = New-Object System.Drawing.Printing.StandardPrintController

  $baseSize = if ($job.fontSize) { [float]$job.fontSize } else { 8.2 }
  $largeSize = $baseSize + 1.5
  $regularFont = New-Object System.Drawing.Font("Consolas", $baseSize, [System.Drawing.FontStyle]::Regular)
  $boldFont = New-Object System.Drawing.Font("Consolas", $baseSize, [System.Drawing.FontStyle]::Bold)
  $largeFont = New-Object System.Drawing.Font("Consolas", $largeSize, [System.Drawing.FontStyle]::Bold)

  $linesArr = @($job.lines)
  $estHeight = [Math]::Max(200, ($linesArr.Count * 18) + 80)
  $paperW = if ($job.widthHundredths) { [int]$job.widthHundredths } else { 216 }
  $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("BillBadshahReceipt", $paperW, $estHeight)
  $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(4, 4, 6, 12)

  $pd.add_PrintPage({
    param($sender, $ev)
    $g = $ev.Graphics
    $y = [float]4
    $w = [float]($paperW - 10)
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
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://127.0.0.1:9123/")
$listener.Start()
Write-Host ""
Write-Host "[READY] BillBadshah USB Printer Bridge running at http://127.0.0.1:9123" -ForegroundColor Green
Write-Host "[INFO]  Works with both live https://pos.codeatinfotech.com / billbadshah.in and localhost!" -ForegroundColor Cyan
Write-Host "[TIP]   Minimize this window while billing. Press Ctrl+C to stop." -ForegroundColor Yellow

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    $origin = $req.Headers["Origin"]
    if ([string]::IsNullOrWhiteSpace($origin)) { $origin = "*" }
    $res.Headers.Add("Access-Control-Allow-Origin", $origin)
    $res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $res.Headers.Add("Access-Control-Allow-Headers", "Content-Type")
    $res.Headers.Add("Access-Control-Allow-Private-Network", "true")
    $res.ContentType = "application/json; charset=utf-8"

    if ($req.HttpMethod -eq "OPTIONS") {
      $res.StatusCode = 204
      $res.Close()
      continue
    }

    $path = $req.Url.AbsolutePath.TrimEnd('/')
    $status = 200
    $outJson = '{"ok":true}'

    try {
      if ($req.HttpMethod -eq "GET" -and ($path -eq "/printers" -or $path -eq "")) {
        $outJson = Get-PrintersPayload
      } elseif ($req.HttpMethod -eq "POST" -and $path -eq "/print") {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $bodyRaw = $reader.ReadToEnd()
        $job = $bodyRaw | ConvertFrom-Json
        Invoke-BridgePrint $job
        Write-Host "[PRINTED] $(Get-Date -Format 'HH:mm:ss') -> $($job.printerName) ($($job.mode))" -ForegroundColor Green
        $outJson = (@{ ok = $true; printerName = $job.printerName } | ConvertTo-Json -Compress)
      } else {
        $status = 404
        $outJson = '{"error":"Not found"}'
      }
    } catch {
      $status = 500
      $errMsg = $_.Exception.Message
      Write-Host "[ERROR] $errMsg" -ForegroundColor Red
      $outJson = (@{ ok = $false; error = $errMsg } | ConvertTo-Json -Compress)
    }

    $buf = [System.Text.Encoding]::UTF8.GetBytes($outJson)
    $res.StatusCode = $status
    $res.ContentLength64 = $buf.Length
    $res.OutputStream.Write($buf, 0, $buf.Length)
    $res.Close()
  } catch {
    Start-Sleep -Milliseconds 100
  }
}
