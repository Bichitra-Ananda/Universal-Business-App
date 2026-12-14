# Offline-First Strategy

Universal Business App must operate with zero internet connectivity for all core workflows.

## Four Distinct Offline Pillars

1. **Offline Application Assets**
   - **Web**: Angular PWA Service Worker precaches HTML, JS, CSS, fonts, and icons so the app boots offline after initial load.
   - **Windows & Android**: Assets are bundled directly inside the Electron package and Capacitor Android APK.
2. **Offline Application Data**
   - All user profiles, settings, audit logs, and future business records live locally in the platform database.
3. **Offline Database Storage**
   - Each platform persists its database across restarts using durable local storage (IndexedDB/OPFS on Web, local app-data SQLite file on Windows, internal app SQLite storage on Android).
   - Backup/restore and export/import operate entirely via local files.
4. **Offline Authentication**
   - Registration, login, password verification, lockout enforcement, session expiry, and password changes execute locally against the local `users` table without any external API, OAuth, or Firebase dependency.

## Connectivity Detection

The application tracks browser/OS network state (`navigator.onLine` + platform events) to display accurate offline/online indicators without blocking any local operation when offline.
