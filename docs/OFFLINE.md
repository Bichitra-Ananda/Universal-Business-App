# Offline-First Strategy

Universal Business App operates with zero internet connectivity for all core workflows.

## Four Implemented Offline Pillars

1. **Offline Application Assets (`ngsw-config.json`, `WebCacheService`)**
   - Production Web builds include Angular Service Worker (`ngsw-worker.js`) configured in `ngsw-config.json` to prefetch HTML, JS, CSS, and local SQLite WASM binaries (`assets/wasm/sql-wasm*.wasm`).
   - `WebCacheService` monitors `SwUpdate` version readiness and safely checks for updates without blocking offline execution.
   - Windows (Electron) and Android (Capacitor) will bundle all assets locally inside their native installers.
2. **Offline Application Data (`DatabaseService` + Repositories)**
   - Settings, metadata, audit logs, users, profiles, and future business modules read and write exclusively through local repositories.
3. **Offline Database Storage (`WebSqliteAdapter` + `IndexedDbBinaryStore`)**
   - On Web, SQLite executes locally in WASM and persists full database binary snapshots to browser IndexedDB (`uba_offline_storage`).
   - Backup/restore (`DatabaseBackupEnvelope` with SHA-256 verification) and binary export/import operate without any server.
4. **Offline Authentication (Phase 4)**
   - Local registration, password verification, lockout enforcement, and session management will run locally against the `users`, `user_profiles`, and `login_attempts` tables.

## Connectivity Detection (`ConnectivityService`)

`ConnectivityService` tracks `navigator.onLine` and host `online` / `offline` events reactively to display live status badges in the shell header without restricting any local database operation when offline.
