# Changelog

All notable changes to **Universal Business App** are documented in this file.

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
