import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideServiceWorker } from '@angular/service-worker';
import { Capacitor } from '@capacitor/core';
import { getElectronBridge } from '@core/database/adapters/electron-bridge.model';
import { provideDatabaseLayer } from '@core/database/database.providers';
import { DatabaseService } from '@core/database/database.service';
import { GlobalErrorHandler } from '@core/errors/global-error-handler';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { provideExpensesModule } from '@features/expenses/expenses.module';
import { provideTodosModule } from '@features/todos/todos.module';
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
    provideTodosModule(),
    provideExpensesModule(),
    provideAppInitializer(async () => {
      const databaseService = inject(DatabaseService);
      const preferencesService = inject(AppPreferencesService);
      const report = await databaseService.autoSetupDatabase();
      if (report && databaseService.isReady()) {
        await preferencesService.loadFromDatabase();
      }
    }),
    provideServiceWorker('ngsw-worker.js', {
      enabled: !isDevMode() && isWebRuntime,
      registrationStrategy: 'registerImmediately',
    }),
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
  ],
};
