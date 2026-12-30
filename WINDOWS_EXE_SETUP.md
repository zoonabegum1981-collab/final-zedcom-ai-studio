# ZEDCOM VideoAgent AI — Windows Offline `setup.exe` & Portable `.exe` Guide

This workspace includes a self-contained Electron desktop build kit that packages the entire **3D Studio, Image-to-3D Animated Character Converter, SFX Soundboard, Instant Timeline Triggers, RTL Urdu/Kashmiri Captions, Scene Lighting & Camera Keyframes, and Artifacts Exporter** into two Windows executables:

1. **`ZEDCOM VideoAgent AI-Setup-1.0.0-x64.exe`** — Full Windows installer (Desktop & Start Menu shortcuts, preserves saved data across updates).
2. **`ZEDCOM VideoAgent AI-Offline-Portable-1.0.0-x64.exe`** — Standalone offline single executable (no installation required, runs directly from any folder or USB drive).

## Option 1 — Build Both `.exe` Files on Windows in 1 Click
1. Download the kit from the app (**Windows EXE Setup** button) and extract it (e.g. `C:\ZEDCOM-VideoAgent`).
2. Make sure **Node.js 20 LTS or newer** is installed from https://nodejs.org/.
3. Double-click **`scripts\build-windows-exe.bat`** (or run `.\scripts\build-windows-exe.ps1` in PowerShell).
4. Both `.exe` files appear inside the **`release\`** folder automatically.

## Option 2 — Build Automatically on GitHub Actions (No Windows PC Required)
1. Push this repository to GitHub.
2. Open **Actions** → **Build Windows EXE Setup** → **Run workflow**.
3. Download the **`ZEDCOM-VideoAgent-AI-Windows-EXE`** artifact containing both compiled `.exe` binaries.

## What Works 100% Offline (No Internet Required)
- Full 3D Avatar Studio, realistic human rigs, outfits, actions, and facial expressions
- **Still Image → 3D Animated Character** (uses instant local pixel color DNA + 3D photo-face projection offline)
- Built-in royalty-free SFX library, soundboard, ambient music synthesizer, and timeline cue pins
- RTL Urdu & Kashmiri captions, `.SRT`/`.VTT` export, Undo/Redo, scene lighting & camera keyframes
- WebM video recording, 1080p/4K snapshot capture, and local artifact exports

## Optional Online AI Keys (Local Only)
To enable cloud AI script/storyboard/voice generation, Gemini Vision face analysis, or YouTube uploads, copy `.env.example` to `.env` in:
- `%APPDATA%\ZEDCOM VideoAgent AI\.env` (recommended — survives upgrades), or
- Right next to the `.exe` file.
