# Database Architecture

> Status: **All three platform adapters implemented (`WebSqliteAdapter`, `ElectronSqliteAdapter`, `CapacitorSqliteAdapter`), along with core + module migrations (`v1`–`v3`), repositories, and backup/restore.**

## Implemented Layering

- **Interface Contract (`src/app/core/database/database-adapter.interface.ts`)**: `DatabaseAdapter` and `DATABASE_ADAPTER` DI token. Angular UI components never access SQLite or IndexedDB directly.
- **Web Implementation (`src/app/core/database/adapters/web-sqlite.adapter.ts`)**: Uses `sql.js` (SQLite compiled to WebAssembly) with `PRAGMA foreign_keys = ON`, savepoint-capable nested transactions, serialized top-level transaction queue, and durable binary persistence via `IndexedDbBinaryStore` (with `MemoryBinaryStore` fallback for Node/Vitest tests).
- **Windows Desktop Implementation (`src/app/core/database/adapters/electron-sqlite.adapter.ts` + `electron/database/sqlite-manager.ts`)**: Uses Node/Electron's built-in native `node:sqlite` (`DatabaseSync`) behind origin-validated IPC handlers, storing `<appData>/Universal Business App/data/databases/<name>.sqlite` outside Chromium's `userData` cache folder.
- **Android Implementation (`src/app/core/database/adapters/capacitor-sqlite.adapter.ts`)**: Uses `@capacitor-community/sqlite` and `@capacitor/filesystem` in Android private internal app storage.
- **Migrations (`src/app/core/database/migrations/`)**: `MigrationRunnerService` executes `INITIAL_CORE_MIGRATIONS` plus any future module migrations provided via the `DATABASE_MIGRATIONS` multi-provider token inside transactions, recording SHA-256 SQL checksums in `database_migrations`.
- **Lifecycle & Maintenance (`src/app/core/database/database.service.ts`)**: Provides `checkDatabaseExists`, `createDatabase`, `openDatabase`, `initializeDatabase`, `closeDatabase`, `validateDatabase`, `checkIntegrity` (`PRAGMA integrity_check` + `PRAGMA foreign_key_check`), `backupDatabase` (SHA-256 checksummed JSON envelope), `restoreDatabase`, `exportDatabase`, and `importDatabase`.

## Initial Schema Tables (`001_initial_core_schema`)

1. `users` — Primary key (`id`), unique `user_id`, password hash/algorithm, role, active flag, failed attempt counter, lockout timestamp, login/created/updated timestamps.
2. `user_profiles` — Primary key (`id`), unique FK `user_pk_id -> users(id) ON DELETE CASCADE`, display name, business name, email, phone, job title, timestamps.
3. `app_settings` — Primary key (`key`), typed string value, optional FK `updated_by_user_id -> users(id) ON DELETE SET NULL`, timestamps.
4. `app_metadata` — Primary key (`key`), value, timestamps (`app_name`, `app_version`, `created_at`, `database_uuid`).
5. `database_migrations` — Primary key (`version`), unique `name`, `checksum`, `applied_at`.
6. `login_attempts` — Auto-incrementing PK (`id`), `user_identifier`, `success`, `failure_reason`, `platform`, `attempted_at`, `created_at`, indexed on `(user_identifier, attempted_at DESC)`.
7. `audit_logs` — Auto-incrementing PK (`id`), optional FK `actor_user_id -> users(id) ON DELETE SET NULL`, `action`, `entity_type`, `entity_id`, `details_json`, `created_at`, indexed by actor and action.

## Module Schema Tables (`v2` & `v3`)

- **v2 (`002_todo_module_schema`)**: 8. `todos` — User-scoped tasks (`owner_user_id -> users(id) ON DELETE CASCADE`) with status, priority, due date, completion timestamp, and indexes.
- **v3 (`003_expenses_module_schema`)**: 9. `expense_categories` — User-scoped categories (`UNIQUE (owner_user_id, name)`), badge hex color, and default flag. 10. `expenses` — Financial ledger (`amount > 0` constraint, `category_id -> expense_categories(id) ON DELETE RESTRICT`, `owner_user_id -> users(id) ON DELETE CASCADE`) with payment method, vendor, receipt reference, notes, and date index.

## Module Schema Tables (`v2` & `v3`)

- **v2 (`002_todo_module_schema`)**: 8. `todos` — User-scoped tasks (`owner_user_id -> users(id) ON DELETE CASCADE`) with status, priority, due date, completion timestamp, and indexes.
- **v3 (`003_expenses_module_schema`)**: 9. `expense_categories` — User-scoped categories (`UNIQUE (owner_user_id, name)`), badge hex color, and default flag. 10. `expenses` — Financial ledger (`amount > 0` constraint, `category_id -> expense_categories(id) ON DELETE RESTRICT`, `owner_user_id -> users(id) ON DELETE CASCADE`) with payment method, vendor, receipt reference, notes, and date index.

## Parameterized Repositories (`src/app/core/database/repositories/`)

- `BaseRepository`
- `AppSettingsRepository`
- `AppMetadataRepository`
- `AuditLogRepository`
- `UsersRepository`
- `LoginAttemptsRepository`
