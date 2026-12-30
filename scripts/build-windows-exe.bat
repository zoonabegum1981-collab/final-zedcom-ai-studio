@echo off
setlocal enabledelayedexpansion
title ZEDCOM VideoAgent AI - Offline Windows EXE Builder

echo ================================================================
echo   ZEDCOM VideoAgent AI - Offline Setup and Portable EXE Builder
echo ================================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this PC.
  echo Please install Node.js 20 LTS or newer from https://nodejs.org/
  echo Then double-click this file again.
  pause
  exit /b 1
)

echo [1/4] Installing project dependencies...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo [WARN] Retrying dependency install with --legacy-peer-deps...
  call npm install --legacy-peer-deps --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

echo [2/4] Ensuring Electron installer tools are installed...
if not exist "node_modules\electron-builder" (
  call npm install -D electron electron-builder --no-audit --no-fund
  if errorlevel 1 (
    echo [ERROR] Failed to install electron-builder.
    pause
    exit /b 1
  )
)

echo [3/4] Building web studio and self-contained offline backend...
call npm run build
if errorlevel 1 (
  echo [ERROR] Frontend build failed.
  pause
  exit /b 1
)
call npm run build:server
if errorlevel 1 (
  echo [ERROR] Offline server bundle build failed.
  pause
  exit /b 1
)

echo [4/4] Packaging Windows setup.exe and offline portable .exe...
call npx electron-builder --win nsis portable
if errorlevel 1 (
  echo [ERROR] Windows EXE packaging failed.
  pause
  exit /b 1
)

echo.
echo [SUCCESS] Both offline Windows EXE files are ready in "release\":
echo   - ZEDCOM VideoAgent AI-Setup-1.0.0-x64.exe
echo   - ZEDCOM VideoAgent AI-Offline-Portable-1.0.0-x64.exe
start "" "release"
pause
