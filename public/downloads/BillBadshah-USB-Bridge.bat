@echo off
set "BB_SRC=%~f0"
if "%~1"=="--daemon" goto :run_daemon
title BillBadshah USB Printer Setup (1-Time Installer)
echo ============================================================
echo   BillBadshah USB Thermal Printer - 1-Time Auto Setup
echo ============================================================
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$src = $env:BB_SRC; $lines = Get-Content -LiteralPath $src -Encoding UTF8; $idx = [Array]::IndexOf($lines, '#__INSTALL_START__'); if ($idx -ge 0) { $endIdx = [Array]::IndexOf($lines, '#__DAEMON_START__'); $code = ($lines[($idx + 1)..($endIdx - 1)]) -join [Environment]::NewLine; Invoke-Expression $code }"
echo.
pause
exit /b

:run_daemon
powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -Command "$lines = Get-Content -LiteralPath $env:BB_SRC -Encoding UTF8; $idx = [Array]::IndexOf($lines, '#__DAEMON_START__'); if ($idx -ge 0) { $code = ($lines[($idx + 1)..($lines.Length - 1)]) -join [Environment]::NewLine; Invoke-Expression $code }"
exit /b

#__INSTALL_START__
$ErrorActionPreference = 'Stop'
$installDir = Join-Path $env:LOCALAPPDATA "BillBadshah"
New-Item -ItemType Directory -Path $installDir -Force | Out-Null
$batTarget = Join-Path $installDir "BillBadshah-USB-Bridge.bat"
Copy-Item -LiteralPath $src -Destination $batTarget -Force

$startupDir = [Environment]::GetFolderPath('Startup')
$vbsPath = Join-Path $startupDir "BillBadshah-USB-Printer.vbs"
$vbsContent = "Set WshShell = CreateObject(`"WScript.Shell`")`r`nWshShell.Run `"`"`"$batTarget`"`" --daemon`", 0, False`r`n"
[System.IO.File]::WriteAllText($vbsPath, $vbsContent, [System.Text.Encoding]::ASCII)

$alreadyRunning = $false
try {
  $ping = Invoke-WebRequest -Uri "http://127.0.0.1:9123/health" -UseBasicParsing -TimeoutSec 4
  if ($ping.StatusCode -eq 200) { $alreadyRunning = $true }
} catch {}

if (-not $alreadyRunning) {
  Start-Process -FilePath "wscript.exe" -ArgumentList "`"$vbsPath`""
  Start-Sleep -Seconds 3
}

$verified = $false
try {
  $chk = Invoke-WebRequest -Uri "http://127.0.0.1:9123/health" -UseBasicParsing -TimeoutSec 5
  if ($chk.StatusCode -eq 200) { $verified = $true }
} catch {}

if ($verified) {
  Write-Host "[SUCCESS] BillBadshah USB Printer Bridge is RUNNING in background!" -ForegroundColor Green
  Write-Host "[AUTO]    Added to Windows Startup ($vbsPath)" -ForegroundColor Cyan
  Write-Host "          Next time laptop restarts, it starts silently automatically." -ForegroundColor Cyan
  Write-Host ""
  Write-Host "Next step (1-time only):" -ForegroundColor Yellow
  Write-Host "  1. Go back to BillBadshah in Chrome/Edge."
  Write-Host "  2. Click 'Detect Connected Printer', select your PeriPeri / USB printer, and test print."
  Write-Host "  3. You can close this window now — you will NEVER need to run this file again!"
} else {
  Write-Host "[WARN] Bridge installed to Startup, starting background service..." -ForegroundColor Yellow
  Start-Process -FilePath "wscript.exe" -ArgumentList "`"$vbsPath`""
  Write-Host "Wait 3 seconds, then click 'Detect Connected Printer' in Chrome/Edge." -ForegroundColor Yellow
}

#__DAEMON_START__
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
  $defaultName = ''
  try {
    $deviceValue = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -ErrorAction SilentlyContinue).Device
    if ($deviceValue) { $defaultName = ([string]$deviceValue).Split(',')[0] }
  } catch {}
  $printers = @(Get-Printer | ForEach-Object {
    $statusText = 'Ready'
    try {
      if ($_.PrinterStatus -and $_.PrinterStatus.ToString() -ne 'Normal') {
        $statusText = $_.PrinterStatus.ToString()
      }
    } catch {}
    [pscustomobject]@{
      Name = $_.Name
      DriverName = $_.DriverName
      PortName = $_.PortName
      Default = ($_.Name -eq $defaultName)
      PrinterStatus = $statusText
    }
  })
  return @{ supported = $true; bridge = $true; printers = $printers; usbDevices = @() } | ConvertTo-Json -Depth 4 -Compress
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
try {
  $listener.Start()
} catch {
  # Another background instance already owns port 9123
  exit 0
}

while ($listener.IsListening) {
  try {
    $ctx = $listener.GetContext()
    $req = $ctx.Request
    $res = $ctx.Response

    $origin = $req.Headers["Origin"]
    if ([string]::IsNullOrWhiteSpace($origin)) { $origin = "*" }
    $res.Headers.Add("Access-Control-Allow-Origin", $origin)
    $res.Headers.Add("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    $res.Headers.Add("Access-Control-Allow-Headers", "Content-Type, Accept")
    $res.Headers.Add("Access-Control-Allow-Private-Network", "true")
    $res.Headers.Add("Vary", "Origin")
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
      if ($req.HttpMethod -eq "GET" -and $path -eq "/health") {
        $outJson = '{"ok":true,"bridge":true}'
      } elseif ($req.HttpMethod -eq "GET" -and ($path -eq "/printers" -or $path -eq "")) {
        $outJson = Get-PrintersPayload
      } elseif ($req.HttpMethod -eq "POST" -and $path -eq "/print") {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $bodyRaw = $reader.ReadToEnd()
        $job = $bodyRaw | ConvertFrom-Json
        Invoke-BridgePrint $job
        $outJson = (@{ ok = $true; printerName = $job.printerName } | ConvertTo-Json -Compress)
      } else {
        $status = 404
        $outJson = '{"error":"Not found"}'
      }
    } catch {
      $status = 500
      $errMsg = $_.Exception.Message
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
