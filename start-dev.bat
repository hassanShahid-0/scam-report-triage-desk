@echo off
REM Starts the NestJS API and the React dev server in two windows, then opens the browser.
cd /d "%~dp0"
if not exist "backend\node_modules" (
  echo Packages are not installed yet. Run setup.bat first.
  pause
  exit /b 1
)
start "SRTD API (http://localhost:3000/api)" /D "%~dp0backend" cmd /k npm run start:dev
start "SRTD Web (http://localhost:5173)" /D "%~dp0frontend" cmd /k npm run dev
echo Starting... the browser will open in a few seconds.
timeout /t 12 /nobreak >nul
start "" http://localhost:5173
