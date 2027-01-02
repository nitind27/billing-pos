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
  Write-Host "  2. Click 'Printer' -> enter your Printer Model # or click 'Auto-Connect & Install Driver', then test print."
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

Add-Type -TypeDefinition @"
using System;
using System.IO;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
public static class BbUsbProbe {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr sa, uint disposition, uint flags, IntPtr template);
  static byte[] ReadSome(FileStream fs, int timeoutMs) {
    byte[] buf = new byte[512];
    var t = fs.ReadAsync(buf, 0, buf.Length);
    try {
      if (!t.Wait(timeoutMs)) return null;
    } catch {
      return null;
    }
    byte[] r = new byte[t.Result];
    Array.Copy(buf, r, t.Result);
    return r;
  }
  // Late replies from an earlier query stay in the printer's IN buffer, so drain before asking.
  public static byte[] Query(string devicePath, byte[] command, int timeoutMs) {
    SafeFileHandle h = CreateFile(devicePath, 0xC0000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero);
    if (h.IsInvalid) throw new Exception("USB open failed (" + Marshal.GetLastWin32Error() + ")");
    using (FileStream fs = new FileStream(h, FileAccess.ReadWrite, 1, true)) {
      for (int i = 0; i < 8; i++) {
        byte[] stale = ReadSome(fs, 250);
        if (stale == null || stale.Length == 0) break;
      }
    }
    h = CreateFile(devicePath, 0xC0000000, 3, IntPtr.Zero, 3, 0x40000000, IntPtr.Zero);
    if (h.IsInvalid) throw new Exception("USB open failed (" + Marshal.GetLastWin32Error() + ")");
    using (FileStream fs = new FileStream(h, FileAccess.ReadWrite, 1, true)) {
      fs.Write(command, 0, command.Length);
      fs.Flush();
      byte[] first = ReadSome(fs, timeoutMs);
      if (first == null) return new byte[0];
      var all = new MemoryStream();
      all.Write(first, 0, first.Length);
      for (int i = 0; i < 4; i++) {
        byte[] more = ReadSome(fs, 200);
        if (more == null || more.Length == 0) break;
        all.Write(more, 0, more.Length);
      }
      return all.ToArray();
    }
  }
}
"@

function Get-PrintersPayload {
  $defaultName = ''
  try {
    $deviceValue = (Get-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -ErrorAction SilentlyContinue).Device
    if ($deviceValue) { $defaultName = ([string]$deviceValue).Split(',')[0] }
  } catch {}
  $printers = @(Get-Printer -ErrorAction SilentlyContinue | ForEach-Object {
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
  $usbDevices = @(Get-CimInstance -ClassName Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object {
    $_.PNPClass -in @('Printer','PrintQueue','Ports','USB') -and (
      $_.DeviceID -match '^USBPRINT\\' -or
      $_.Name -match 'Print|POS|Thermal|Receipt|Barcode|Peri|4B-|Xprinter|XP-|TVS|RP-3|LP-4|Epson|TM-T|Everycom|EC-|Rongta|RP\d|Gprinter|GP-|Rugtek|Hoin|Retsol|Shreyans|Posiflex|TSC|TE244|Zebra|Sunmi|Goojprt|CH340|CP210|Prolific|Serial'
    )
  } | Select-Object -First 25 | ForEach-Object {
    $did = [string]$_.DeviceID
    $vid = $null; $pidVal = $null
    if ($did -match 'VID_([0-9A-Fa-f]{4})') { $vid = $Matches[1].ToUpper() }
    if ($did -match 'PID_([0-9A-Fa-f]{4})') { $pidVal = $Matches[1].ToUpper() }
    $comPort = $null
    if ([string]$_.Name -match '\((COM\d+)\)') { $comPort = $Matches[1] }
    $hasDrv = ([string]$_.Status -eq 'OK') -or -not [string]::IsNullOrWhiteSpace([string]$_.Service)
    [pscustomobject]@{
      friendlyName = [string]$_.Name
      pnpClass = [string]$_.PNPClass
      instanceId = $did
      vid = $vid
      pid = $pidVal
      portName = $comPort
      hasDriver = [bool]$hasDrv
      present = ([string]$_.Present -ne 'False')
      status = [string]$_.Status
    }
  })
  return @{ supported = $true; bridge = $true; printers = $printers; usbDevices = $usbDevices } | ConvertTo-Json -Depth 4 -Compress
}

function Invoke-BridgeAutoSetup($job) {
  $model = [string]$job.modelName
  $prefQueue = [string]$job.preferredQueue
  $reqPort = [string]$job.portName
  $allPrinters = @(Get-Printer -ErrorAction SilentlyContinue)
  $usable = @($allPrinters | Where-Object { $_.Name -notmatch 'OneNote|Print to PDF|XPS|Fax|Adobe PDF|PDF24|Foxit|CutePDF' })

  $chosen = $null
  if (-not [string]::IsNullOrWhiteSpace($prefQueue)) {
    $chosen = $usable | Where-Object { $_.Name -eq $prefQueue } | Select-Object -First 1
  }
  if (-not $chosen -and -not [string]::IsNullOrWhiteSpace($model)) {
    $tokens = @($model.ToLower() -split '[\s\-_/]+' | Where-Object { $_.Length -ge 2 })
    $bestScore = 0
    foreach ($p in $usable) {
      $hay = ($p.Name + ' ' + $p.DriverName + ' ' + $p.PortName).ToLower()
      $sc = 0
      foreach ($t in $tokens) { if ($hay.Contains($t)) { $sc += 40 } }
      if ($p.PortName -match '^USB\d+') { $sc += 20 }
      if ($sc -gt $bestScore -and $sc -ge 40) { $bestScore = $sc; $chosen = $p }
    }
  }
  if (-not $chosen -and -not [string]::IsNullOrWhiteSpace($reqPort)) {
    $chosen = $usable | Where-Object { $_.PortName -ieq $reqPort } | Select-Object -First 1
  }
  if ($chosen) {
    return @{
      ok = $true
      printerName = [string]$chosen.Name
      portName = [string]$chosen.PortName
      driverName = [string]$chosen.DriverName
      autoCreated = $false
      message = "Connected to Windows printer `"$($chosen.Name)`" on $($chosen.PortName)."
    }
  }

  try { Start-Process -FilePath 'pnputil.exe' -ArgumentList '/scan-devices' -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue } catch {}
  $targetPort = $reqPort.Trim()
  if ([string]::IsNullOrWhiteSpace($targetPort)) {
    $u = @($usable | Where-Object { $_.PortName -match '^USB\d+$' })
    if ($u.Count -gt 0) { $targetPort = $u[0].PortName }
  }
  if ([string]::IsNullOrWhiteSpace($targetPort)) {
    $classKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceClasses\{28d78fad-5a12-11d1-ae5b-0000f803a8c2}'
    foreach ($iface in @(Get-ChildItem -LiteralPath $classKey -ErrorAction SilentlyContinue)) {
      $dp = Get-ItemProperty -LiteralPath (Join-Path $iface.PSPath '#\Device Parameters') -ErrorAction SilentlyContinue
      if ($dp -and $dp.'Base Name' -eq 'USB' -and $dp.'Port Number') {
        $targetPort = 'USB' + ([int]$dp.'Port Number').ToString('000')
        break
      }
    }
  }
  if ([string]::IsNullOrWhiteSpace($targetPort)) {
    $comDev = Get-CimInstance -ClassName Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object { $_.PNPClass -eq 'Ports' -and $_.Status -eq 'OK' -and $_.Name -match '\((COM\d+)\)' } | Select-Object -First 1
    if ($comDev -and $comDev.Name -match '\((COM\d+)\)') { $targetPort = $Matches[1] + ':' }
  }
  if ([string]::IsNullOrWhiteSpace($targetPort)) {
    throw "No active USB or COM printer port detected. Plug in the printer USB cable and turn ON power."
  }
  if ($targetPort -match '^COM\d+$') { $targetPort = $targetPort + ':' }
  if (-not (Get-PrinterPort -Name $targetPort -ErrorAction SilentlyContinue)) {
    Add-PrinterPort -Name $targetPort -ErrorAction Stop
  }
  $drv = 'Generic / Text Only'
  if (-not (Get-PrinterDriver -Name $drv -ErrorAction SilentlyContinue)) {
    Add-PrinterDriver -Name $drv -ErrorAction Stop
  }
  $newName = if (-not [string]::IsNullOrWhiteSpace($prefQueue)) { $prefQueue.Trim() } elseif (-not [string]::IsNullOrWhiteSpace($model)) { ($model -replace '[\\/:*?"<>|]', ' ').Trim() } else { "BillBadshah Thermal ($targetPort)" }
  if ($newName.Length -gt 64) { $newName = $newName.Substring(0, 64).Trim() }
  if (Get-Printer -Name $newName -ErrorAction SilentlyContinue) { $newName = "$newName ($($targetPort.TrimEnd(':')))" }
  Add-Printer -Name $newName -DriverName $drv -PortName $targetPort -ErrorAction Stop
  return @{
    ok = $true
    printerName = $newName
    portName = $targetPort
    driverName = $drv
    autoCreated = $true
    message = "Auto-installed & connected `"$newName`" via Windows RAW driver on $targetPort."
  }
}

function Test-IsTsplPrinter([string]$printerName) {
  return $printerName -match '4BARCODE|4B-\d{4}|TSPL|\bTSC\b|TE244|TTP-244|XP-365B|XP-420B|LP-46|GP-1324|GP-1924|ZDesigner'
}

function Get-PrinterUsbDevicePath([string]$printerName) {
  $printer = Get-Printer -Name $printerName -ErrorAction SilentlyContinue
  if (-not $printer -or $printer.PortName -notmatch '^USB(\d+)$') { return $null }
  $portNumber = [int]$Matches[1]
  $classKey = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceClasses\{28d78fad-5a12-11d1-ae5b-0000f803a8c2}'
  foreach ($iface in @(Get-ChildItem -LiteralPath $classKey -ErrorAction SilentlyContinue)) {
    $params = Get-ItemProperty -LiteralPath (Join-Path $iface.PSPath '#\Device Parameters') -ErrorAction SilentlyContinue
    if (-not $params -or $params.'Base Name' -ne 'USB' -or [int]$params.'Port Number' -ne $portNumber) { continue }
    $instanceId = ($iface.PSChildName -replace '^##\?#', '' -replace '#\{[^}]+\}$', '') -replace '#', '\'
    $dev = Get-PnpDevice -InstanceId $instanceId -ErrorAction SilentlyContinue
    if ($dev -and -not $dev.Present) { throw "Printer USB se connected nahi hai ya OFF hai. Printer ON karke USB lagaiye." }
    return ('\\?\' + ($iface.PSChildName -replace '^##\?#', ''))
  }
  return $null
}

# Dual-mode label/receipt printers switch language by paper type, so ask the printer itself.
function Get-PrinterLanguage([string]$printerName) {
  $path = Get-PrinterUsbDevicePath $printerName
  if (-not $path) { return 'UNKNOWN' }
  try {
    # ESC/POS real-time status: exactly 1 byte shaped 0xx1xx10.
    $reply = [BbUsbProbe]::Query($path, [byte[]](0x10, 0x04, 0x01), 2000)
    if ($reply.Length -gt 0) {
      if ($reply.Length -eq 1 -and (($reply[0] -band 0x93) -eq 0x12)) { return 'ESCPOS' }
      if ($reply[0] -eq 0x02) { return 'ZPL' }
      return 'UNKNOWN'
    }
    # TSPL status: exactly 1 byte. Harmless in ESC/POS (it is a print-mode select).
    $reply = [BbUsbProbe]::Query($path, [byte[]](0x1B, 0x21, 0x3F), 2000)
    if ($reply.Length -eq 1) { return 'TSPL' }
    if ($reply.Length -gt 0 -and $reply[0] -eq 0x02) { return 'ZPL' }
    if ($reply.Length -gt 0) { return 'UNKNOWN' }
    # ZPL host status answers as STX ... ETX CRLF blocks.
    $reply = [BbUsbProbe]::Query($path, [Text.Encoding]::ASCII.GetBytes("~HS`r`n"), 2500)
    if ($reply.Length -gt 0 -and $reply[0] -eq 0x02) { return 'ZPL' }
    if ($reply.Length -gt 0) { return 'UNKNOWN' }
  } catch {
    return 'UNKNOWN'
  }
  # USB opened fine but neither ESC/POS nor TSPL status answered (some label firmwares stay silent).
  return 'NO_REPLY'
}

$script:LabelModeHelp = "Printer abhi Receipt (ESC) mode me hai. Label ke liye: printer ON -> Setting 3 baar -> Feed 3 baar -> Setting dabate rahein jab tak EZD (Label) mode aaye -> Setting dabakar confirm. Label roll lagakar phir Print karein."

function Get-LabelShiftDots($job) {
  $x = if ($null -ne $job.offsetXMm) { [double]$job.offsetXMm } else { 0 }
  $y = if ($null -ne $job.offsetYMm) { [double]$job.offsetYMm } else { 0 }
  return @{
    X = [int][Math]::Round([Math]::Min(15, [Math]::Max(0, $x)) * 8)
    Y = [int][Math]::Round([Math]::Min(5, [Math]::Max(-5, $y)) * 8)
  }
}

function New-TsplLabelBytes($job) {
  $widthMm = [double]$job.widthMm
  $heightMm = [double]$job.heightMm
  $gapMm = if ($null -ne $job.gapMm) { [double]$job.gapMm } else { 2 }
  if ($widthMm -lt 10 -or $widthMm -gt 110 -or $heightMm -lt 8 -or $heightMm -gt 300) {
    throw "Label size galat hai ($widthMm x $heightMm mm)."
  }
  $inv = [Globalization.CultureInfo]::InvariantCulture
  $shift = Get-LabelShiftDots $job
  $ms = New-Object System.IO.MemoryStream
  $header = @(
    'SET CUTTER OFF',
    'SET TEAR ON',
    'DIRECTION 0,0',
    ('REFERENCE {0},0' -f $shift.X),
    ('SHIFT {0}' -f $shift.Y),
    'OFFSET 0.00 mm',
    ('GAP {0} mm,0 mm' -f $gapMm.ToString('0.##', $inv)),
    ('SIZE {0} mm,{1} mm' -f $widthMm.ToString('0.##', $inv), $heightMm.ToString('0.##', $inv))
  )
  if ($job.density) { $header += ('DENSITY {0}' -f [Math]::Min(15, [Math]::Max(1, [int]$job.density))) }
  $headerBytes = [Text.Encoding]::ASCII.GetBytes(($header -join "`r`n") + "`r`n")
  $ms.Write($headerBytes, 0, $headerBytes.Length)
  $total = 0
  foreach ($row in @($job.rows)) {
    $copies = [Math]::Max(1, [Math]::Min(500, [int]$row.copies))
    $total += $copies
    if ($total -gt 1000) { throw "Ek baar me 1000 se zyada label nahi." }
    $pngText = ([string]$row.pngBase64) -replace '^data:image/\w+;base64,', ''
    $png = [Convert]::FromBase64String($pngText)
    $stream = New-Object System.IO.MemoryStream (, $png)
    $bmp = New-Object System.Drawing.Bitmap $stream
    try {
      $mono = Convert-BitmapToMonoBytes $bmp $false
    } finally {
      $bmp.Dispose(); $stream.Dispose()
    }
    $cmd = [Text.Encoding]::ASCII.GetBytes(("CLS`r`nBITMAP 0,0,{0},{1},0," -f $mono.WidthBytes, $mono.Height))
    $ms.Write($cmd, 0, $cmd.Length)
    $ms.Write($mono.Data, 0, $mono.Data.Length)
    $tail = [Text.Encoding]::ASCII.GetBytes(("`r`nPRINT 1,{0}`r`n" -f $copies))
    $ms.Write($tail, 0, $tail.Length)
  }
  return $ms.ToArray()
}

function New-ZplLabelBytes($job) {
  $widthMm = [double]$job.widthMm
  $heightMm = [double]$job.heightMm
  if ($widthMm -lt 10 -or $widthMm -gt 110 -or $heightMm -lt 8 -or $heightMm -gt 300) {
    throw "Label size galat hai ($widthMm x $heightMm mm)."
  }
  $gapMm = if ($null -ne $job.gapMm) { [double]$job.gapMm } else { 2 }
  $media = if ($gapMm -gt 0) { 'Y' } else { 'N' }
  $darkness = if ($job.density) { [Math]::Min(30, [Math]::Max(0, [int]$job.density * 2)) } else { 20 }
  $shift = Get-LabelShiftDots $job
  $sb = New-Object System.Text.StringBuilder
  $total = 0
  foreach ($row in @($job.rows)) {
    $copies = [Math]::Max(1, [Math]::Min(500, [int]$row.copies))
    $total += $copies
    if ($total -gt 1000) { throw "Ek baar me 1000 se zyada label nahi." }
    $pngText = ([string]$row.pngBase64) -replace '^data:image/\w+;base64,', ''
    $png = [Convert]::FromBase64String($pngText)
    $stream = New-Object System.IO.MemoryStream (, $png)
    $bmp = New-Object System.Drawing.Bitmap $stream
    try {
      $mono = Convert-BitmapToMonoBytes $bmp $true
    } finally {
      $bmp.Dispose(); $stream.Dispose()
    }
    $hex = [BitConverter]::ToString($mono.Data).Replace('-', '')
    $len = $mono.Data.Length
    [void]$sb.Append("~SD$darkness`r`n")
    $pw = [Math]::Min(576, $mono.WidthBytes * 8 + $shift.X)
    [void]$sb.Append("^XA^MTD^MN$media^PW$pw^LL$($mono.Height)^LH$($shift.X),0^LT$($shift.Y)`r`n")
    [void]$sb.Append("^FO0,0^GFA,$len,$len,$($mono.WidthBytes),$hex^FS`r`n")
    [void]$sb.Append("^PQ$copies^XZ`r`n")
  }
  return [Text.Encoding]::ASCII.GetBytes($sb.ToString())
}

function Invoke-BridgeLabelPrint($job) {
  $printerName = [string]$job.printerName
  if ([string]::IsNullOrWhiteSpace($printerName)) { throw "No printerName provided." }
  if (-not (Test-IsTsplPrinter $printerName)) {
    throw "Label sticker print requires a TSPL/ZPL barcode label printer (e.g. 4BARCODE, TSC TE244, XP-365B, TVS LP-46). Use A4 hang-tag print for regular printers."
  }
  $language = if ($job.previewOnly -and $job.forceLanguage) { [string]$job.forceLanguage } else { Get-PrinterLanguage $printerName }
  $script:LastPrinterLanguage = $language
  if ($language -eq 'ESCPOS') { throw $script:LabelModeHelp }
  if ($language -eq 'NO_REPLY') {
    if (-not $job.confirmMode) {
      throw "MODE_CONFIRM|Printer ne apna mode nahi bataya. Kya printer Label (EZD) mode me hai aur label roll laga hai?"
    }
    # The PeriPeri label mode is EZD (ZPL).
    $language = 'ZPL'
    $script:LastPrinterLanguage = 'ZPL'
  }
  if ($language -ne 'TSPL' -and $language -ne 'ZPL') {
    throw "Printer se connection check nahi ho paya. USB cable aur printer ON check karke dobara try karein."
  }
  if ($job.calibrateOnly) {
    $cmd = if ($language -eq 'ZPL') { "~JC`r`n" } else { "GAPDETECT`r`n" }
    $payload = [Text.Encoding]::ASCII.GetBytes($cmd)
  } else {
    if (@($job.rows).Count -eq 0) { throw "Print karne ke liye koi label nahi." }
    $payload = if ($language -eq 'ZPL') { New-ZplLabelBytes $job } else { New-TsplLabelBytes $job }
  }
  if ($job.previewOnly) {
    [IO.File]::WriteAllBytes((Join-Path $env:TEMP 'billbadshah-last-labels.prn'), $payload)
    return
  }
  try {
    [IO.File]::WriteAllBytes((Join-Path $env:TEMP 'billbadshah-last-labels-sent.prn'), $payload)
    $firstRow = @($job.rows) | Select-Object -First 1
    if ($firstRow -and $firstRow.pngBase64) {
      $firstPng = ([string]$firstRow.pngBase64) -replace '^data:image/\w+;base64,', ''
      [IO.File]::WriteAllBytes((Join-Path $env:TEMP 'billbadshah-last-label-sent.png'), [Convert]::FromBase64String($firstPng))
    }
  } catch {}
  [BbRawSpoolPrinter]::SendBytes($printerName, $payload)
}

function ConvertTo-TsplSafe([string]$text) {
  if ($null -eq $text) { return ' ' }
  $t = $text.Replace([string][char]0x20B9, 'Rs.')
  $t = [regex]::Replace($t, '[^\x20-\x7E]', ' ')
  $t = $t.Replace('\', '/').Replace('"', "'").Trim()
  if ([string]::IsNullOrWhiteSpace($t)) { return ' ' }
  return $t
}

function ConvertTo-ReceiptText([string]$text) {
  if ($null -eq $text) { return '' }
  $t = $text.Replace([string][char]0x20B9, 'Rs.')
  $t = $t.Replace([string][char]0x20A8, 'Rs.')
  return $t
}

function Get-ReceiptPaperWidthMm($job) {
  # Printable width in mm, as saved once in the POS printer settings. 3 inch heads max out at 72mm (576 dots).
  $requested = 0
  if ($job.paperWidthMm) { $requested = [int][Math]::Round([double]$job.paperWidthMm) }
  elseif ($job.widthHundredths) { $requested = [int][Math]::Round([double]$job.widthHundredths * 0.254) }
  if ($requested -le 0) { return 72 }
  return [Math]::Min(72, [Math]::Max(40, $requested))
}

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
    while ($g.MeasureString($cell, $useFont).Width -gt ($cw - 2) -and $useFont.Size -gt 6.5) {
      $useFont = New-Object System.Drawing.Font($useFont.FontFamily, ($useFont.Size - 0.5), $useFont.Style, $useFont.Unit)
    }
    $rect = New-Object System.Drawing.RectangleF $cx, $y, $cw, $h
    $g.DrawString($cell, $useFont, [System.Drawing.Brushes]::Black, $rect, $sf)
    $cx += $cw
  }
}

function New-ReceiptBitmap($job) {
  $paperWidthMm = Get-ReceiptPaperWidthMm $job
  $width = $paperWidthMm * 8
  $lines = @($job.lines)
  if ($lines.Count -eq 0) {
    $lines = @([pscustomobject]@{ text = 'BillBadshah Receipt'; bold = $true; center = $true; large = $true })
  }

  # 203 dpi: 1 px = 1 dot (0.125 mm). Arial matches grocery tax-invoice receipts.
  # Keep in sync with receiptColumnsForPaperMm() in src/lib/thermal-printer.ts.
  if ($paperWidthMm -ge 64) {
    $titleSize = 26; $bodySize = 20; $lineHeight = 26; $qrCell = 6
  } elseif ($paperWidthMm -ge 50) {
    $titleSize = 23; $bodySize = 18; $lineHeight = 24; $qrCell = 5
  } else {
    $titleSize = 20; $bodySize = 16; $lineHeight = 21; $qrCell = 4
  }
  $titleFont = New-Object System.Drawing.Font('Arial', $titleSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $boldFont = New-Object System.Drawing.Font('Arial', $bodySize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $regularFont = New-Object System.Drawing.Font('Arial', $bodySize, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
  $maxTextWidth = $width - 24

  $qrRows = @($job.qrModules | Where-Object { $_ })
  $qrSizeDots = 0
  if ($qrRows.Count -gt 0) {
    $qrSizeDots = $qrRows.Count * $qrCell
    if ($qrSizeDots -gt ($width - 32)) {
      $qrCell = [Math]::Max(3, [int][Math]::Floor(($width - 32) / $qrRows.Count))
      $qrSizeDots = $qrRows.Count * $qrCell
    }
  }
  $hasQrMarker = $false
  $measureBmp = New-Object System.Drawing.Bitmap 8, 8
  $measureG = [System.Drawing.Graphics]::FromImage($measureBmp)
  $wrapped = New-Object System.Collections.Generic.List[object]
  foreach ($ln in $lines) {
    if ($ln.qr) {
      if ($qrSizeDots -gt 0 -and -not $hasQrMarker) {
        $wrapped.Add([pscustomobject]@{ qr = $true })
        $hasQrMarker = $true
      }
      continue
    }
    $text = ConvertTo-ReceiptText ([string]$ln.text)
    $font = $regularFont
    if ($ln.large) { $font = $titleFont }
    elseif ($ln.bold) { $font = $boldFont }
    if ($ln.large -and $measureG.MeasureString($text, $font).Width -gt $maxTextWidth) { $font = $boldFont }
    if ($ln.cells -and @($ln.cells).Count -ge 2) {
      $wrapped.Add([pscustomobject]@{ text = $text; bold = [bool]$ln.bold; center = [bool]$ln.center; large = [bool]$ln.large; font = $font; cells = @($ln.cells); colWidthsPct = $ln.colWidthsPct; alignments = $ln.alignments })
      continue
    }
    if ($measureG.MeasureString($text, $font).Width -gt $maxTextWidth) { $font = $regularFont }
    if ($text -match '\s{2,}') {
      $wrapped.Add([pscustomobject]@{ text = $text; bold = [bool]$ln.bold; center = [bool]$ln.center; large = [bool]$ln.large; font = $font })
      continue
    }
    $words = @($text -split '\s+')
    $current = ''
    foreach ($word in $words) {
      $trial = if ([string]::IsNullOrWhiteSpace($current)) { $word } else { "$current $word" }
      if ($measureG.MeasureString($trial, $font).Width -le $maxTextWidth -or [string]::IsNullOrWhiteSpace($current)) {
        $current = $trial
      } else {
        $wrapped.Add([pscustomobject]@{ text = $current; bold = [bool]$ln.bold; center = [bool]$ln.center; large = [bool]$ln.large; font = $font })
        $current = $word
      }
    }
    if (-not [string]::IsNullOrWhiteSpace($current)) {
      $wrapped.Add([pscustomobject]@{ text = $current; bold = [bool]$ln.bold; center = [bool]$ln.center; large = [bool]$ln.large; font = $font })
    }
  }
  $measureG.Dispose()
  $measureBmp.Dispose()
  if ($qrSizeDots -gt 0 -and -not $hasQrMarker) { $wrapped.Add([pscustomobject]@{ qr = $true }) }

  $logoBmp = $null
  $logoBlockH = 0
  if (-not [string]::IsNullOrWhiteSpace([string]$job.logoBase64)) {
    try {
      $lTxt = ([string]$job.logoBase64) -replace '^data:image/\w+;base64,', ''
      $lBytes = [Convert]::FromBase64String($lTxt)
      $lMs = New-Object System.IO.MemoryStream (, $lBytes)
      $tmpLogo = [System.Drawing.Bitmap]::FromStream($lMs)
      $logoBmp = New-Object System.Drawing.Bitmap($tmpLogo)
      $tmpLogo.Dispose()
      $lMs.Dispose()
      $maxW = [Math]::Min(220, $width - 24)
      $scale = [Math]::Min(1.0, [Math]::Min(($maxW / [double][Math]::Max(1, $logoBmp.Width)), (88.0 / [double][Math]::Max(1, $logoBmp.Height))))
      $logoDrawW = [Math]::Max(24, [int][Math]::Round($logoBmp.Width * $scale))
      $logoDrawH = [Math]::Max(24, [int][Math]::Round($logoBmp.Height * $scale))
      $logoBlockH = $logoDrawH + 10
    } catch { $logoBmp = $null; $logoBlockH = 0 }
  }

  $qrBlock = $qrSizeDots + 24
  $height = 16 + $logoBlockH
  foreach ($ln in $wrapped) {
    if ($ln.qr) { $height += $qrBlock }
    elseif ($ln.font -eq $titleFont) { $height += $lineHeight + 8 }
    else { $height += $lineHeight }
  }
  $height += 24
  $bmp = New-Object System.Drawing.Bitmap $width, $height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::SingleBitPerPixelGridFit
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None

  $qrX = 0; $qrY = -1
  $y = 12
  if ($logoBmp -and $logoBlockH -gt 0) {
    try {
      $lx = [int][Math]::Floor(($width - $logoDrawW) / 2)
      $g.DrawImage($logoBmp, $lx, $y, $logoDrawW, $logoDrawH)
      $y += $logoBlockH
    } finally { $logoBmp.Dispose() }
  }
  foreach ($ln in $wrapped) {
    if ($ln.qr) {
      $qrX = [int][Math]::Floor(($width - $qrSizeDots) / 2)
      $qrY = $y + 12
      for ($r = 0; $r -lt $qrRows.Count; $r++) {
        $row = [string]$qrRows[$r]
        for ($c = 0; $c -lt $row.Length; $c++) {
          if ($row[$c] -eq '1') {
            $g.FillRectangle([System.Drawing.Brushes]::Black, ($qrX + ($c * $qrCell)), ($qrY + ($r * $qrCell)), $qrCell, $qrCell)
          }
        }
      }
      $y += $qrBlock
      continue
    }
    $rowH = if ($ln.font -eq $titleFont) { $lineHeight + 4 } else { $lineHeight }
    $lineText = [string]$ln.text
    if ($lineText -match '^-+$') {
      $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Black, 1)
      $midY = [int]($y + ($rowH / 2))
      $g.DrawLine($pen, 12, $midY, ($width - 12), $midY)
      $pen.Dispose()
      $y += $rowH
      continue
    }
    if ($ln.cells -and @($ln.cells).Count -ge 2) {
      Draw-ReceiptCells $g @($ln.cells | ForEach-Object { ConvertTo-ReceiptText ([string]$_) }) $ln.font 12 $y ($width - 24) $rowH $ln
    } else {
      $cells = @(Get-ReceiptCells $lineText)
      if (-not $ln.center -and $cells.Count -ge 2) {
        Draw-ReceiptCells $g $cells $ln.font 12 $y ($width - 24) $rowH $ln
      } else {
        $sf = New-Object System.Drawing.StringFormat
        $sf.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
        $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
        if ($ln.center) { $sf.Alignment = [System.Drawing.StringAlignment]::Center }
        else { $sf.Alignment = [System.Drawing.StringAlignment]::Near }
        $rect = New-Object System.Drawing.RectangleF 12, $y, ($width - 24), $rowH
        $g.DrawString([string]$ln.text, $ln.font, [System.Drawing.Brushes]::Black, $rect, $sf)
      }
    }
    $y += $rowH
  }

  $g.Dispose()
  $titleFont.Dispose()
  $boldFont.Dispose()
  $regularFont.Dispose()

  $previewPath = Join-Path $env:TEMP 'billbadshah-last-receipt.png'
  try { $bmp.Save($previewPath, [System.Drawing.Imaging.ImageFormat]::Png) } catch {}
  return $bmp
}

function Convert-BitmapToMonoBytes($bmp, [bool]$blackIsOne) {
  $width = $bmp.Width
  $height = $bmp.Height
  $widthBytes = [int][Math]::Ceiling($width / 8.0)
  $mono = New-Object byte[] ($widthBytes * $height)
  # TSPL BITMAP: 0 = black dot. ESC/POS raster: 1 = black dot.
  if (-not $blackIsOne) {
    for ($i = 0; $i -lt $mono.Length; $i++) { $mono[$i] = 255 }
  }
  $rect = New-Object System.Drawing.Rectangle 0, 0, $width, $height
  $bits = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  try {
    $stride = $bits.Stride
    $raw = New-Object byte[] ($stride * $height)
    [Runtime.InteropServices.Marshal]::Copy($bits.Scan0, $raw, 0, $raw.Length)
    for ($y = 0; $y -lt $height; $y++) {
      for ($x = 0; $x -lt $width; $x++) {
        $i = ($y * $stride) + ($x * 3)
        $sum = [int]$raw[$i] + [int]$raw[$i + 1] + [int]$raw[$i + 2]
        if ($sum -lt 645) {
          $byteIndex = ($y * $widthBytes) + [int][Math]::Floor($x / 8)
          $bit = 7 - ($x % 8)
          if ($blackIsOne) {
            $mono[$byteIndex] = $mono[$byteIndex] -bor (1 -shl $bit)
          } else {
            $mask = 255 -bxor (1 -shl $bit)
            $mono[$byteIndex] = $mono[$byteIndex] -band $mask
          }
        }
      }
    }
  } finally {
    $bmp.UnlockBits($bits)
  }
  return @{ WidthBytes = $widthBytes; Height = $height; Data = $mono }
}

function New-TsplBitmapReceiptBytes($job) {
  $bmp = New-ReceiptBitmap $job
  try {
    $mono = Convert-BitmapToMonoBytes $bmp $false
    $widthMm = Get-ReceiptPaperWidthMm $job
    $heightMm = [Math]::Max(30, [int][Math]::Ceiling($bmp.Height / 8.0))
    # Same command layout the official 4BARCODE driver emits, but GAP 0 = continuous (plain) roll.
    $header = @(
      'SET CUTTER OFF',
      'SET TEAR ON',
      'DIRECTION 0,0',
      'REFERENCE 0,0',
      'OFFSET 0.00 mm',
      'GAP 0 mm,0 mm',
      "SIZE $widthMm mm,$heightMm mm",
      'CLS',
      ("BITMAP 0,0,{0},{1},0," -f $mono.WidthBytes, $mono.Height)
    ) -join "`r`n"
    $footer = "`r`nPRINT 1,1`r`n"
    $headerBytes = [Text.Encoding]::ASCII.GetBytes($header)
    $footerBytes = [Text.Encoding]::ASCII.GetBytes($footer)
    $payload = New-Object byte[] ($headerBytes.Length + $mono.Data.Length + $footerBytes.Length)
    [Buffer]::BlockCopy($headerBytes, 0, $payload, 0, $headerBytes.Length)
    [Buffer]::BlockCopy($mono.Data, 0, $payload, $headerBytes.Length, $mono.Data.Length)
    [Buffer]::BlockCopy($footerBytes, 0, $payload, $headerBytes.Length + $mono.Data.Length, $footerBytes.Length)
    return $payload
  } finally {
    $bmp.Dispose()
  }
}

function New-EscPosRasterReceiptBytes($job) {
  $bmp = New-ReceiptBitmap $job
  try {
    $mono = Convert-BitmapToMonoBytes $bmp $true
    $ms = New-Object System.IO.MemoryStream
    $init = [byte[]](0x1B, 0x40, 0x1B, 0x61, 0x00)
    $ms.Write($init, 0, $init.Length)
    $band = 128
    for ($row = 0; $row -lt $mono.Height; $row += $band) {
      $rows = [Math]::Min($band, $mono.Height - $row)
      $hdr = [byte[]](0x1D, 0x76, 0x30, 0x00, ($mono.WidthBytes -band 0xFF), (($mono.WidthBytes -shr 8) -band 0xFF), ($rows -band 0xFF), (($rows -shr 8) -band 0xFF))
      $ms.Write($hdr, 0, $hdr.Length)
      $ms.Write($mono.Data, $row * $mono.WidthBytes, $rows * $mono.WidthBytes)
    }
    $tail = [byte[]](0x1B, 0x64, 0x04)
    $ms.Write($tail, 0, $tail.Length)
    return $ms.ToArray()
  } finally {
    $bmp.Dispose()
  }
}

function Invoke-BridgePrint($job) {
  $printerName = [string]$job.printerName
  if ([string]::IsNullOrWhiteSpace($printerName)) {
    throw "No printerName provided."
  }
  # Label-driver printers (4BARCODE/TSPL): never go through the Windows driver for bills,
  # its default media is gap labels and it feeds a plain roll looking for the gap.
  if ((Test-IsTsplPrinter $printerName) -and @($job.lines).Count -gt 0) {
    $language = if ($job.previewOnly -and $job.forceLanguage) { [string]$job.forceLanguage } else { Get-PrinterLanguage $printerName }
    $script:LastPrinterLanguage = $language
    if ($language -eq 'NO_REPLY') {
      if (-not $job.confirmMode) {
        throw "MODE_CONFIRM|Printer ne apna mode nahi bataya. Kya printer Receipt (ESC) mode me hai aur plain bill roll laga hai?"
      }
      $language = 'ESCPOS'
    }
    if ($language -eq 'ZPL') {
      throw "Printer abhi Label (EZD) mode me hai. Bill ke liye: plain bill roll lagaiye aur printer ko Receipt (ESC) mode me karein (Setting 3 baar -> Feed 3 baar -> Setting jab tak ESC aaye -> Setting se confirm)."
    }
    if ($language -eq 'ESCPOS') { $payload = New-EscPosRasterReceiptBytes $job }
    elseif ($language -eq 'TSPL') { $payload = New-TsplBitmapReceiptBytes $job }
    else {
      throw "Printer mode detect nahi hua. Printer ON karke USB check kijiye, phir dobara print kijiye. (Paper bachane ke liye print roka gaya.)"
    }
    if ($job.previewOnly) {
      [IO.File]::WriteAllBytes((Join-Path $env:TEMP 'billbadshah-last-receipt.prn'), $payload)
      return
    }
    [BbRawSpoolPrinter]::SendBytes($printerName, $payload)
    return
  }
  if ($job.previewOnly) { return }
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
  $largeSize = $baseSize + 2.2
  $subSize = [float][Math]::Max(6.8, $baseSize - 0.8)
  $regularFont = New-Object System.Drawing.Font("Arial", $baseSize, [System.Drawing.FontStyle]::Regular)
  $boldFont = New-Object System.Drawing.Font("Arial", $baseSize, [System.Drawing.FontStyle]::Bold)
  $largeFont = New-Object System.Drawing.Font("Arial", $largeSize, [System.Drawing.FontStyle]::Bold)
  $subFont = New-Object System.Drawing.Font("Arial", $subSize, [System.Drawing.FontStyle]::Regular)

  $paperW = if ($job.widthHundredths) { [int]$job.widthHundredths } else { 216 }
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
      $maxW = [float][Math]::Max(48, $paperW - 16)
      $scale = [Math]::Min(1.0, [Math]::Min(($maxW / [double][Math]::Max(1, $gdiLogoBmp.Width)), (84.0 / [double][Math]::Max(1, $gdiLogoBmp.Height))))
      $gdiLogoW = [float]([Math]::Max(20, $gdiLogoBmp.Width * $scale))
      $gdiLogoH = [float]([Math]::Max(20, $gdiLogoBmp.Height * $scale))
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
  $linesArr = @($job.lines)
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
  $padX = [float]6
  $w = [float][Math]::Max(60, ($paperW - 14))
  $mBmp = New-Object System.Drawing.Bitmap 8, 8
  $mG = [System.Drawing.Graphics]::FromImage($mBmp)
  $renderQueue = New-Object System.Collections.Generic.List[object]
  $totalBodyH = [float]8
  if ($gdiLogoBmp -and $gdiLogoH -gt 0) { $totalBodyH += $gdiLogoH + 6 }
  $preQrAdded = $false
  foreach ($ln in $linesArr) {
    if ($ln.qr) {
      if ($qrRows.Count -gt 0 -and -not $preQrAdded) {
        $preQrAdded = $true
        $renderQueue.Add([pscustomobject]@{ kind = 'qr'; rowH = ($gdiQrSize + 12) })
        $totalBodyH += ($gdiQrSize + 12)
      }
      continue
    }
    $f = $regularFont
    if ($ln.large) { $f = $largeFont }
    elseif ($ln.bold) { $f = $boldFont }
    elseif ($ln.small) { $f = $subFont }
    $rowH = [float][Math]::Max(12, [Math]::Ceiling($f.GetHeight($mG) + 2))
    $lineText = ConvertTo-ReceiptText ([string]$ln.text)
    if ($lineText -match '^-+$') {
      $sepH = [float]9
      $renderQueue.Add([pscustomobject]@{ kind = 'sep'; rowH = $sepH })
      $totalBodyH += $sepH
      continue
    }
    if ($ln.cells -and @($ln.cells).Count -ge 2) {
      $cleanCells = @($ln.cells | ForEach-Object { ConvertTo-ReceiptText ([string]$_) })
      $renderQueue.Add([pscustomobject]@{ kind = 'cells'; font = $f; cells = $cleanCells; src = $ln; rowH = $rowH })
      $totalBodyH += $rowH
      continue
    }
    $legacyCells = @(Get-ReceiptCells $lineText)
    if (-not $ln.center -and $legacyCells.Count -ge 2) {
      $renderQueue.Add([pscustomobject]@{ kind = 'cells'; font = $f; cells = $legacyCells; src = $ln; rowH = $rowH })
      $totalBodyH += $rowH
      continue
    }
    if ([string]::IsNullOrWhiteSpace($lineText)) {
      $renderQueue.Add([pscustomobject]@{ kind = 'text'; text = ''; font = $f; center = [bool]$ln.center; rowH = [float]7 })
      $totalBodyH += 7
      continue
    }
    $words = @($lineText -split '\s+' | Where-Object { $_ })
    $cur = ''
    foreach ($word in $words) {
      $trial = if ([string]::IsNullOrWhiteSpace($cur)) { $word } else { "$cur $word" }
      if ($mG.MeasureString($trial, $f).Width -le $w -or [string]::IsNullOrWhiteSpace($cur)) {
        $cur = $trial
      } else {
        $renderQueue.Add([pscustomobject]@{ kind = 'text'; text = $cur; font = $f; center = [bool]$ln.center; rowH = $rowH })
        $totalBodyH += $rowH
        $cur = $word
      }
    }
    if (-not [string]::IsNullOrWhiteSpace($cur)) {
      $renderQueue.Add([pscustomobject]@{ kind = 'text'; text = $cur; font = $f; center = [bool]$ln.center; rowH = $rowH })
      $totalBodyH += $rowH
    }
  }
  if ($qrRows.Count -gt 0 -and -not $preQrAdded) {
    $renderQueue.Add([pscustomobject]@{ kind = 'qr'; rowH = ($gdiQrSize + 12) })
    $totalBodyH += ($gdiQrSize + 12)
  }
  $mG.Dispose()
  $mBmp.Dispose()
  $estHeight = [Math]::Max(180, [int][Math]::Ceiling($totalBodyH + 34))
  $pd.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize("BillBadshahReceipt", $paperW, $estHeight)
  $pd.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(6, 6, 6, 10)

  $pd.add_PrintPage({
    param($sender, $ev)
    $g = $ev.Graphics
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::None
    $y = [float]6
    if ($gdiLogoBmp -and $gdiLogoH -gt 0) {
      $lx = [float][Math]::Max($padX, $padX + (($w - $gdiLogoW) / 2))
      $g.DrawImage($gdiLogoBmp, $lx, $y, $gdiLogoW, $gdiLogoH)
      $y += $gdiLogoH + 5
    }
    foreach ($item in $renderQueue) {
      $rowH = [float]$item.rowH
      if ($item.kind -eq 'qr') {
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
        $y += $rowH
        continue
      }
      if ($item.kind -eq 'sep') {
        $pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::Black, 1)
        $midY = [int]($y + ($rowH / 2))
        $g.DrawLine($pen, $padX, $midY, ($w + $padX), $midY)
        $pen.Dispose()
        $y += $rowH
        continue
      }
      if ($item.kind -eq 'cells') {
        Draw-ReceiptCells $g $item.cells $item.font $padX $y $w $rowH $item.src
        $y += $rowH
        continue
      }
      if (-not [string]::IsNullOrWhiteSpace([string]$item.text)) {
        $sf = New-Object System.Drawing.StringFormat
        $sf.FormatFlags = [System.Drawing.StringFormatFlags]::NoWrap
        $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
        $sf.Alignment = if ($item.center) { [System.Drawing.StringAlignment]::Center } else { [System.Drawing.StringAlignment]::Near }
        $rect = New-Object System.Drawing.RectangleF($padX, $y, $w, $rowH)
        $g.DrawString([string]$item.text, $item.font, [System.Drawing.Brushes]::Black, $rect, $sf)
      }
      $y += $rowH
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
        $outJson = '{"ok":true,"bridge":true,"version":10,"modeDetect":true,"labels":true,"modeConfirm":true,"zpl":true,"autoSetup":true,"qrGdi":true}'
      } elseif ($req.HttpMethod -eq "GET" -and ($path -eq "/printers" -or $path -eq "")) {
        $outJson = Get-PrintersPayload
      } elseif ($req.HttpMethod -eq "POST" -and $path -eq "/setup-printer") {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $job = $reader.ReadToEnd() | ConvertFrom-Json
        $outJson = (Invoke-BridgeAutoSetup $job) | ConvertTo-Json -Compress
      } elseif ($req.HttpMethod -eq "POST" -and $path -eq "/print") {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $bodyRaw = $reader.ReadToEnd()
        $job = $bodyRaw | ConvertFrom-Json
        $script:LastPrinterLanguage = $null
        Invoke-BridgePrint $job
        $outJson = (@{ ok = $true; printerName = $job.printerName; language = $script:LastPrinterLanguage } | ConvertTo-Json -Compress)
      } elseif ($req.HttpMethod -eq "POST" -and $path -eq "/print-labels") {
        $reader = New-Object System.IO.StreamReader($req.InputStream, [System.Text.Encoding]::UTF8)
        $job = $reader.ReadToEnd() | ConvertFrom-Json
        $script:LastPrinterLanguage = $null
        Invoke-BridgeLabelPrint $job
        $outJson = (@{ ok = $true; printerName = $job.printerName; language = $script:LastPrinterLanguage } | ConvertTo-Json -Compress)
      } elseif ($req.HttpMethod -eq "GET" -and $path -eq "/mode") {
        $probeName = [string]$req.QueryString["printer"]
        $outJson = (@{ ok = $true; printerName = $probeName; language = (Get-PrinterLanguage $probeName) } | ConvertTo-Json -Compress)
      } else {
        $status = 404
        $outJson = '{"error":"Not found"}'
      }
    } catch {
      $status = 500
      $errMsg = $_.Exception.Message
      if ($errMsg.StartsWith('MODE_CONFIRM|')) {
        $status = 409
        $outJson = (@{ ok = $false; needsModeConfirm = $true; error = $errMsg.Substring(13) } | ConvertTo-Json -Compress)
      } else {
        $outJson = (@{ ok = $false; error = $errMsg } | ConvertTo-Json -Compress)
      }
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
