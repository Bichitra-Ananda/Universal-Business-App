import { app, BrowserWindow, net, protocol, session } from 'electron';
import { existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ElectronSqliteManager } from '../database/sqlite-manager';
import { registerElectronIpcHandlers } from '../ipc/register-ipc';
import {
  applyDesktopCsp,
  buildSecureWebPreferences,
  ELECTRON_APP_ORIGIN,
  enforceNavigationSecurity,
} from '../security/window-security';

// Register `uba://` as a privileged secure origin before `app.whenReady()`
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'uba',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;
let sqliteManager: ElectronSqliteManager | null = null;

function resolveAngularDistDir(): string {
  // Packaged ASAR/resources path or workspace dist path
  const appRoot = app.getAppPath();
  return join(appRoot, 'dist', 'universal-business-app', 'browser');
}

function registerAppProtocol(distDir: string): void {
  protocol.handle('uba', (request) => {
    const reqUrl = new URL(request.url);
    const safeRel = normalize(decodeURIComponent(reqUrl.pathname)).replace(/^(\.\.[/\\])+/, '');
    let targetPath = join(distDir, safeRel === '/' || safeRel === '\\' ? 'index.html' : safeRel);

    if (!existsSync(targetPath) || statSync(targetPath).isDirectory()) {
      // SPA route fallback for routes without a static file extension
      if (!extname(reqUrl.pathname)) {
        targetPath = join(distDir, 'index.html');
      } else {
        return new Response('Not Found', { status: 404 });
      }
    }

    return net.fetch(pathToFileURL(targetPath).toString());
  });
}

function createMainWindow(allowedOrigins: readonly string[]): BrowserWindow {
  const preloadPath = join(__dirname, '..', 'preload', 'preload.js');
  const iconPath = join(resolveAngularDistDir(), 'icons', 'icon-512x512.png');

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: 'Universal Business App',
    show: false,
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    webPreferences: buildSecureWebPreferences(preloadPath),
  });

  enforceNavigationSecurity(win, allowedOrigins);

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  const devUrl = process.env['ELECTRON_DEV_URL'];
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadURL(`${ELECTRON_APP_ORIGIN}/welcome`);
  }

  return win;
}

function resolveDatabaseRootDir(): string {
  const customDataDir = process.env['UBA_DATA_DIR'];
  if (customDataDir) {
    return customDataDir;
  }
  return join(app.getPath('appData'), 'Universal Business App', 'data');
}

function bootstrapElectron(): void {
  const customUserData = process.env['UBA_USER_DATA_DIR'];
  if (customUserData) {
    app.setPath('userData', customUserData);
  }

  const singleInstanceLock = app.requestSingleInstanceLock();
  if (!singleInstanceLock) {
    app.quit();
    return;
  }

  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    const distDir = resolveAngularDistDir();
    registerAppProtocol(distDir);
    applyDesktopCsp(session.defaultSession);

    const devUrl = process.env['ELECTRON_DEV_URL'];
    const allowedOrigins = devUrl ? [ELECTRON_APP_ORIGIN, devUrl] : [ELECTRON_APP_ORIGIN];

    sqliteManager = new ElectronSqliteManager(resolveDatabaseRootDir());
    registerElectronIpcHandlers({
      sqliteManager,
      allowedOrigins,
      getMainWindow: () => mainWindow,
    });

    mainWindow = createMainWindow(allowedOrigins);

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createMainWindow(allowedOrigins);
      }
    });
  });

  app.on('before-quit', () => {
    sqliteManager?.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      sqliteManager?.close();
      app.quit();
    }
  });
}

bootstrapElectron();
