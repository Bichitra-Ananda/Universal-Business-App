# Security Architecture (Design Specification)

> Status: Planned for implementation across **Phase 4** (Auth & Security), **Phase 7** (Electron hardening), and **Phase 8** (Android hardening).

## Core Security Controls

- **Password Hashing**: Passwords will never be stored in plaintext. Authentication will use a modern memory-hard KDF (Argon2id where supported natively/WASM, or vetted PBKDF2/scrypt fallback documented per platform if a constraint arises during dependency verification).
- **No Hardcoded Secrets**: Secret keys and credentials are never placed in source code or environment files.
- **No Sensitive Keys in `localStorage`**: Session state and sensitive tokens will not be stored in plaintext `localStorage`.
- **Input Validation**: Inputs are validated both in Angular Reactive Forms and inside application/backend handlers.
- **Account Lockout & Audit**: Failed login attempts are recorded in `login_attempts` with lockout thresholds and `audit_logs` entries.
- **Electron Hardening (Phase 7)**:
  - `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`.
  - Minimal `contextBridge` API surface — Angular renderer never accesses SQLite or Node `fs` directly.

## Local-Device Security Limitations

Because Universal Business App runs offline on user-controlled devices without a remote authorization server:

1. **Physical/OS Root Access**: An attacker with administrative/root access to the host OS or unlocked device can inspect local files or process memory while the app is unlocked.
2. **Database Confidentiality**: Unencrypted SQLite/IndexedDB files protect password hashes via Argon2id, but business data at rest requires OS-level disk encryption (BitLocker on Windows, device encryption on Android) or optional database encryption (SQLCipher) if enabled later.
3. **Password Recovery**: Without a remote identity provider or user-generated recovery key, a lost password cannot decrypt password-derived keys. No backdoor recovery mechanism will be invented.
