# Production Readiness Checklist (Phase 9 QA)

## Foundation & Code Quality

- [x] Strict TypeScript enabled (`strict`, `noUnusedLocals`, `noUnusedParameters`, `strictTemplates`) across Angular and Electron with zero `any` in production code.
- [x] Layered separation enforced: zero direct SQLite / `DATABASE_ADAPTER` / `ubaElectron` / `CapacitorSQLite` imports in `features/`, `layout/`, or `shared/`.
- [x] Parameterized SQL queries across all repositories and adapters (`BaseRepository`, `WebSqliteAdapter`, `ElectronSqliteManager`, `CapacitorSqliteAdapter`).
- [x] Non-destructive versioned migrations (`database_migrations` with SHA-256 checksum verification) tested across v1 → v2 upgrades preserving users, profiles, and settings.
- [x] Extensible module architecture (`BUSINESS_MODULES`, `DATABASE_MIGRATIONS`, `NavigationService`) ready for future business modules.

## Offline-First & Persistence

- [x] Offline application assets: Angular Service Worker (`ngsw-config.json`), PWA manifest, icons, local SQLite WASM binaries; Electron ASAR `uba://app` protocol; Capacitor Android bundled assets.
- [x] Offline application data & storage: IndexedDB (`Web`), native `node:sqlite` (`Windows`), native `@capacitor-community/sqlite` (`Android`).
- [x] Backup/restore & export/import: SHA-256 checksum verification before restore; SQLite header + `PRAGMA integrity_check` verification before import.
- [x] Connectivity monitoring (`ConnectivityService`) never blocks local operations.

## Security & Authentication

- [x] Argon2id password hashing (`hash-wasm`) with 16-byte CSPRNG salts; zero plaintext passwords stored or logged.
- [x] Sensitive log key redaction in `LoggerService`.
- [x] Zero `localStorage` / `sessionStorage` usage for tokens, keys, or session secrets (`SessionService` strictly in memory with idle + absolute expiration).
- [x] Account lockout policy (5 consecutive failed attempts → 15-minute lockout) + `login_attempts` and `audit_logs` tracking.
- [x] Electron hardened (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, CSP headers, IPC sender origin + payload validation).
- [x] Android manifest hardened (`android:allowBackup="false"`, `android:usesCleartextTraffic="false"`).

## Platform Verification Status

- [x] **Web (PWA)**: Verified in headless Chrome with server stopped + browser offline (`npm run test:web-e2e`).
- [x] **Windows Desktop (Electron)**: Verified in real `electron.exe` with app close/restart persistence, packaged `win-unpacked/Universal Business App.exe`, and NSIS installer `release/Universal Business App Setup 0.1.0.exe`.
- [ ] **Android (Capacitor)**: Codebase, `CapacitorSqliteAdapter` unit tests, and `android/` project synced (`npm run cap:sync`). **APK assembly and device/emulator verification pending host installation of JDK 21 + Android SDK.**
