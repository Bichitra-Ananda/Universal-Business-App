# Offline-First Strategy

Universal Business App operates with zero internet connectivity for all core workflows.

## Four Distinct Offline Pillars

1. **Offline Application Assets (Web PWA)**
   - Configured in `ngsw-config.json` and `app.config.ts` (`provideServiceWorker` with `registerImmediately`).
   - Precaches `index.html`, `manifest.webmanifest`, JS/CSS chunks, SVG/PNG icons (`public/icons/`), and local SQLite WASM binaries (`assets/wasm/sql-wasm*.wasm`), plus `navigationUrls` fallback for deep offline SPA routes.
   - `PwaInstallService` captures `beforeinstallprompt` for standalone installation, and `WebCacheService` monitors `SwUpdate` version readiness.
   - Windows (Phase 7) and Android (Phase 8) bundle assets directly inside the native app package.
2. **Offline Application Data**
   - User profiles, persisted preferences (`app_settings`), metadata (`app_metadata`), and audit logs (`audit_logs`) live locally in SQLite.
3. **Offline Database Storage**
   - **Web**: `WebSqliteAdapter` (`sql.js` WASM) flushes full SQLite images to browser `IndexedDB` (`IndexedDbBinaryStore`).
   - Backup/restore (`.uba-backup.json` with SHA-256 checksum) and `.sqlite` export/import operate completely via local files.
4. **Offline Authentication**
   - Registration, Argon2id verification, lockout enforcement, in-memory session lifecycle, and password rotation run strictly against the local `users` table without any external server.

## Connectivity Detection

`ConnectivityService` tracks `navigator.onLine` and browser `online`/`offline` events to display live status badges without blocking any local operation when offline.
