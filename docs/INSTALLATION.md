# Installation & Setup Guide

## Verified Development Environment (Phase 1)

- **Operating System**: Windows 10/11 x64
- **Node.js**: v24.24.0
- **npm**: 11.21.3
- **Angular CLI**: 22.3.1
- **Git**: 2.56.1

## Initial Setup

```powershell
# Install workspace dependencies
npm install

# Verify TypeScript types
npm run typecheck

# Run unit tests
npm test

# Create production build
npm run build

# Start development server
npm start
```

## Platform-Specific Build Commands

- **Web PWA**: `npm run build` -> outputs `dist/universal-business-app/browser/` (`npm run test:web-e2e` verifies offline Chrome startup).
- **Windows Desktop (Electron)**:
  - `npm run electron:start` — builds Angular + Electron TypeScript and launches `electron.exe`.
  - `npm run electron:dist` — builds Windows NSIS installer under `release/Universal Business App Setup 0.1.0.exe` (uses Electron 45's built-in native `node:sqlite`, requiring no C++ Build Tools).
- **Android (Capacitor)**:
  - `npm run cap:sync` — builds Angular assets and syncs plugins (`@capacitor-community/sqlite`, `@capacitor/filesystem`) into `android/`.
  - To compile APKs and run on a device/emulator, install **JDK 21**, **Android Studio**, and **Android SDK** (`ANDROID_HOME` + `JAVA_HOME`), then run `cd android; .\gradlew.bat assembleDebug` or `npm run cap:open`.
