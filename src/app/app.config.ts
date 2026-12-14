import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

/**
 * Root Angular application configuration.
 *
 * Registers global browser error listeners and standalone router providers.
 * Platform-specific database, security, and logging providers will be wired
 * here in Phases 2–4 via dependency injection tokens.
 */
export const appConfig: ApplicationConfig = {
  providers: [provideBrowserGlobalErrorListeners(), provideRouter(routes)],
};
