@echo off
setlocal
REM ==================================================================
REM  SRTD one-time setup for Windows
REM  1) creates .env files  2) installs packages  3) migrates  4) seeds
REM  Prerequisites: Node.js 20/22 LTS and PostgreSQL with a database
REM  "srtd" owned by user "srtd" (password srtd_dev_pw) - see README.
REM ==================================================================
cd /d "%~dp0"
echo.
echo === Scam-Report Triage Desk - setup ===
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js was not found. Install Node 20 or 22 LTS from https://nodejs.org and run this again.
  pause
  exit /b 1
)
for /f "delims=" %%v in ('node -v') do echo Node.js %%v found.

if not exist "backend\.env" (
  copy "backend\.env.example" "backend\.env" >nul
  powershell -NoProfile -Command "$s=[guid]::NewGuid().ToString('N')+[guid]::NewGuid().ToString('N'); (Get-Content 'backend\.env') -replace '^DB_PASSWORD=.*','DB_PASSWORD=srtd_dev_pw' -replace '^JWT_SECRET=.*',('JWT_SECRET='+$s) | Set-Content 'backend\.env'"
  echo Created backend\.env  ^(DB user srtd / password srtd_dev_pw, random JWT secret^)
) else (
  echo backend\.env already exists - keeping it.
)
if not exist ".github\workflows\ci.yml" if exist "ci\ci.yml" (
  mkdir ".github\workflows" 2>nul
  copy "ci\ci.yml" ".github\workflows\ci.yml" >nul
  echo Created .github\workflows\ci.yml for GitHub Actions
)
if not exist "frontend\.env" (
  copy "frontend\.env.example" "frontend\.env" >nul
  echo Created frontend\.env
)

echo.
echo --- Installing backend packages ---
pushd backend
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail

echo.
echo --- Running database migrations ---
call npm run migration:run
if errorlevel 1 (
  echo.
  echo [ERROR] Could not migrate the database.
  echo Check that PostgreSQL is running and that DB_USER, DB_PASSWORD and DB_NAME in backend\.env are correct.
  echo To create the database, run this in pgAdmin or psql as the postgres user:
  echo     CREATE USER srtd WITH PASSWORD 'srtd_dev_pw';
  echo     CREATE DATABASE srtd OWNER srtd;
  popd
  pause
  exit /b 1
)

echo.
echo --- Loading synthetic demo data ---
call npm run seed
if errorlevel 1 goto :fail
popd

echo.
echo --- Installing frontend packages ---
pushd frontend
call npm install --no-fund --no-audit
if errorlevel 1 goto :fail
popd

echo.
echo === Setup complete. Run start-dev.bat to start the app. ===
echo Demo login: officer1@srtd.test / Demo@1234   or   reporter1@srtd.test / Demo@1234
pause
exit /b 0

:fail
echo.
echo [ERROR] A step failed - see the messages above.
popd
pause
exit /b 1
