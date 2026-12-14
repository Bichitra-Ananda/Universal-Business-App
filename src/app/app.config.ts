import {
  ApplicationConfig,
  ErrorHandler,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { Capacitor } from '@capacitor/core';
import { getElectronBridge } from '@core/database/adapters/electron-bridge.model';
import { provideDatabaseLayer } from '@core/database/database.providers';
import { GlobalErrorHandler } from '@core/errors/global-error-handler';
import { routes } from './app.routes';

const isWebRuntime = !getElectronBridge() && !Capacitor.isNativePlatform();

/**
 * Root Angular application configuration.
 *
 * Registers:
 * - Global browser error listeners and centralized `GlobalErrorHandler`.
 * - Lazy-loaded standalone router configuration.
 * - Platform-appropriate local database adapter (Electron, Capacitor Android, or Web).
 * - Web Service Worker offline asset caching (`ngsw-worker.js`) for Web production builds.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideDatabaseLayer(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && isWebRuntime,
      registrationStrategy: 'registerImmediately',
    }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
};
