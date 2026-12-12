# Creates the local PostgreSQL user "srtd" (password srtd_dev_pw) and database "srtd".
# You type the password of the "postgres" superuser yourself; it is used only for this run and never saved.
$ErrorActionPreference = 'Stop'

$psql = (Get-Command psql -ErrorAction SilentlyContinue).Source
if (-not $psql) {
  $psql = Get-ChildItem 'C:\Program Files\PostgreSQL\*\bin\psql.exe' -ErrorAction SilentlyContinue |
    Sort-Object { [int]($_.Directory.Parent.Name -replace '\D', '') } -Descending |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $psql) {
  Write-Host 'psql.exe was not found. Install PostgreSQL from https://www.postgresql.org/download/windows/' -ForegroundColor Red
  exit 1
}
Write-Host "Using $psql"
Write-Host ''
Write-Host 'Type the password of the "postgres" user (the one chosen when PostgreSQL was installed), then press Enter.' -ForegroundColor Yellow
$secure = Read-Host 'postgres password' -AsSecureString
$env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))

$sqlFile = Join-Path $env:TEMP 'srtd-create-db.sql'
@"
SELECT 'CREATE ROLE srtd LOGIN PASSWORD ''srtd_dev_pw''' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'srtd')\gexec
SELECT 'CREATE DATABASE srtd OWNER srtd' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'srtd')\gexec
SELECT 'Database ready: srtd (owner srtd)' AS result;
"@ | Set-Content -Path $sqlFile -Encoding ASCII

try {
  & $psql -h localhost -p 5432 -U postgres -d postgres -v ON_ERROR_STOP=1 -w -f $sqlFile
  $code = $LASTEXITCODE
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  Remove-Item $sqlFile -ErrorAction SilentlyContinue
}
if ($code -ne 0) {
  Write-Host ''
  Write-Host 'Could not create the database. Check that the PostgreSQL service is running and the password is right, then run this task again.' -ForegroundColor Red
  exit $code
}
Write-Host ''
Write-Host 'Done. The srtd user and database are ready.' -ForegroundColor Green
