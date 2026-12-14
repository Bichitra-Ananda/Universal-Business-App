# Changelog

All notable changes to **Universal Business App** are documented in this file.

## [1.0.0] - To-Do & Expenses Manager Modules + Comprehensive Documentation

### Added

- **To-Do Manager Module (`/todos`)** under `src/app/features/todos/`:
  - Additive SQLite schema migration v2 (`002_todo_module_schema`) creating user-scoped `todos` table with indexes and cascade FK to `users(id)`.
  - Dual-layer validation (`validateTodoInput`, `isoDateValidator`), parameterized `TodoRepository`, reactive `TodoService` with KPI summary & `audit_logs` integration, and `TodosPage` supporting create/edit modals, quick complete/reopen toggle, filtering, and confirmation-guarded deletion.
- **Expenses Manager Module (`/expenses`)** under `src/app/features/expenses/`:
  - Additive SQLite schema migration v3 (`003_expenses_module_schema`) creating user-scoped `expense_categories` and `expenses` tables (`amount > 0` check constraint and relational indexes).
  - Automatic seeding of 8 default categories per user, custom category creation with badge colors, live category breakdown visualization, `AppCurrencyPipe` (`ubaCurrency`) / `AppDatePipe` (`ubaDate`) formatting, and formula-safe RFC 4180 CSV export via `FileTransferService`.
- **Dashboard & Shell Integration**: Registered both modules via `provideTodosModule()` / `provideExpensesModule()` in `app.config.ts`, lazy routes behind `authGuard` in `app.routes.ts`, sidebar navigation icons (`list-checks`, `wallet`), and live Dashboard KPI cards (**Open To-Dos** and **This Month Expenses**).
- **Documentation & Tests**: Added [docs/APPLICATION_GUIDE.md](./docs/APPLICATION_GUIDE.md), updated [docs/DATABASE.md](./docs/DATABASE.md) and [README.md](./README.md), and added module unit/integration tests in `todos.spec.ts` and `expenses.spec.ts`.

## [0.9.0] - Phase 9: Final Quality Assurance

### Added & Verified

- Completed full codebase security and layering audit (zero `localStorage`/`sessionStorage`, zero `any` in production code, zero direct SQLite access in UI layers).
- Hardened `electron/ipc/register-ipc.ts` with runtime payload object/type/size validation on all IPC handlers and cleaned error output in `electron/database/sqlite-manager.ts`.
- Expanded upgrade & offline backup tests: verified user/profile/settings preservation across v1 → v2 migrations (`database-integration.spec.ts`) and real offline backup download + restore in headless Chrome (`tests/web-offline.e2e.mjs`).
- Reviewed and finalized all project documentation (`README.md`, `docs/DATABASE.md`, `docs/TESTING.md`, `docs/PRODUCTION_READINESS.md`).

## [0.8.0] - Phase 8: Android (Capacitor)

### Added

- Installed `@capacitor/core@9.2.0`, `@capacitor/android@9.2.0`, `@capacitor/filesystem@9.0.0`, `@capacitor-community/sqlite@8.1.1`, and `@capacitor/cli@9.2.0`.
- Implemented `CapacitorSqliteAdapter` (`src/app/core/database/adapters/capacitor-sqlite.adapter.ts`) backing `DatabaseAdapter` with native Android SQLite (`@capacitor-community/sqlite`), `SAVEPOINT` transactions, `PRAGMA foreign_keys = ON`, and integrity-verified binary export/import.
- Updated `provideDatabaseLayer()`, `PlatformService`, `FileTransferService` (`Directory.Documents`), and `app.config.ts` for native Android execution.
- Configured `capacitor.config.ts` (`com.universalbusinessapp.mobile`) and generated the native `android/` Capacitor project (`npx cap add android`), hardening `AndroidManifest.xml` (`android:allowBackup="false"`, `android:usesCleartextTraffic="false"`).
- Added unit tests in `capacitor-sqlite.adapter.spec.ts`.

## [0.7.0] - Phase 7: Windows Desktop (Electron)

### Added

- Installed `electron@45.7.0`, `electron-builder@26.18.0`, and `@types/node@^24.0.0`.
- Implemented hardened Electron desktop architecture under `electron/`:
  - `electron/main/index.ts` — single-instance lock, custom `uba://app` privileged protocol for offline SPA routing, isolated data directory (`UBA_DATA_DIR` / `<appData>/Universal Business App/data`), and window lifecycle.
  - `electron/security/window-security.ts` — `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, navigation/popup blocking, CSP header enforcement, and IPC sender origin verification.
  - `electron/preload/preload.ts` — sandbox-compatible `contextBridge` exposing strictly typed `window.ubaElectron`.
  - `electron/database/sqlite-manager.ts` — native C++ SQLite via Node/Electron built-in `node:sqlite` (`DatabaseSync`) with parameterized queries, nested `SAVEPOINT` transactions, `PRAGMA foreign_keys = ON`, and integrity-verified binary import/export.
  - `electron/backup/file-backup.service.ts` & `electron/ipc/register-ipc.ts` — native Windows Save As dialog and validated IPC handlers.
- Implemented Angular `ElectronSqliteAdapter` (`src/app/core/database/adapters/electron-sqlite.adapter.ts`) and updated `provideDatabaseLayer()` + `FileTransferService` for seamless Desktop/Web switching.
- Configured Windows `.ico` generation (`public/icons/icon.ico`), `electron/tsconfig.json`, and `electron-builder.yml` producing `release/Universal Business App Setup 0.1.0.exe` (NSIS installer).
- Added unit tests (`electron-sqlite.adapter.spec.ts`) and real Electron E2E verification (`tests/electron-desktop.e2e.mjs`, `npm run test:electron-e2e`).

## [0.6.0] - Phase 6: Web Application (PWA & Offline Verification)

### Added

- Generated PWA icon assets (`public/icons/icon.svg`, `icon-192x192.png`, `icon-512x512.png`, `icon-maskable-512x512.png`, `apple-touch-icon-180x180.png`) via `scripts/generate-pwa-icons.mjs`.
- Added Web App Manifest (`public/manifest.webmanifest`) and linked manifest, icons, and theme-color metadata in `src/index.html`.
- Configured Angular Service Worker (`ngsw-config.json` with `navigationUrls` and immediate registration in `app.config.ts`) for offline startup and deep SPA route caching.
- Added `PwaInstallService`, enhanced `WebCacheService` (`updateAvailable`, `reloadToApplyUpdate`, `hasActiveRegistration`), and surfaced PWA install / cache update controls in `HeaderComponent` and `SettingsPage`.
- Added automated headless Chrome offline E2E suite (`tests/web-offline.e2e.mjs`, `npm run test:web-e2e`) verifying Service Worker precaching, IndexedDB persistence across refresh, offline boot with server stopped, offline authentication, and offline navigation.

## [0.5.0] - Phase 5: Dashboard and Settings

### Added

- Implemented `AppPreferencesService` persisting theme, date format, currency code, logout confirmation, and backup reminder preferences in `app_settings`, with automatic synchronization to `ThemeService` when the database opens or restores.
- Implemented `UserProfileService` (`loadCurrentProfile`, `updateCurrentProfile`), `FileTransferService`, and `BusinessModuleRegistryService` (`BUSINESS_MODULES` token for extensible future business modules).
- Added shared formatting pipes: `AppDatePipe` (`ubaDate`), `AppCurrencyPipe` (`ubaCurrency`), and `FileSizePipe` (`ubaFileSize`).
- Built Dashboard (`/dashboard`), User Profile (`/profile`), Settings (`/settings`), and Database Management (`/database-management`) feature screens with live integrity verification, backup download/restore, SQLite export/import, and error/audit reporting.
- Updated `HeaderComponent` theme toggle to persist theme selections to `app_settings` and updated `NavigationService`, `app.routes.ts`, and `AppShellComponent`.
- Added unit and integration tests in `preferences-and-profile.spec.ts` and `workspace-pages.spec.ts`.

## [0.4.0] - Phase 4: Authentication and Security

### Added

- Installed `hash-wasm@4.13.0` (MIT, pure ESM + inline WASM) for Argon2id password hashing and constant-time verification.
- Implemented `PasswordHasherService` (`src/app/core/security/password-hasher.service.ts`) using Argon2id (OWASP interactive defaults: 19 MiB memory, 2 iterations, parallelism 1, 16-byte CSPRNG salt).
- Implemented shared dual-layer validation (`src/app/core/security/auth-validators.ts`) enforced in both Angular Reactive Forms and `AuthService`.
- Implemented in-memory `SessionService` (no sensitive tokens or keys in `localStorage`) with idle inactivity (30 min) and absolute lifetime (8 hr) expiration.
- Implemented `AuthService` with registration, duplicate detection, login verification, `login_attempts` tracking, 5-attempt / 15-minute account lockout policy, password change rotation, logout, and `audit_logs` recording.
- Implemented route guards (`databaseReadyGuard`, `authGuard`, `guestOnlyGuard`) and safe internal `returnUrl` validation.
- Built Welcome (`/welcome`), Registration (`/register`), and Login (`/login`) screens, wired auth-aware sidebar navigation, and added active user badge + logout button to `HeaderComponent`.
- Added unit, integration, and page tests in `security-and-validators.spec.ts`, `auth-integration.spec.ts`, and `auth-pages.spec.ts`.

## [0.3.0] - Phase 3: Offline Architecture

### Added

- Installed `sql.js@1.17.0`, `@types/sql.js@1.16.1`, and `@angular/service-worker@22.3.3` (matching `@angular/core@22.3.3`).
- Platform detection (`PlatformService`) identifying `web`, `electron`, and `android` runtimes and storage/crypto capabilities.
- Live network connectivity monitoring (`ConnectivityService`) and Web Service Worker cache status tracking (`WebCacheService`).
- Configured Web offline asset caching (`ngsw-config.json`, `provideServiceWorker` in `app.config.ts`, local bundling of `sql-wasm*.wasm` under `assets/wasm/`).
- Platform-agnostic database contracts (`DatabaseAdapter`, `DATABASE_ADAPTER`, `DATABASE_MIGRATIONS`) and `WebSqliteAdapter` (`sql.js` WASM + `IndexedDbBinaryStore` / `MemoryBinaryStore`).
- Versioned, checksum-verified, non-destructive `MigrationRunnerService` with initial schema migration `001_initial_core_schema` creating all 7 core tables (`users`, `user_profiles`, `app_settings`, `app_metadata`, `database_migrations`, `login_attempts`, `audit_logs`).
- High-level `DatabaseService` supporting create, open, close, validate, `PRAGMA integrity_check` + `PRAGMA foreign_key_check`, SHA-256 checksummed JSON backup/restore, and raw SQLite binary export/import.
- Parameterized repository layer (`BaseRepository`, `AppSettingsRepository`, `AppMetadataRepository`, `AuditLogRepository`, `UsersRepository`, `LoginAttemptsRepository`).
- Live Online/Offline and DB status badges in `HeaderComponent` and interactive database diagnostics in `ShellOverviewPage`.
- Unit and integration tests in `platform-and-offline.spec.ts` and `database-integration.spec.ts`.

## [0.2.0] - Phase 2: Shared Application Foundation

### Added

- Global SCSS design system (`src/styles/_tokens.scss`, `_themes.scss`, `_mixins.scss`, `_base.scss`) with light and dark theme CSS custom properties and responsive breakpoints.
- Structured `LoggerService` with bounded in-memory ring buffer, configurable log level, and recursive redaction of sensitive keys.
- `AppError` normalization, `ErrorStateService`, and `GlobalErrorHandler` registered in `app.config.ts`.
- Core services: `ThemeService`, `NotificationService`, `ConfirmationDialogService`, `LoadingService`, and extensible `NavigationService`.
- Reusable standalone UI primitives in `src/app/shared/components/`: `IconComponent`, `ButtonComponent`, `InputComponent` (with `ControlValueAccessor` and password visibility toggle), `SelectComponent`, `LoadingIndicatorComponent`, `StateMessageComponent`, `TableComponent` (sortable with loading/empty/error states), `DialogComponent`, `ConfirmationDialogComponent`, and `ToastContainerComponent`.
- Responsive application shell in `src/app/layout/`: `SidebarComponent`, `HeaderComponent`, `PageLayoutComponent`, and `AppShellComponent`.
- Lazy-loaded `ShellOverviewPage` at `/` demonstrating and exercising Phase 2 services and controls.
- Unit tests covering `App`, `LoggerService`, `GlobalErrorHandler`, core services, and shared UI components.

## [0.1.0] - Phase 1: Project Foundation

### Added

- Initialized Angular 22 standalone workspace (`universal-business-app`) with routing, SCSS, and SSR disabled.
- Configured strict TypeScript (`strict`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `strictTemplates`) and path aliases (`@app/*`, `@core/*`, `@shared/*`, `@features/*`, `@layout/*`, `@env/*`).
- Added environment configuration (`src/environments/environment.ts`, `src/environments/environment.development.ts`) and `angular.json` file replacements.
- Added `.gitattributes` for deterministic line endings across Windows/Linux tooling.
- Replaced starter template with clean root bootstrap shell (`App`) and unit test baseline (`src/app/app.spec.ts`).
- Created initial documentation suite (`README.md`, `CHANGELOG.md`, `docs/*.md`).
