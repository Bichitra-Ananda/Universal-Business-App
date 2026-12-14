# Universal Business App

Offline-first, modular business management application built from a single Angular 22 codebase targeting:

1. **Web Application** (PWA + Service Worker + local browser storage)
2. **Windows Desktop Application** (Electron + secure preload IPC + native SQLite)
3. **Android Mobile Application** (Capacitor + native SQLite)

## Current Status

**Phase 8 — Android (Capacitor)** project & native SQLite integration added:

- Angular 22 standalone application (`universal-business-app`) targeting **Web (PWA)**, **Windows Desktop (Electron 45 + native `node:sqlite`)**, and **Android (Capacitor 9 + `@capacitor-community/sqlite`)** from one shared codebase.
- Native Android project generated under `android/` (`npx cap sync android`), hardened `AndroidManifest.xml` (`allowBackup="false"`, `usesCleartextTraffic="false"`), and `CapacitorSqliteAdapter` + `FileTransferService` integration.
- Automated verification on host: Vitest unit & integration suite (`npm test`), headless Chrome offline PWA E2E (`npm run test:web-e2e`), real Electron Desktop E2E with restart persistence (`npm run test:electron-e2e`), and Windows NSIS installer (`npm run electron:dist`). Android APK compilation & device execution require JDK + Android SDK/Studio on the host.

See [CHANGELOG.md](./CHANGELOG.md) for phase-by-phase progress.

## Technology Stack

- **Frontend**: Angular 22, TypeScript, Standalone Components, Angular Router, Reactive Forms, SCSS, RxJS
- **Testing**: Vitest (`ng test`), Chrome Offline E2E (`npm run test:web-e2e`), Electron Desktop E2E (`npm run test:electron-e2e`)
- **Desktop (Phase 7)**: Electron 45, hardened preload IPC, built-in native `node:sqlite`, Windows NSIS installer (`electron-builder`)
- **Mobile (Phase 8)**: Capacitor 9, `@capacitor-community/sqlite`, `@capacitor/filesystem`, generated `android/` Gradle project (requires JDK + Android SDK to assemble APK)

## Quick Commands

```powershell
npm start              # Start local Angular dev server (http://localhost:4200/)
npm run build          # Production PWA build (dist/universal-business-app/browser)
npm run electron:start # Build and launch Windows Desktop Electron app
npm run electron:dist  # Build Windows NSIS installer (release/)
npm run cap:sync       # Build Angular bundle and sync to Capacitor Android project
npm test               # Run unit and integration tests via Vitest
npm run test:web-e2e   # Run production PWA offline tests in headless Chrome
npm run test:electron-e2e # Run Electron desktop & restart persistence E2E
npm run typecheck      # Run strict TypeScript typechecking (Angular + Electron)
```

## Documentation Index

- [Architecture](./docs/ARCHITECTURE.md) — Layered architecture, folder layout, and module expansion design
- [Database](./docs/DATABASE.md) — Local database contract, migrations, and backup/restore design
- [Security](./docs/SECURITY.md) — Local authentication, hashing, IPC isolation, and device threat model
- [Offline Strategy](./docs/OFFLINE.md) — Offline assets, data, storage, and authentication design
- [Installation](./docs/INSTALLATION.md) — Environment prerequisites and local setup
- [Testing](./docs/TESTING.md) — Unit, integration, E2E, and platform verification summary
- [Production Readiness](./docs/PRODUCTION_READINESS.md) — Phase 9 QA checklist and platform status
- [Development Guide](./docs/DEVELOPMENT_GUIDE.md) — Coding standards, JSDoc rules, and adding future modules
- [Changelog](./CHANGELOG.md) — Version and phase history
