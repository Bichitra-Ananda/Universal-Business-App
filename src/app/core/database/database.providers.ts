import { EnvironmentProviders, Injector, makeEnvironmentProviders } from '@angular/core';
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
 * - **Web / Browser**: `WebSqliteAdapter` (`sql.js` WASM -> IndexedDB, with `MemoryBinaryStore` in Node/jsdom tests).
 * - **Android (Phase 8)**: Capacitor native SQLite adapter.
 */
export function provideDatabaseLayer(): EnvironmentProviders {
  return makeEnvironmentProviders([
    ElectronSqliteAdapter,
    WebSqliteAdapter,
    {
      provide: BINARY_PERSISTENCE_STORE,
      useFactory: () =>
        typeof indexedDB !== 'undefined' ? new IndexedDbBinaryStore() : new MemoryBinaryStore(),
    },
    {
      provide: DATABASE_ADAPTER,
      useFactory: (injector: Injector) =>
        getElectronBridge() ? injector.get(ElectronSqliteAdapter) : injector.get(WebSqliteAdapter),
      deps: [Injector],
    },
  ]);
}
