# Universal Business App

Offline-first, modular business management application built from a single Angular 22 codebase targeting:

1. **Web Application** (PWA + Service Worker + local browser storage)
2. **Windows Desktop Application** (Electron + secure preload IPC + native SQLite)
3. **Android Mobile Application** (Capacitor + native SQLite)

## Current Status

**Phase 5 — Dashboard and Settings** is complete:

- Angular 22 standalone application (`universal-business-app`) with responsive UI shell, design tokens, persisted light/dark themes, structured logging, and centralized error handling.
- Offline-first database & caching: `PlatformService`, `ConnectivityService`, `WebCacheService`, `DatabaseService`, `MigrationRunnerService`, `WebSqliteAdapter` (`sql.js` + `IndexedDbBinaryStore`), and parameterized repositories for all 7 core tables.
- Local Authentication & Security: Argon2id password hashing (`hash-wasm`), `AuthService` (registration, login, 5-attempt lockout, password change, audit logs), in-memory `SessionService`, route guards, and Welcome / Registration / Login screens.
- Workspace & Administration: Dashboard (`/dashboard`), User Profile (`/profile`), Settings (`/settings` with persisted theme, date, currency, and backup preferences), Database Management (`/database-management` with integrity check, SHA-256 backup/restore, and SQLite export/import), and `BusinessModuleRegistryService`.

See [CHANGELOG.md](./CHANGELOG.md) for phase-by-phase progress.

## Technology Stack

- **Frontend**: Angular 22, TypeScript, Standalone Components, Angular Router, Reactive Forms, SCSS, RxJS
- **Testing**: Vitest (`ng test`)
- **Desktop (Planned — Phase 7)**: Electron, secure preload IPC, SQLite, NSIS installer
- **Mobile (Planned — Phase 8)**: Capacitor, Android SDK, native SQLite

## Quick Commands

```powershell
npm start          # Start local Angular dev server (http://localhost:4200/)
npm run build      # Production build (dist/universal-business-app)
npm test           # Run unit tests via Vitest
npm run typecheck  # Run strict TypeScript typechecking
```

## Documentation Index

- [Architecture](./docs/ARCHITECTURE.md) — Layered architecture, folder layout, and module expansion design
- [Database](./docs/DATABASE.md) — Local database contract, migrations, and backup/restore design
- [Security](./docs/SECURITY.md) — Local authentication, hashing, IPC isolation, and device threat model
- [Offline Strategy](./docs/OFFLINE.md) — Offline assets, data, storage, and authentication design
- [Installation](./docs/INSTALLATION.md) — Environment prerequisites and local setup
- [Testing](./docs/TESTING.md) — Unit, integration, and platform verification plan
- [Development Guide](./docs/DEVELOPMENT_GUIDE.md) — Coding standards, JSDoc rules, and adding future modules
- [Changelog](./CHANGELOG.md) — Version and phase history
