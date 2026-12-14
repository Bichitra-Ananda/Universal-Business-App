# Security Architecture

> Status: **Phase 4 implemented** for local authentication, Argon2id password hashing, session lifecycle, and route protection. Desktop IPC hardening (Phase 7) and Android native hardening (Phase 8) will build on these controls.

## Implemented Security Controls

1. **Argon2id Password Hashing (`PasswordHasherService`)**
   - Uses `hash-wasm` (`argon2id` + `argon2Verify`) with a fresh 16-byte CSPRNG salt (`crypto.getRandomValues`) per password.
   - Default OWASP interactive parameters: `memorySize = 19456` KiB (19 MiB), `iterations = 2`, `parallelism = 1`, `hashLength = 32` bytes.
   - Stores standard PHC-encoded strings (`$argon2id$...`) in `users.password_hash`; plaintext passwords are never stored, returned, or logged.
2. **Dual-Layer Input Validation (`auth-validators.ts` & `AuthService`)**
   - User ID normalization (trimmed, lowercase, 3–32 chars, `^[a-z0-9][a-z0-9._-]{2,31}$`) and password complexity rules (8+ chars, upper, lower, digit, special character) are enforced in **both** Angular Reactive Forms and `AuthService`.
3. **Attempt Tracking & Lockout (`AuthService`, `LoginAttemptsRepository`)**
   - Every sign-in attempt is recorded in `login_attempts`.
   - 5 consecutive failed attempts lock the local account for 15 minutes (`locked_until`), recorded in `audit_logs`.
4. **In-Memory Session Management (`SessionService`)**
   - Active `AuthSession` state is held strictly in memory (Angular signals) — **never** stored in `localStorage` or `sessionStorage`.
   - Sessions expire after 30 minutes of inactivity or 8 hours absolute lifetime.
5. **Protected Routes & Redirect Hygiene (`auth.guards.ts`)**
   - `databaseReadyGuard`, `authGuard`, and `guestOnlyGuard` enforce database initialization and active session state.
   - Post-login `returnUrl` parameters are validated with `isSafeInternalPath()` to reject open redirects (`//...`, external URLs).
6. **Electron Hardening (Implemented — Phase 7)**
   - `contextIsolation: true`, `nodeIntegration: false`, `nodeIntegrationInWorker: false`, `sandbox: true`, `webSecurity: true`.
   - Self-contained preload `contextBridge` exposing only typed domain methods under `window.ubaElectron` (zero raw `ipcRenderer`, `fs`, or SQLite handles).
   - Main-process IPC handlers verify `event.senderFrame.url` origin (`uba://app`), reject invalid database names (preventing path traversal), and enforce Content-Security-Policy headers (`script-src 'self' 'wasm-unsafe-eval'`).
7. **Android Hardening (Phase 8)**
   - `android:allowBackup="false"` prevents `adb backup` or cloud extraction of internal SQLite database files.
   - `android:usesCleartextTraffic="false"` and `allowMixedContent: false` block insecure HTTP cleartext traffic inside Capacitor's WebView.

## Local-Device Security Limitations

Because Universal Business App operates offline on user-controlled hardware without a remote authorization server:

1. **Physical / OS Administrative Access**: An attacker with local OS administrator/root privileges or physical access to an unlocked device can inspect local files or process memory while the application is unlocked.
2. **Data-at-Rest Confidentiality**: Argon2id protects user credentials against offline cracking, while business records stored in local SQLite/IndexedDB rely on OS full-disk encryption (BitLocker on Windows, Android device encryption) unless optional database-level encryption (SQLCipher) is added later.
3. **Client-Side Lockout Bypass via File Modification**: On an offline single-user device, a user with direct filesystem access to the database file could replace it from an older backup; OS file permissions and backups mitigate accidental tampering.
4. **No Password-Recovery Backdoor**: There is intentionally no hidden master key or backdoor recovery mechanism capable of recovering password-derived secrets.
