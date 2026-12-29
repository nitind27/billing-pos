$ErrorActionPreference = "Stop"

$mysql = "C:\xampp\mysql\bin\mysql.exe"
$mysqldump = "C:\xampp\mysql\bin\mysqldump.exe"
$dumpFile = Join-Path $PSScriptRoot "live_backup.sql"

Write-Host "1. Exporting live Hostinger DB (u707717625_billing_pos)..."
& $mysqldump -h 82.25.121.177 -P 3306 -u u707717625_billing_pos "-pNitindube@7359" --single-transaction --no-tablespaces --default-character-set=utf8mb4 u707717625_billing_pos --result-file="$dumpFile"
if ($LASTEXITCODE -ne 0) {
  throw "Live DB export failed (Exit $LASTEXITCODE). If Hostinger says max_connections_per_hour (1226), wait ~1 hour for quota reset or export via Hostinger phpMyAdmin."
}

Write-Host "2. Importing into local MySQL database (billin_pos)..."
& $mysql -u root -e "CREATE DATABASE IF NOT EXISTS billin_pos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
Get-Content $dumpFile -Raw | & $mysql -u root billin_pos
if ($LASTEXITCODE -ne 0) {
  throw "Local MySQL import failed (Exit $LASTEXITCODE)."
}

Write-Host "3. Ensuring WAITER & CHEF role enum & verifying row counts..."
& $mysql -u root billin_pos -e "ALTER TABLE user MODIFY role ENUM('SUPER_ADMIN', 'STORE_OWNER', 'MANAGER', 'CASHIER', 'SCANNER_STAFF', 'WAITER', 'CHEF') NOT NULL DEFAULT 'STORE_OWNER'; SELECT 'store' AS tbl, COUNT(*) AS cnt FROM store UNION ALL SELECT 'user', COUNT(*) FROM user UNION ALL SELECT 'product', COUNT(*) FROM product UNION ALL SELECT 'invoice', COUNT(*) FROM invoice UNION ALL SELECT 'diningtable', COUNT(*) FROM diningtable UNION ALL SELECT 'kitchenorder', COUNT(*) FROM kitchenorder;"

Remove-Item $dumpFile -ErrorAction SilentlyContinue
Write-Host "Done! Local database billin_pos is now synced with live DB."
