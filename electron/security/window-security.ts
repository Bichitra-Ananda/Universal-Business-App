import { BrowserWindow, Session, WebContents } from 'electron';

export const ELECTRON_APP_ORIGIN = 'uba://app';

/**
 * Returns hardened `webPreferences` for the main application `BrowserWindow`.
 *
 * Security controls:
 * - `contextIsolation: true`: prevents page scripts from touching Node/Electron globals.
 * - `nodeIntegration: false`: blocks `require()` / `process` inside the Angular renderer.
 * - `sandbox: true`: isolates renderer process via Chromium OS sandbox.
 * - `webSecurity: true`: enforces origin boundaries and CSP.
 */
export function buildSecureWebPreferences(preloadPath: string): Electron.WebPreferences {
  return {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    nodeIntegrationInWorker: false,
    sandbox: true,
    webSecurity: true,
    allowRunningInsecureContent: false,
    spellcheck: true,
  };
}

/**
 * Attaches strict navigation and popup restrictions to the application `WebContents`.
 */
export function enforceNavigationSecurity(
  win: BrowserWindow,
  allowedOrigins: readonly string[],
): void {
  const contents: WebContents = win.webContents;

  const isAllowedUrl = (targetUrl: string): boolean =>
    allowedOrigins.some((origin) => targetUrl.startsWith(origin));

  contents.setWindowOpenHandler(() => ({ action: 'deny' }));

  contents.on('will-navigate', (event, navigationUrl) => {
    if (!isAllowedUrl(navigationUrl)) {
      event.preventDefault();
    }
  });
}

/**
 * Registers a Content Security Policy header on all responses served inside the Electron session.
 */
export function applyDesktopCsp(targetSession: Session): void {
  targetSession.webRequest.onHeadersReceived((details, callback) => {
    const csp = [
      "default-src 'self' uba:",
      "script-src 'self' 'wasm-unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' uba:",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
    ].join('; ');

    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

/**
 * Verifies that an incoming IPC event originated from an authorized local app frame.
 */
export function assertTrustedIpcSender(
  event: Electron.IpcMainInvokeEvent,
  allowedOrigins: readonly string[],
): void {
  const senderUrl = event.senderFrame?.url ?? '';
  if (!allowedOrigins.some((origin) => senderUrl.startsWith(origin))) {
    throw new Error(`Rejected IPC invocation from untrusted origin: "${senderUrl}"`);
  }
}
