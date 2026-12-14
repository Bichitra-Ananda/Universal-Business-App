import { InjectionToken } from '@angular/core';
import { DatabaseOpenOptions, SqlExecuteResult, SqlParams } from './database.model';

/**
 * Platform-agnostic local database adapter contract.
 *
 * Implementations:
 * - Web (Phase 3): `WebSqliteAdapter` (`sql.js` WASM + IndexedDB persistence)
 * - Windows Desktop (Phase 7): Electron IPC bridge to main-process SQLite
 * - Android (Phase 8): Capacitor native SQLite plugin adapter
 *
 * Security & Architecture:
 * Angular UI components must NEVER inject `DATABASE_ADAPTER` directly.
 * Only `DatabaseService` and repository classes interact with this contract,
 * and every SQL statement must use parameterized bindings (`params`).
 */
export interface DatabaseAdapter {
  /** Human-readable adapter name for diagnostics (e.g. `'WebSqliteWasm'`). */
  readonly adapterName: string;

  /** Storage location description (never exposes sensitive host secrets). */
  readonly locationLabel: string;

  /** Opens an existing database or creates a new one when `createIfMissing` is true. */
  open(options: DatabaseOpenOptions): Promise<void>;

  /** Flushes pending state and closes the active database handle. */
  close(): Promise<void>;

  /** Returns true when a database connection is currently open. */
  isOpen(): boolean;

  /** Checks whether a database with the given logical name already exists in local storage. */
  exists(databaseName: string): Promise<boolean>;

  /** Executes a parameterized DDL/DML statement (`INSERT`, `UPDATE`, `DELETE`, `CREATE`, `PRAGMA`). */
  execute(sql: string, params?: SqlParams): Promise<SqlExecuteResult>;

  /** Executes a parameterized `SELECT` / `PRAGMA` query and returns all matching rows. */
  query<T extends Record<string, unknown>>(sql: string, params?: SqlParams): Promise<readonly T[]>;

  /** Executes a parameterized query and returns the first row or `null`. */
  queryOne<T extends Record<string, unknown>>(sql: string, params?: SqlParams): Promise<T | null>;

  /** Runs an asynchronous unit of work inside an atomic database transaction. */
  transaction<T>(work: () => Promise<T>): Promise<T>;

  /** Returns the current persisted byte size of the database. */
  getSizeBytes(): Promise<number>;

  /** Exports the full binary SQLite database image for backup or file export. */
  exportBinary(): Promise<Uint8Array>;

  /**
   * Atomically validates and replaces the active database binary image.
   * Implementations must verify SQLite integrity before replacing live storage.
   */
  importBinary(data: Uint8Array): Promise<void>;

  /**
   * Permanently deletes the persisted database image for a given name.
   * Intended strictly for explicit user reset or automated testing.
   */
  deleteStorage(databaseName: string): Promise<void>;
}

/**
 * Dependency injection token for providing the active platform's `DatabaseAdapter`.
 */
export const DATABASE_ADAPTER = new InjectionToken<DatabaseAdapter>('DATABASE_ADAPTER');
