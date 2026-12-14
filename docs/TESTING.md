# Testing Strategy

## Current Test Runner (Phase 1)

- **Unit Tests**: Vitest (`ng test` via `@angular/build:unit-test` + `jsdom`).
- **Type Checking**: Strict TypeScript (`npm run typecheck` and `ng build`).

## Planned Verification Layers (Phases 2–9)

1. **Unit Tests (`*.spec.ts`)**: Validators, services, repositories, hashing/auth logic, pipes, and UI components.
2. **Integration Tests (`tests/`)**: Database initialization, schema migrations, CRUD transactions, backup/restore/export/import, login lockout, and IPC handlers.
3. **Platform Verification**:
   - **Web**: Offline launch after PWA install, browser refresh persistence, offline navigation.
   - **Windows Desktop**: Clean startup, DB creation/persistence across restarts, backup/restore, NSIS installer verification on Windows 10/11.
   - **Android**: APK install, local SQLite persistence, offline auth, restart survival on device/emulator.

No feature or platform target is marked verified until executed and observed passing on the actual target.
