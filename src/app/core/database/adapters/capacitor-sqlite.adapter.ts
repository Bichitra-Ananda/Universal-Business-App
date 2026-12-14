import { InjectionToken, Injectable, inject } from '@angular/core';
import { CapacitorSQLite, CapacitorSQLitePlugin } from '@capacitor-community/sqlite';
import { Filesystem, FilesystemPlugin } from '@capacitor/filesystem';
import { AppError } from '../../errors/app-error.model';
import { LoggerService } from '../../logging/logger.service';
import { base64ToUint8Array, uint8ArrayToBase64 } from '../crypto-hash.util';
import { DatabaseAdapter } from '../database-adapter.interface';
import { DatabaseOpenOptions, SqlExecuteResult, SqlParamValue, SqlParams } from '../database.model';

const SQLITE_MAGIC_HEADER = 'SQLite format 3\0';

export type CapacitorSqliteContract = Pick<
  CapacitorSQLitePlugin,
  | 'isDatabase'
  | 'checkConnectionsConsistency'
  | 'createConnection'
  | 'open'
  | 'execute'
  | 'getUrl'
  | 'close'
  | 'closeConnection'
  | 'run'
  | 'query'
  | 'beginTransaction'
  | 'commitTransaction'
  | 'rollbackTransaction'
  | 'deleteDatabase'
>;

export type CapacitorFilesystemContract = Pick<FilesystemPlugin, 'stat' | 'readFile' | 'writeFile'>;

/**
 * Plain-object wrappers prevent Angular's injector from triggering Capacitor Proxy
 * `ngOnDestroy()` traps during TestBed teardown on non-native runtimes.
 */
export const CAPACITOR_SQLITE_PLUGIN = new InjectionToken<CapacitorSqliteContract>(
  'CAPACITOR_SQLITE_PLUGIN',
  {
    providedIn: 'root',
    factory: () => ({
      isDatabase: (o) => CapacitorSQLite.isDatabase(o),
      checkConnectionsConsistency: (o) => CapacitorSQLite.checkConnectionsConsistency(o),
      createConnection: (o) => CapacitorSQLite.createConnection(o),
      open: (o) => CapacitorSQLite.open(o),
      execute: (o) => CapacitorSQLite.execute(o),
      getUrl: (o) => CapacitorSQLite.getUrl(o),
      close: (o) => CapacitorSQLite.close(o),
      closeConnection: (o) => CapacitorSQLite.closeConnection(o),
      run: (o) => CapacitorSQLite.run(o),
      query: (o) => CapacitorSQLite.query(o),
      beginTransaction: (o) => CapacitorSQLite.beginTransaction(o),
      commitTransaction: (o) => CapacitorSQLite.commitTransaction(o),
      rollbackTransaction: (o) => CapacitorSQLite.rollbackTransaction(o),
      deleteDatabase: (o) => CapacitorSQLite.deleteDatabase(o),
    }),
  },
);

export const CAPACITOR_FILESYSTEM_PLUGIN = new InjectionToken<CapacitorFilesystemContract>(
  'CAPACITOR_FILESYSTEM_PLUGIN',
  {
    providedIn: 'root',
    factory: () => ({
      stat: (o) => Filesystem.stat(o),
      readFile: (o) => Filesystem.readFile(o),
      writeFile: (o) => Filesystem.writeFile(o),
    }),
  },
);

/**
 * Android native SQLite `DatabaseAdapter` backed by `@capacitor-community/sqlite`.
 *
 * Security & Reliability:
 * - Persists SQLite database files in Android private internal app storage.
 * - Enforces `PRAGMA foreign_keys = ON`.
 * - Serializes transactions and supports nested `SAVEPOINT` blocks.
 * - Validates SQLite headers and `PRAGMA integrity_check` before replacing databases on import.
 */
@Injectable()
export class CapacitorSqliteAdapter implements DatabaseAdapter {
  private readonly sqlite = inject(CAPACITOR_SQLITE_PLUGIN);
  private readonly filesystem = inject(CAPACITOR_FILESYSTEM_PLUGIN);
  private readonly logger = inject(LoggerService);

  private activeDatabaseName: string | null = null;
  private activeUrl: string | null = null;
  private opened = false;
  private transactionDepth = 0;
  private operationChain: Promise<void> = Promise.resolve();

  readonly adapterName = 'CapacitorNativeSqlite';

  get locationLabel(): string {
    return this.activeUrl ?? `Android Internal SQLite (${this.activeDatabaseName ?? 'closed'})`;
  }

  async open(options: DatabaseOpenOptions): Promise<void> {
    const dbName = options.databaseName.trim();
    if (!dbName) {
      throw new AppError('VALIDATION_ERROR', 'Database name cannot be empty.');
    }

    if (this.opened && this.activeDatabaseName === dbName) {
      return;
    }

    if (this.opened) {
      await this.close();
    }

    try {
      if (options.createIfMissing === false) {
        const existsRes = await this.sqlite.isDatabase({ database: dbName });
        if (!existsRes.result) {
          throw new AppError(
            'DATABASE_ERROR',
            'No existing local database was found. Create a database first.',
          );
        }
      }

      const consistency = await this.sqlite.checkConnectionsConsistency({
        dbNames: [dbName],
        openModes: ['RW'],
      });
      if (!consistency.result) {
        await this.sqlite.createConnection({
          database: dbName,
          encrypted: false,
          mode: 'no-encryption',
          version: 1,
          readonly: false,
        });
      }

      await this.sqlite.open({ database: dbName, readonly: false });
      await this.sqlite.execute({
        database: dbName,
        statements: 'PRAGMA foreign_keys = ON;',
        transaction: false,
      });

      const urlRes = await this.sqlite.getUrl({ database: dbName });
      this.activeDatabaseName = dbName;
      this.activeUrl = urlRes.url ?? null;
      this.opened = true;
      this.transactionDepth = 0;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw this.wrapError('Failed to open Android SQLite database.', error);
    }
  }

  async close(): Promise<void> {
    if (!this.opened || !this.activeDatabaseName) {
      return;
    }
    const dbName = this.activeDatabaseName;
    try {
      await this.sqlite.close({ database: dbName });
      await this.sqlite.closeConnection({ database: dbName });
    } catch (error) {
      throw this.wrapError('Failed to close Android SQLite database.', error);
    } finally {
      this.opened = false;
      this.activeDatabaseName = null;
      this.activeUrl = null;
      this.transactionDepth = 0;
    }
  }

  isOpen(): boolean {
    return this.opened;
  }

  async exists(databaseName: string): Promise<boolean> {
    try {
      const res = await this.sqlite.isDatabase({ database: databaseName.trim() });
      return Boolean(res.result);
    } catch (error) {
      throw this.wrapError('Failed to check Android database existence.', error);
    }
  }

  async execute(sql: string, params?: SqlParams): Promise<SqlExecuteResult> {
    const dbName = this.requireOpenDatabaseName();
    try {
      const values = this.toPositionalValues(params);
      const res = await this.sqlite.run({
        database: dbName,
        statement: sql,
        ...(values ? { values } : {}),
        transaction: this.transactionDepth === 0,
      });

      return {
        changes: Number(res.changes?.changes ?? 0),
        lastInsertRowId:
          res.changes?.lastId !== undefined && res.changes?.lastId !== null
            ? Number(res.changes.lastId)
            : null,
      };
    } catch (error) {
      throw this.wrapError('Android database write operation failed.', error);
    }
  }

  async query<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<readonly T[]> {
    const dbName = this.requireOpenDatabaseName();
    try {
      const values = this.toPositionalValues(params);
      const res = await this.sqlite.query({
        database: dbName,
        statement: sql,
        ...(values ? { values } : {}),
        readonly: false,
      });

      return (res.values ?? []) as readonly T[];
    } catch (error) {
      throw this.wrapError('Android database query failed.', error);
    }
  }

  async queryOne<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<T | null> {
    const rows = await this.query<T>(sql, params);
    return rows[0] ?? null;
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.transactionDepth === 0) {
      return this.enqueueOperation(() => this.runTransactionBody(work));
    }
    return this.runTransactionBody(work);
  }

  async getSizeBytes(): Promise<number> {
    const url = this.activeUrl;
    if (!url) {
      return 0;
    }
    try {
      const stat = await this.filesystem.stat({ path: url });
      return Number(stat.size ?? 0);
    } catch {
      return 0;
    }
  }

  async exportBinary(): Promise<Uint8Array> {
    const dbName = this.requireOpenDatabaseName();
    const url = this.activeUrl;
    if (!url) {
      throw new AppError('DATABASE_ERROR', 'Android database file URL is unavailable.');
    }

    try {
      await this.sqlite.execute({
        database: dbName,
        statements: 'PRAGMA wal_checkpoint(TRUNCATE);',
        transaction: false,
      });
      const file = await this.filesystem.readFile({ path: url });
      if (typeof file.data !== 'string') {
        const buffer = await file.data.arrayBuffer();
        return new Uint8Array(buffer);
      }
      return base64ToUint8Array(file.data);
    } catch (error) {
      throw this.wrapError('Failed to export Android SQLite database.', error);
    }
  }

  async importBinary(data: Uint8Array): Promise<void> {
    const dbName = this.requireOpenDatabaseName();
    const url = this.activeUrl;
    if (!url) {
      throw new AppError('DATABASE_ERROR', 'Open or create a database before importing.');
    }
    if (data.byteLength < 100) {
      throw new AppError('DATABASE_ERROR', 'Imported SQLite file is empty or truncated.');
    }

    const header = new TextDecoder().decode(data.subarray(0, SQLITE_MAGIC_HEADER.length));
    if (header !== SQLITE_MAGIC_HEADER) {
      throw new AppError('DATABASE_ERROR', 'File does not contain a valid SQLite 3 header.');
    }

    const previousBytes = await this.exportBinary();

    try {
      await this.close();
      await this.filesystem.writeFile({
        path: url,
        data: uint8ArrayToBase64(data),
      });
      await this.open({ databaseName: dbName, createIfMissing: false });

      const integrity = await this.queryOne<{ readonly integrity_check?: string }>(
        'PRAGMA integrity_check;',
      );
      if (String(integrity?.integrity_check ?? '').toLowerCase() !== 'ok') {
        throw new AppError('DATABASE_ERROR', 'Imported file failed SQLite integrity check.');
      }
    } catch (error) {
      // Restore previous valid binary on failure so active DB is never corrupted
      try {
        if (this.opened) {
          await this.close();
        }
        await this.filesystem.writeFile({
          path: url,
          data: uint8ArrayToBase64(previousBytes),
        });
        await this.open({ databaseName: dbName, createIfMissing: false });
      } catch (restoreError) {
        this.logger.error('CapacitorSqliteAdapter', 'Rollback after failed import failed', {
          restoreError,
        });
      }
      if (error instanceof AppError) {
        throw error;
      }
      throw this.wrapError('Failed to import Android SQLite database.', error);
    }
  }

  async deleteStorage(databaseName: string): Promise<void> {
    const dbName = databaseName.trim();
    try {
      if (this.opened && this.activeDatabaseName === dbName) {
        await this.close();
      }
      await this.sqlite.deleteDatabase({ database: dbName });
    } catch (error) {
      throw this.wrapError('Failed to delete Android database storage.', error);
    }
  }

  private async runTransactionBody<T>(work: () => Promise<T>): Promise<T> {
    const dbName = this.requireOpenDatabaseName();
    const depth = this.transactionDepth;
    const savepoint = `uba_sp_${depth}`;

    if (depth === 0) {
      await this.sqlite.beginTransaction({ database: dbName });
    } else {
      await this.sqlite.execute({
        database: dbName,
        statements: `SAVEPOINT ${savepoint};`,
        transaction: false,
      });
    }

    this.transactionDepth++;

    try {
      const result = await work();
      this.transactionDepth--;

      if (depth === 0) {
        await this.sqlite.commitTransaction({ database: dbName });
      } else {
        await this.sqlite.execute({
          database: dbName,
          statements: `RELEASE SAVEPOINT ${savepoint};`,
          transaction: false,
        });
      }

      return result;
    } catch (error) {
      this.transactionDepth = Math.max(0, this.transactionDepth - 1);
      try {
        if (depth === 0) {
          await this.sqlite.rollbackTransaction({ database: dbName });
        } else {
          await this.sqlite.execute({
            database: dbName,
            statements: `ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint};`,
            transaction: false,
          });
        }
      } catch (rollbackError) {
        this.logger.error('CapacitorSqliteAdapter', 'Android transaction rollback failed', {
          rollbackError,
        });
      }
      throw error;
    }
  }

  private enqueueOperation<T>(task: () => Promise<T>): Promise<T> {
    const next = this.operationChain.then(task, task);
    this.operationChain = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  private requireOpenDatabaseName(): string {
    if (!this.opened || !this.activeDatabaseName) {
      throw new AppError(
        'DATABASE_ERROR',
        'Local database is not open. Open or initialize the database first.',
      );
    }
    return this.activeDatabaseName;
  }

  private toPositionalValues(params?: SqlParams): SqlParamValue[] | undefined {
    if (params === undefined) {
      return undefined;
    }
    if (Array.isArray(params)) {
      return params.map((value) => (typeof value === 'boolean' ? (value ? 1 : 0) : value));
    }
    throw new AppError(
      'DATABASE_ERROR',
      'Named SQL parameters are not supported on the Capacitor SQLite adapter; use positional ? parameters.',
    );
  }

  private wrapError(userMessage: string, error: unknown): AppError {
    const technical = error instanceof Error ? error.message : String(error);
    return new AppError('DATABASE_ERROR', `${userMessage} (${technical})`, technical, error);
  }
}
