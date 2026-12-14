import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { GlobalErrorHandler } from '@core/errors/global-error-handler';
import { routes } from './app.routes';

/**
 * Root Angular application configuration.
 *
 * Registers global browser error listeners, the centralized `GlobalErrorHandler`,
 * and the lazy-loaded standalone router configuration.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
};
