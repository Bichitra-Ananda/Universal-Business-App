import { Injectable, inject } from '@angular/core';
import { AppError } from '../../errors/app-error.model';
import { LoggerService } from '../../logging/logger.service';
import { DatabaseAdapter } from '../database-adapter.interface';
import { DatabaseOpenOptions, SqlExecuteResult, SqlParams } from '../database.model';
import { ElectronBridgeApi, getElectronBridge } from './electron-bridge.model';

/**
 * Electron desktop `DatabaseAdapter` communicating exclusively through the
 * hardened `window.ubaElectron` preload bridge to main-process native SQLite (`node:sqlite`).
 */
@Injectable()
export class ElectronSqliteAdapter implements DatabaseAdapter {
  private readonly logger = inject(LoggerService);

  private opened = false;
  private location = 'Electron AppData SQLite';
  private transactionDepth = 0;
  private operationChain: Promise<void> = Promise.resolve();

  readonly adapterName = 'ElectronNativeSqlite';

  get locationLabel(): string {
    return this.location;
  }

  async open(options: DatabaseOpenOptions): Promise<void> {
    const bridge = this.requireBridge();
    try {
      const result = await bridge.database.open(options);
      this.opened = true;
      this.location = result.locationLabel;
      this.transactionDepth = 0;
    } catch (error) {
      throw this.wrapError('Failed to open desktop SQLite database.', error);
    }
  }

  async close(): Promise<void> {
    const bridge = this.requireBridge();
    try {
      await bridge.database.close();
      this.opened = false;
      this.transactionDepth = 0;
    } catch (error) {
      throw this.wrapError('Failed to close desktop SQLite database.', error);
    }
  }

  isOpen(): boolean {
    return this.opened;
  }

  async exists(databaseName: string): Promise<boolean> {
    const bridge = this.requireBridge();
    try {
      return await bridge.database.exists(databaseName);
    } catch (error) {
      throw this.wrapError('Failed to check desktop database existence.', error);
    }
  }

  async execute(sql: string, params?: SqlParams): Promise<SqlExecuteResult> {
    const bridge = this.requireBridge();
    try {
      return await bridge.database.execute(sql, params);
    } catch (error) {
      throw this.wrapError('Desktop database write operation failed.', error);
    }
  }

  async query<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<readonly T[]> {
    const bridge = this.requireBridge();
    try {
      const rows = await bridge.database.query(sql, params);
      return rows as readonly T[];
    } catch (error) {
      throw this.wrapError('Desktop database query failed.', error);
    }
  }

  async queryOne<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<T | null> {
    const bridge = this.requireBridge();
    try {
      const row = await bridge.database.queryOne(sql, params);
      return (row as T | null) ?? null;
    } catch (error) {
      throw this.wrapError('Desktop database queryOne failed.', error);
    }
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    if (this.transactionDepth === 0) {
      return this.enqueueOperation(() => this.runTransactionBody(work));
    }
    return this.runTransactionBody(work);
  }

  async getSizeBytes(): Promise<number> {
    const bridge = this.requireBridge();
    try {
      return await bridge.database.getSizeBytes();
    } catch (error) {
      throw this.wrapError('Failed to read desktop database size.', error);
    }
  }

  async exportBinary(): Promise<Uint8Array> {
    const bridge = this.requireBridge();
    try {
      const data = await bridge.database.exportBinary();
      return data instanceof Uint8Array ? data : new Uint8Array(data);
    } catch (error) {
      throw this.wrapError('Failed to export desktop database binary.', error);
    }
  }

  async importBinary(data: Uint8Array): Promise<void> {
    const bridge = this.requireBridge();
    try {
      await bridge.database.importBinary(data);
      this.opened = true;
      this.transactionDepth = 0;
    } catch (error) {
      throw this.wrapError('Failed to import desktop SQLite binary.', error);
    }
  }

  async deleteStorage(databaseName: string): Promise<void> {
    const bridge = this.requireBridge();
    try {
      await bridge.database.deleteStorage(databaseName);
      this.opened = false;
      this.transactionDepth = 0;
    } catch (error) {
      throw this.wrapError('Failed to delete desktop database storage.', error);
    }
  }

  private async runTransactionBody<T>(work: () => Promise<T>): Promise<T> {
    const bridge = this.requireBridge();
    await bridge.database.beginTransaction();
    this.transactionDepth++;

    try {
      const result = await work();
      this.transactionDepth--;
      await bridge.database.commitTransaction();
      return result;
    } catch (error) {
      this.transactionDepth = Math.max(0, this.transactionDepth - 1);
      try {
        await bridge.database.rollbackTransaction();
      } catch (rollbackError) {
        this.logger.error('ElectronSqliteAdapter', 'IPC rollback failed', { rollbackError });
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

  private requireBridge(): ElectronBridgeApi {
    const bridge = getElectronBridge();
    if (!bridge) {
      throw new AppError('PLATFORM_UNSUPPORTED', 'Electron desktop IPC bridge is unavailable.');
    }
    return bridge;
  }

  private wrapError(userMessage: string, error: unknown): AppError {
    if (error instanceof AppError) {
      return error;
    }
    const technical = error instanceof Error ? error.message : String(error);
    return new AppError('DATABASE_ERROR', `${userMessage} (${technical})`, technical, error);
  }
}
