@echo off
REM Opens this project (SRTD.code-workspace) in Visual Studio Code.
cd /d "%~dp0"
where code >nul 2>nul
if not errorlevel 1 (
  start "" code "%~dp0SRTD.code-workspace"
  exit /b 0
)
if exist "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" (
  start "" "%LOCALAPPDATA%\Programs\Microsoft VS Code\Code.exe" "%~dp0SRTD.code-workspace"
  exit /b 0
)
if exist "%ProgramFiles%\Microsoft VS Code\Code.exe" (
  start "" "%ProgramFiles%\Microsoft VS Code\Code.exe" "%~dp0SRTD.code-workspace"
  exit /b 0
)
echo Visual Studio Code was not found. Install it from https://code.visualstudio.com
pause
