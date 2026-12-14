# Database Architecture (Design Specification)

> Status: Planned for implementation in **Phase 3** (Web adapter & migrations), **Phase 7** (Electron SQLite), and **Phase 8** (Capacitor Android SQLite).

## Design Goals

- **Common Repository Contract**: Application services interact only with TypeScript repository and database adapter interfaces under `src/app/core/database/`.
- **Platform Adapters**:
  - **Web**: SQLite WASM / IndexedDB-backed local storage.
  - **Windows Desktop**: Native SQLite inside Electron's main process, exposed strictly through typed IPC methods (never raw SQL strings from the renderer).
  - **Android**: Native SQLite via a maintained Capacitor SQLite plugin.
- **Safety Guarantees**:
  - Parameterized queries only — no string concatenation with user input.
  - Explicit transactions for multi-step mutations and migrations.
  - Non-destructive forward migrations tracked in `database_migrations` with schema versioning.
  - Foreign keys, unique constraints, indexes, `created_at`, and `updated_at` timestamps on domain tables.

## Initial Schema Tables (Phase 3)

1. `users` — Local account identifiers, password hashes/salts/params, account status, lockout state.
2. `user_profiles` — Display name, business role/details, contact preferences linked to `users`.
3. `app_settings` — Theme, date format, currency format, backup preferences.
4. `app_metadata` — App version, installation ID, database UUID, format metadata.
5. `database_migrations` — Applied migration version, name, checksum, and timestamp.
6. `login_attempts` — Timestamped authentication attempts for lockout policy and auditing.
7. `audit_logs` — Security-relevant local actions (account creation, password change, backup/restore).

## Lifecycle & Maintenance Operations

The database service layer will provide:

- Create, open, close, initialize, and validate database
- Versioned migration runner and integrity verification (`PRAGMA integrity_check` on SQLite)
- Local backup, restore, export, and import workflows with verification before replacing active data
