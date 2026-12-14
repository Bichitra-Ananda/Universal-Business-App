# Testing Strategy & Verification Coverage

## Automated Test Suites

1. **Unit & Integration Tests (Vitest — `npm test`)**
   - `14` spec files (`48` tests) covering:
     - App shell & routing (`app.spec.ts`)
     - Shared UI primitives (`shared-components.spec.ts`)
     - Structured logging & redaction (`logger.service.spec.ts`)
     - Error normalization & `GlobalErrorHandler` (`global-error-handler.spec.ts`)
     - Core UI & navigation services (`core-services.spec.ts`)
     - Platform, connectivity, SW cache, & PWA install (`platform-and-offline.spec.ts`)
     - SQLite WASM DB lifecycle, migrations, FKs, rollbacks, backup/restore, v1 → v2 non-destructive upgrade (`database-integration.spec.ts`)
     - Electron & Capacitor SQLite adapter unit specs (`electron-sqlite.adapter.spec.ts`, `capacitor-sqlite.adapter.spec.ts`)
     - Argon2id hashing & security validators (`security-and-validators.spec.ts`)
     - Registration, login, 5-attempt lockout, password change, session expiry, route guards (`auth-integration.spec.ts`)
     - Preferences, profiles, module registry, pipes (`preferences-and-profile.spec.ts`)
     - Auth & workspace feature screens (`auth-pages.spec.ts`, `workspace-pages.spec.ts`)

2. **Web PWA Offline E2E (`npm run test:web-e2e` — `tests/web-offline.e2e.mjs`)**
   - Runs headless Chrome against production `dist/universal-business-app/browser`:
     - Verifies `manifest.webmanifest` and active/controlling `ngsw-worker.js`
     - Creates SQLite WASM + IndexedDB database, registers user, signs in, saves Dark theme + `INR` currency
     - Tests browser refresh persistence
     - **Stops the HTTP server & goes offline (`setOffline(true)`)**: verifies offline boot, offline DB open, offline Argon2id sign-in, offline SPA navigation, `Verify Integrity`, and live backup download + restore!

3. **Windows Desktop Electron E2E (`npm run test:electron-e2e` — `tests/electron-desktop.e2e.mjs`)**
   - Launches real `electron.exe` (`Electron 45`) with isolated `UBA_DATA_DIR`:
     - Verifies `electron` runtime detection and `nodeIntegration === false`
     - Creates real `.sqlite` file via native `node:sqlite`, registers user, signs in, saves Dark theme + `EUR`, runs `Verify Integrity`
     - **Closes and restarts Electron** and verifies DB, Dark theme, and login persistence!

4. **Strict Typechecking & Packaging**
   - `npm run typecheck` (`tsconfig.app.json` + `electron/tsconfig.json`)
   - `npm run build` (Angular production PWA)
   - `npm run electron:dist` (Windows NSIS installer in `release/`)
   - `npm run cap:sync` (Capacitor Android asset & plugin sync)

## Pending Host-Dependent Checks

- **Android APK & Device/Emulator E2E**: Pending installation of JDK 21 and Android Studio / Android SDK (`JAVA_HOME`, `ANDROID_HOME`) on the host machine.
