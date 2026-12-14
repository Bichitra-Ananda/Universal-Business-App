# Universal Business App — Complete Application & Developer Guide

**Universal Business App** (`universal-business-app`) is an offline-first, cross-platform business management workspace built from a single Angular 22 codebase and compiled for:

1. **Web Application (PWA)** — Service Worker offline caching + `sql.js` (SQLite WASM) backed by IndexedDB binary snapshots.
2. **Windows Desktop Application (Electron)** — Hardened context-isolated Electron 45 shell + native `node:sqlite` (`DatabaseSync`) + NSIS installer.
3. **Android Mobile Application (Capacitor)** — Capacitor 9 Android project backed by `@capacitor-community/sqlite` and `@capacitor/filesystem`.

All business operations run locally with zero mandatory cloud dependencies.

---

## 1. Layered System Architecture

```text
+-------------------------------------------------------------------+
| Presentation Layer (src/app/features/*, layout/, shared/)         |
| Standalone Angular components, Reactive Forms, Signals, Pipe formatting |
+-------------------------------------------------------------------+
                                 |
                                 v  (DI Services only; NO direct SQLite access)
+-------------------------------------------------------------------+
| Application & Security Layer (src/app/core/)                      |
| AuthService, PasswordHasherService (Argon2id), SessionService,    |
| DatabaseService, TodoService, ExpensesService, FileTransferService|
+-------------------------------------------------------------------+
                                 |
                                 v  (Parameterized ? SQL repositories)
+-------------------------------------------------------------------+
| Data & Migration Layer (BaseRepository, DATABASE_MIGRATIONS)      |
| v1 Core Schema | v2 To-Do Schema | v3 Expenses Schema             |
+-------------------------------------------------------------------+
                                 |
                                 v  (DATABASE_ADAPTER InjectionToken)
+----------------------+---------------------+----------------------+
| WebSqliteAdapter     | ElectronSqliteAdapter | CapacitorSqliteAdapter |
| sql.js + IndexedDB   | IPC -> node:sqlite  | @capacitor-community/sqlite |
+----------------------+---------------------+----------------------+
```

### Key Architectural Invariants

- UI components never touch IndexedDB, `sql.js`, Electron IPC, or Capacitor plugins directly.
- Every query passes positional `?` bindings so behavior is identical across `sql.js`, `node:sqlite`, and `@capacitor-community/sqlite`.
- Feature modules register lazily loaded routes in `src/app/app.routes.ts` and wire their DI providers, migrations, and sidebar navigation descriptors via `BUSINESS_MODULES` and `DATABASE_MIGRATIONS`.

---

## 2. Offline-First Pillars

1. **Offline Assets**: Web builds precache Angular bundles, styles, icons, and routes via `ngsw-config.json`. Electron loads the bundled UI through the custom `uba://app` protocol; Capacitor bundles `dist/universal-business-app/browser` into `android/app/src/main/assets/public`.
2. **Offline Storage**: SQLite databases live in IndexedDB (`WebSqliteAdapter`), `<appData>/Universal Business App/data/databases/` (`ElectronSqliteAdapter`), or Android internal app storage (`CapacitorSqliteAdapter`).
3. **Offline Authentication**: Local user accounts are salted and hashed with **Argon2id** via `hash-wasm` on the device; session state stays strictly in memory (never `localStorage` or `sessionStorage`).
4. **Offline Data Portability**: Checksummed JSON backups (`backupDatabase` / `restoreDatabase`), raw SQLite binary export/import, and sanitized CSV expense exports work offline across desktop, web, and Android.

---

## 3. Complete Database Schema (10 Tables Across 3 Migrations)

Foreign keys (`PRAGMA foreign_keys = ON`) are enforced on every platform connection.

### Migration v1 — Core Schema (`001_initial_core_schema`)

| Table                 | Purpose                                                        | Key Constraints                                         |
| :-------------------- | :------------------------------------------------------------- | :------------------------------------------------------ |
| `users`               | Local accounts, Argon2id password hashes, lockout counters     | `id` PK, unique `user_id`, role/active checks           |
| `user_profiles`       | Display name, business name, contact info                      | `user_pk_id` unique FK -> `users(id) ON DELETE CASCADE` |
| `app_settings`        | Theme, date format, currency code, logout/backup preferences   | `key` PK, `updated_by_user_id` FK -> `users(id)`        |
| `app_metadata`        | Database UUID, creation timestamp, app name/version            | `key` PK                                                |
| `database_migrations` | Applied migration versions and SHA-256 SQL checksums           | `version` PK, unique `name`                             |
| `login_attempts`      | Audit trail for failed/successful logins & lockout enforcement | Indexed `(user_identifier, attempted_at DESC)`          |
| `audit_logs`          | Immutable local ledger of auth, DB, task, and expense events   | `actor_user_id` FK -> `users(id) ON DELETE SET NULL`    |

### Migration v2 — To-Do Manager (`002_todo_module_schema`)

| Table   | Column Highlights                                                                                                                                                                                     | Constraints & Indexes                                                                                     |
| :------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------- |
| `todos` | `id`, `owner_user_id`, `title`, `description`, `status` (`pending` \| `in_progress` \| `completed`), `priority` (`low` \| `medium` \| `high`), `due_date`, `completed_at`, `created_at`, `updated_at` | FK `owner_user_id -> users(id) ON DELETE CASCADE`, indexes `idx_todos_owner_status`, `idx_todos_due_date` |

### Migration v3 — Expenses Manager (`003_expenses_module_schema`)

| Table                | Column Highlights                                                                                                                                                                                                 | Constraints & Indexes                                                                                                                                                                |
| :------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expense_categories` | `id`, `owner_user_id`, `name`, `color_hex`, `is_default`, `created_at`                                                                                                                                            | Unique `(owner_user_id, name)`, FK -> `users(id) ON DELETE CASCADE`                                                                                                                  |
| `expenses`           | `id`, `owner_user_id`, `category_id`, `title`, `amount`, `expense_date`, `payment_method` (`cash` \| `card` \| `bank_transfer` \| `upi` \| `other`), `vendor`, `notes`, `receipt_ref`, `created_at`, `updated_at` | `CHECK (amount > 0)`, FK `owner_user_id -> users(id) ON DELETE CASCADE`, FK `category_id -> expense_categories(id) ON DELETE RESTRICT`, indexed `(owner_user_id, expense_date DESC)` |

---

## 4. Security Architecture

- **Password Hashing**: Argon2id (`PasswordHasherService`), with configurable cost overrides in unit tests and timing-safe verification.
- **Account Lockout & Session Timeout**: Tracks failed login attempts in `login_attempts`, temporarily locks accounts after repeated failures, and enforces inactivity timeout via `SessionService`.
- **Owner Scoping**: Both `TodoRepository` and `ExpensesRepository` require `ownerUserId` (`session.userPkId`) on every `SELECT`, `UPDATE`, and `DELETE`. Cross-user queries or updates return `null`/`false`.
- **Electron Hardening**: `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, origin-checked IPC channels in `electron/security/window-security.ts`, and strict runtime payload validation in `electron/ipc/register-ipc.ts`.
- **CSV Export Safety**: `ExpensesService.exportCsv()` quotes every field per RFC 4180 and neutralizes formula-injection prefixes (`=`, `+`, `-`, `@`, tab, CR).
- **Local Threat Model**: Device physical possession or OS-level admin compromise can access local SQLite files unless protected by OS disk encryption (BitLocker on Windows, hardware FDE on Android). Never fabricate encryption-key recovery without explicit user key management.

---

## 5. User Screens & Feature Guide

1. **Welcome (`/welcome`)**: Automatically sets up the local database on first launch or reopens the existing database on close/restart without creating duplicates; displays Database UUID, schema version, and account access actions.
2. **Registration & Login (`/register`, `/login`)**: Create local accounts, sign in offline, view password-strength feedback and lockout protection.
3. **Dashboard (`/dashboard`)**: Live KPI cards for Signed-In User, Local Database health, Connectivity & Cache state, Formatted Date, **Open To-Dos**, **This Month Expenses**, registered Business Modules, and recent `audit_logs`.
4. **To-Do Manager (`/todos`)**:
   - View Total, Pending, In Progress, Completed, and Overdue counts.
   - Search tasks and filter by status or priority.
   - Create/Edit tasks with priority, status, and optional `YYYY-MM-DD` due date.
   - One-click **Complete / Reopen** toggle and confirmation-guarded deletion.
5. **Expenses Manager (`/expenses`)**:
   - Track All-Time Spend, This Month Spend, Filtered Total, and Transaction Count formatted with your active currency preference (`ubaCurrency`).
   - Filter by keyword (title, vendor, category), category, payment method, and month (`YYYY-MM`).
   - Full CRUD on both expenses and categories (`Office Supplies`, `Utilities & Internet`, `Travel & Fuel`, `Meals & Hospitality`, `Software & Tools`, `Inventory & Stock`, `Maintenance`, `Other` seeded by default; add, rename, recolor, and delete unused categories).
   - Live Category Breakdown progress bars and RFC 4180 CSV export.
6. **Profile, Settings & Database Management (`/profile`, `/settings`, `/database-management`)**: Edit user/business details, rotate password, toggle light/dark themes, set date/currency preferences, inspect Database UUID, verify SQLite integrity, create/restore backups, and export/import `.sqlite` files.

---

## 6. Build, Packaging & Verification Commands

```powershell
# Development
npm start                 # Angular dev server on http://localhost:4200
npm run typecheck         # Strict TypeScript check (Angular + Electron)
npm run format:check      # Prettier formatting check

# Builds
npm run build             # Production Web PWA -> dist/universal-business-app/browser
npm run electron:build    # Production Renderer + compiled Electron main/preload
npm run electron:dist     # Windows NSIS installer -> release/
npm run cap:sync          # Build bundle & sync Capacitor Android project

# Automated Tests
npm test                  # Vitest suite (core, auth, adapters, To-Do & Expenses modules)
npm run test:web-e2e      # Headless Chrome PWA offline & backup/restore E2E
npm run test:electron-e2e # Real Electron Desktop app + restart persistence E2E
```

---

## 7. Adding Future Modules

To add a new module (e.g., **Billing**, **Customers**, **Inventory**):

1. Create `src/app/features/<module>/` with `models/`, `interfaces/`, `migrations/` (next monotonic integer version), `repositories/` (extending `BaseRepository`), `validators/`, `services/`, `components/`, `<module>.routes.ts`, and `<module>.module.ts`.
2. Export `provide<Module>()` registering the repository token, `DATABASE_MIGRATIONS` multi-provider, and `BUSINESS_MODULES` multi-provider.
3. Register `provide<Module>()` in `src/app/app.config.ts` and mount its lazy child routes behind `authGuard` in `src/app/app.routes.ts`.
4. Add unit/integration tests covering validation, repository isolation, service state/audit logs, and page rendering.
