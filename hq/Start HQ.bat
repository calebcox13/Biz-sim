@echo off
title HQ
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo HQ needs Node.js, a free program. Installing it now...
  winget install --id OpenJS.NodeJS.LTS -e
  echo.
  echo When that finishes, close this window and double-click Start HQ again.
  echo If it didn't work, get Node.js from https://nodejs.org
  pause
  exit /b
)
if not exist "node_modules\qrcode-generator" (
  echo First-time setup, about a minute...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 (
    echo Setup failed. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
start "HQ" /min node launch.js
