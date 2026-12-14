import { EnvironmentProviders, Injector, makeEnvironmentProviders } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { CapacitorSqliteAdapter } from './adapters/capacitor-sqlite.adapter';
import { getElectronBridge } from './adapters/electron-bridge.model';
import { ElectronSqliteAdapter } from './adapters/electron-sqlite.adapter';
import { WebSqliteAdapter } from './adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from './database-adapter.interface';
import {
  BINARY_PERSISTENCE_STORE,
  IndexedDbBinaryStore,
  MemoryBinaryStore,
} from './storage/binary-persistence-store';

/**
 * Registers the platform-appropriate database persistence store and SQLite adapter.
 *
 * - **Electron Desktop**: `ElectronSqliteAdapter` (IPC -> native `node:sqlite`).
 * - **Android (Capacitor)**: `CapacitorSqliteAdapter` (native `@capacitor-community/sqlite`).
 * - **Web / Browser**: `WebSqliteAdapter` (`sql.js` WASM -> IndexedDB, with `MemoryBinaryStore` in Node/jsdom tests).
 */
export function provideDatabaseLayer(): EnvironmentProviders {
  return makeEnvironmentProviders([
    ElectronSqliteAdapter,
    CapacitorSqliteAdapter,
    WebSqliteAdapter,
    {
      provide: BINARY_PERSISTENCE_STORE,
      useFactory: () =>
        typeof indexedDB !== 'undefined' ? new IndexedDbBinaryStore() : new MemoryBinaryStore(),
    },
    {
      provide: DATABASE_ADAPTER,
      useFactory: (injector: Injector) => {
        if (getElectronBridge()) {
          return injector.get(ElectronSqliteAdapter);
        }
        if (Capacitor.isNativePlatform()) {
          return injector.get(CapacitorSqliteAdapter);
        }
        return injector.get(WebSqliteAdapter);
      },
      deps: [Injector],
    },
  ]);
}
