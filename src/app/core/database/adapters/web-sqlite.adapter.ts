import { Injectable, inject } from '@angular/core';
import initSqlJs, { BindParams, Database, SqlJsStatic, SqlValue } from 'sql.js';
import { AppError } from '../../errors/app-error.model';
import { LoggerService } from '../../logging/logger.service';
import { DatabaseAdapter } from '../database-adapter.interface';
import { DatabaseOpenOptions, SqlExecuteResult, SqlParamValue, SqlParams } from '../database.model';
import {
  BINARY_PERSISTENCE_STORE,
  BinaryPersistenceStore,
} from '../storage/binary-persistence-store';

const SQLITE_MAGIC_HEADER = 'SQLite format 3\0';

/**
 * Web SQLite WASM (`sql.js`) implementation of `DatabaseAdapter`.
 *
 * Persistence:
 * SQLite executes in WebAssembly memory for full ACID transactions, foreign keys,
 * indexes, and parameterized SQL compatibility, while flushing database binary
 * snapshots to `BinaryPersistenceStore` (IndexedDB in browsers) after writes/commits.
 */
@Injectable()
export class WebSqliteAdapter implements DatabaseAdapter {
  private readonly store: BinaryPersistenceStore = inject(BINARY_PERSISTENCE_STORE);
  private readonly logger = inject(LoggerService);

  private sqlJs: SqlJsStatic | null = null;
  private db: Database | null = null;
  private activeDatabaseName: string | null = null;
  private transactionDepth = 0;
  private operationChain: Promise<void> = Promise.resolve();

  readonly adapterName = 'WebSqliteWasm';

  get locationLabel(): string {
    return `Browser ${this.store.storeName} (${this.activeDatabaseName ?? 'not opened'})`;
  }

  async open(options: DatabaseOpenOptions): Promise<void> {
    const dbName = options.databaseName.trim();
    if (!dbName) {
      throw new AppError('VALIDATION_ERROR', 'Database name cannot be empty.');
    }

    if (this.db && this.activeDatabaseName === dbName) {
      return;
    }

    if (this.db) {
      await this.close();
    }

    const SQL = await this.loadSqlJs();
    const existingBytes = await this.store.load(dbName);

    if (!existingBytes && options.createIfMissing === false) {
      throw new AppError(
        'DATABASE_ERROR',
        'No existing local database was found. Create a database first.',
        `Database "${dbName}" not found in ${this.store.storeName}`,
      );
    }

    try {
      this.db = existingBytes ? new SQL.Database(existingBytes) : new SQL.Database();
      this.activeDatabaseName = dbName;
      this.transactionDepth = 0;

      this.db.run('PRAGMA foreign_keys = ON;');

      if (!existingBytes) {
        await this.persistCurrentDatabase();
      }
    } catch (error) {
      this.db?.close();
      this.db = null;
      this.activeDatabaseName = null;
      throw new AppError(
        'DATABASE_ERROR',
        'Failed to open the local SQLite database.',
        error instanceof Error ? error.message : String(error),
        error,
      );
    }
  }

  async close(): Promise<void> {
    if (!this.db) {
      return;
    }

    try {
      await this.persistCurrentDatabase();
    } finally {
      this.db.close();
      this.db = null;
      this.activeDatabaseName = null;
      this.transactionDepth = 0;
    }
  }

  isOpen(): boolean {
    return this.db !== null;
  }

  async exists(databaseName: string): Promise<boolean> {
    return this.store.exists(databaseName);
  }

  async execute(sql: string, params?: SqlParams): Promise<SqlExecuteResult> {
    const db = this.requireDb();
    const bound = this.toSqlJsBindings(params);
    const stmt = db.prepare(sql);

    try {
      if (bound !== undefined) {
        stmt.bind(bound);
      }
      while (stmt.step()) {
        // Consume statement to completion for DDL/DML/RETURNING.
      }
    } catch (error) {
      throw new AppError(
        'DATABASE_ERROR',
        'Database write operation failed.',
        error instanceof Error ? error.message : String(error),
        error,
      );
    } finally {
      stmt.free();
    }

    const changes = db.getRowsModified();
    const lastIdRows = await this.query<{ readonly id: number }>(
      'SELECT last_insert_rowid() AS id;',
    );
    const lastInsertRowId = lastIdRows[0]?.id ?? null;

    if (this.transactionDepth === 0) {
      await this.persistCurrentDatabase();
    }

    return { changes, lastInsertRowId };
  }

  async query<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<readonly T[]> {
    const db = this.requireDb();
    const bound = this.toSqlJsBindings(params);
    const stmt = db.prepare(sql);
    const rows: T[] = [];

    try {
      if (bound !== undefined) {
        stmt.bind(bound);
      }
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } catch (error) {
      throw new AppError(
        'DATABASE_ERROR',
        'Database query failed.',
        error instanceof Error ? error.message : String(error),
        error,
      );
    } finally {
      stmt.free();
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
    // Serialize top-level transactions so concurrent async services cannot overlap BEGIN/COMMIT.
    if (this.transactionDepth === 0) {
      return this.enqueueOperation(() => this.runTransactionBody(work));
    }
    return this.runTransactionBody(work);
  }

  async getSizeBytes(): Promise<number> {
    if (this.db) {
      return this.db.export().byteLength;
    }
    if (this.activeDatabaseName) {
      const stored = await this.store.load(this.activeDatabaseName);
      return stored?.byteLength ?? 0;
    }
    return 0;
  }

  async exportBinary(): Promise<Uint8Array> {
    const db = this.requireDb();
    return db.export();
  }

  async importBinary(data: Uint8Array): Promise<void> {
    this.assertValidSqliteHeader(data);
    const dbName = this.activeDatabaseName;
    if (!dbName) {
      throw new AppError('DATABASE_ERROR', 'Open or create a database before importing.');
    }

    const SQL = await this.loadSqlJs();
    let candidateDb: Database | null = null;

    try {
      candidateDb = new SQL.Database(data);
      const integrityStmt = candidateDb.prepare('PRAGMA integrity_check;');
      let integrityResult = '';
      try {
        if (integrityStmt.step()) {
          const row = integrityStmt.getAsObject() as { integrity_check?: string };
          integrityResult = String(row.integrity_check ?? '');
        }
      } finally {
        integrityStmt.free();
      }

      if (integrityResult.toLowerCase() !== 'ok') {
        throw new AppError(
          'DATABASE_ERROR',
          'Imported file failed SQLite integrity verification.',
          `integrity_check returned "${integrityResult}"`,
        );
      }

      candidateDb.run('PRAGMA foreign_keys = ON;');
      const previousDb = this.db;
      this.db = candidateDb;
      candidateDb = null;
      this.transactionDepth = 0;

      previousDb?.close();
      await this.persistCurrentDatabase();
    } catch (error) {
      candidateDb?.close();
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError(
        'DATABASE_ERROR',
        'Imported file is not a valid SQLite database.',
        error instanceof Error ? error.message : String(error),
        error,
      );
    }
  }

  async deleteStorage(databaseName: string): Promise<void> {
    if (this.activeDatabaseName === databaseName && this.db) {
      this.db.close();
      this.db = null;
      this.activeDatabaseName = null;
      this.transactionDepth = 0;
    }
    await this.store.remove(databaseName);
  }

  private async runTransactionBody<T>(work: () => Promise<T>): Promise<T> {
    const db = this.requireDb();
    const depth = this.transactionDepth;
    const savepointName = `uba_sp_${depth}`;

    if (depth === 0) {
      db.run('BEGIN IMMEDIATE;');
    } else {
      db.run(`SAVEPOINT ${savepointName};`);
    }

    this.transactionDepth++;

    try {
      const result = await work();
      this.transactionDepth--;

      if (depth === 0) {
        db.run('COMMIT;');
        await this.persistCurrentDatabase();
      } else {
        db.run(`RELEASE SAVEPOINT ${savepointName};`);
      }

      return result;
    } catch (error) {
      this.transactionDepth = Math.max(0, this.transactionDepth - 1);
      try {
        if (depth === 0) {
          db.run('ROLLBACK;');
        } else {
          db.run(`ROLLBACK TO SAVEPOINT ${savepointName};`);
          db.run(`RELEASE SAVEPOINT ${savepointName};`);
        }
      } catch (rollbackError) {
        this.logger.error('WebSqliteAdapter', 'Transaction rollback failed', { rollbackError });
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

  private async persistCurrentDatabase(): Promise<void> {
    if (!this.db || !this.activeDatabaseName) {
      return;
    }
    const bytes = this.db.export();
    await this.store.save(this.activeDatabaseName, bytes);
  }

  private requireDb(): Database {
    if (!this.db) {
      throw new AppError(
        'DATABASE_ERROR',
        'Local database is not open. Open or initialize the database first.',
      );
    }
    return this.db;
  }

  private async loadSqlJs(): Promise<SqlJsStatic> {
    if (this.sqlJs) {
      return this.sqlJs;
    }

    const nodeProcess = (globalThis as { process?: { versions?: { node?: string } } }).process;
    const isJsdomOrNode = Boolean(nodeProcess?.versions?.node);

    this.sqlJs = await initSqlJs(
      isJsdomOrNode
        ? undefined
        : {
            locateFile: (file: string) => `assets/wasm/${file}`,
          },
    );
    return this.sqlJs;
  }

  private toSqlJsBindings(params?: SqlParams): BindParams | undefined {
    if (params === undefined) {
      return undefined;
    }
    if (Array.isArray(params)) {
      return params.map((value) => this.normalizeSqlValue(value));
    }
    const named: Record<string, SqlValue> = {};
    for (const [key, value] of Object.entries(params)) {
      named[key] = this.normalizeSqlValue(value);
    }
    return named;
  }

  private normalizeSqlValue(value: SqlParamValue): SqlValue {
    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }
    return value;
  }

  private assertValidSqliteHeader(data: Uint8Array): void {
    if (data.byteLength < 100) {
      throw new AppError('DATABASE_ERROR', 'Database file is empty or truncated.');
    }
    const header = new TextDecoder().decode(data.subarray(0, SQLITE_MAGIC_HEADER.length));
    if (header !== SQLITE_MAGIC_HEADER) {
      throw new AppError('DATABASE_ERROR', 'File does not contain a valid SQLite database header.');
    }
  }
}
