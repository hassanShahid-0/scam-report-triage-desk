# One-step local setup: .env files, packages, database migrations and synthetic demo data.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

function Run($label, [scriptblock]$block) {
  Write-Host ''
  Write-Host "=== $label ===" -ForegroundColor Cyan
  & $block
  if ($LASTEXITCODE -ne 0) { Write-Host "[FAILED] $label" -ForegroundColor Red; exit $LASTEXITCODE }
}

if (-not (Test-Path 'backend\.env')) {
  $secret = -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Maximum 16) })
  (Get-Content 'backend\.env.example') `
    -replace '^DB_PASSWORD=.*', 'DB_PASSWORD=srtd_dev_pw' `
    -replace '^JWT_SECRET=.*', "JWT_SECRET=$secret" | Set-Content 'backend\.env' -Encoding ASCII
  Write-Host 'Created backend\.env (DB user srtd / password srtd_dev_pw, random JWT secret)'
} else { Write-Host 'backend\.env already exists - keeping it' }
if (-not (Test-Path 'frontend\.env')) { Copy-Item 'frontend\.env.example' 'frontend\.env'; Write-Host 'Created frontend\.env' }
if ((-not (Test-Path '.github\workflows\ci.yml')) -and (Test-Path 'ci\ci.yml')) {
  New-Item -ItemType Directory -Force '.github\workflows' | Out-Null
  Copy-Item 'ci\ci.yml' '.github\workflows\ci.yml'
  Write-Host 'Created .github\workflows\ci.yml'
}

Run 'Installing root helper packages' { npm install --no-fund --no-audit }
Run 'Installing backend packages' { npm --prefix backend install --no-fund --no-audit }
Run 'Installing frontend packages' { npm --prefix frontend install --no-fund --no-audit }
Write-Host ''
Write-Host '=== Creating the database if needed ===' -ForegroundColor Cyan
npm --prefix backend run db:ensure
if ($LASTEXITCODE -ne 0) {
  # The srtd database user does not exist yet (or its password differs): create it once with the postgres account.
  Write-Host ''
  Write-Host 'The app could not sign in to PostgreSQL yet, so the srtd user and database are created now.' -ForegroundColor Yellow
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'create-db.ps1')
  if ($LASTEXITCODE -ne 0) { Write-Host '[FAILED] Creating the database' -ForegroundColor Red; exit $LASTEXITCODE }
  Run 'Checking the database connection' { npm --prefix backend run db:ensure }
}
Run 'Applying database migrations' { npm --prefix backend run migration:run }
Run 'Loading synthetic demo data' { npm --prefix backend run seed }

Write-Host ''
Write-Host 'Setup complete. Next: run the task "3. Start SRTD (API + web app)".' -ForegroundColor Green
Write-Host 'Demo logins: officer1@srtd.test / Demo@1234   reporter1@srtd.test / Demo@1234'
