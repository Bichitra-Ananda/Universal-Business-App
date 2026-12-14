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

## Platform-Specific Prerequisites (Upcoming Phases)

- **Phase 6 (Web PWA)**: Modern Chromium/Firefox/Edge browser for Service Worker and offline storage testing.
- **Phase 7 (Windows Desktop)**: Electron + SQLite native build toolchain (Windows SDK / C++ Build Tools if compiling native addons) and NSIS packaging via `electron-builder`.
- **Phase 8 (Android)**: Android Studio, Android SDK, JDK, and Capacitor CLI.
