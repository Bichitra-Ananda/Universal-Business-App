import {
  ApplicationConfig,
  ErrorHandler,
  isDevMode,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { provideDatabaseLayer } from '@core/database/database.providers';
import { GlobalErrorHandler } from '@core/errors/global-error-handler';
import { routes } from './app.routes';

/**
 * Root Angular application configuration.
 *
 * Registers:
 * - Global browser error listeners and centralized `GlobalErrorHandler`.
 * - Lazy-loaded standalone router configuration.
 * - Platform-appropriate local database adapter and persistence store.
 * - Web Service Worker offline asset caching (`ngsw-worker.js`) for production builds.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideDatabaseLayer(),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode(),
      registrationStrategy: 'registerWhenStable:30000',
    }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
};
