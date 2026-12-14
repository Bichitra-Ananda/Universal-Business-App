import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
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
 * Phase 3 provides the Web SQLite WASM + IndexedDB implementation (with an automatic
 * in-memory fallback when running under Node/jsdom unit tests).
 * Phases 7 and 8 will plug in Electron IPC SQLite and Capacitor Android SQLite adapters
 * behind the same `DATABASE_ADAPTER` token.
 */
export function provideDatabaseLayer(): EnvironmentProviders {
  return makeEnvironmentProviders([
    {
      provide: BINARY_PERSISTENCE_STORE,
      useFactory: () =>
        typeof indexedDB !== 'undefined' ? new IndexedDbBinaryStore() : new MemoryBinaryStore(),
    },
    {
      provide: DATABASE_ADAPTER,
      useClass: WebSqliteAdapter,
    },
  ]);
}
