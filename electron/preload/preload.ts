import { contextBridge, ipcRenderer } from 'electron';
import type {
  ElectronAppInfo,
  ElectronSaveFileRequest,
  ElectronSaveFileResult,
  ElectronSqlParams,
} from '../ipc/ipc-channels';

/**
 * Sandboxed preload scripts (`sandbox: true`) may only `require('electron')` at runtime.
 * Channel names are therefore kept inline here matching `electron/ipc/ipc-channels.ts`.
 */
const CHANNELS = {
  APP_GET_INFO: 'uba:app:get-info',
  DB_OPEN: 'uba:db:open',
  DB_CLOSE: 'uba:db:close',
  DB_EXISTS: 'uba:db:exists',
  DB_EXECUTE: 'uba:db:execute',
  DB_QUERY: 'uba:db:query',
  DB_QUERY_ONE: 'uba:db:query-one',
  DB_TX_BEGIN: 'uba:db:tx-begin',
  DB_TX_COMMIT: 'uba:db:tx-commit',
  DB_TX_ROLLBACK: 'uba:db:tx-rollback',
  DB_GET_SIZE: 'uba:db:get-size',
  DB_EXPORT_BINARY: 'uba:db:export-binary',
  DB_IMPORT_BINARY: 'uba:db:import-binary',
  DB_DELETE_STORAGE: 'uba:db:delete-storage',
  FILE_SAVE: 'uba:file:save',
} as const;

/**
 * Strictly typed API exposed to the Angular renderer via `window.ubaElectron`.
 *
 * Security:
 * - Exposes only explicit domain methods (no raw `ipcRenderer`, no `fs`, no `sqlite` handles).
 * - Every call runs through validated `ipcRenderer.invoke` handlers in the main process.
 */
export interface UbaElectronApi {
  readonly getAppInfo: () => Promise<ElectronAppInfo>;
  readonly database: {
    readonly open: (options: {
      readonly databaseName: string;
      readonly createIfMissing?: boolean;
    }) => Promise<{ readonly locationLabel: string }>;
    readonly close: () => Promise<void>;
    readonly exists: (databaseName: string) => Promise<boolean>;
    readonly execute: (
      sql: string,
      params?: ElectronSqlParams,
    ) => Promise<{ readonly changes: number; readonly lastInsertRowId: number | null }>;
    readonly query: (
      sql: string,
      params?: ElectronSqlParams,
    ) => Promise<readonly Record<string, unknown>[]>;
    readonly queryOne: (
      sql: string,
      params?: ElectronSqlParams,
    ) => Promise<Record<string, unknown> | null>;
    readonly beginTransaction: () => Promise<void>;
    readonly commitTransaction: () => Promise<void>;
    readonly rollbackTransaction: () => Promise<void>;
    readonly getSizeBytes: () => Promise<number>;
    readonly exportBinary: () => Promise<Uint8Array>;
    readonly importBinary: (data: Uint8Array) => Promise<void>;
    readonly deleteStorage: (databaseName: string) => Promise<void>;
  };
  readonly files: {
    readonly saveFile: (request: ElectronSaveFileRequest) => Promise<ElectronSaveFileResult>;
  };
}

const api: UbaElectronApi = {
  getAppInfo: () => ipcRenderer.invoke(CHANNELS.APP_GET_INFO),
  database: {
    open: (options) => ipcRenderer.invoke(CHANNELS.DB_OPEN, options),
    close: () => ipcRenderer.invoke(CHANNELS.DB_CLOSE),
    exists: (databaseName) => ipcRenderer.invoke(CHANNELS.DB_EXISTS, databaseName),
    execute: (sql, params) => ipcRenderer.invoke(CHANNELS.DB_EXECUTE, { sql, params }),
    query: (sql, params) => ipcRenderer.invoke(CHANNELS.DB_QUERY, { sql, params }),
    queryOne: (sql, params) => ipcRenderer.invoke(CHANNELS.DB_QUERY_ONE, { sql, params }),
    beginTransaction: () => ipcRenderer.invoke(CHANNELS.DB_TX_BEGIN),
    commitTransaction: () => ipcRenderer.invoke(CHANNELS.DB_TX_COMMIT),
    rollbackTransaction: () => ipcRenderer.invoke(CHANNELS.DB_TX_ROLLBACK),
    getSizeBytes: () => ipcRenderer.invoke(CHANNELS.DB_GET_SIZE),
    exportBinary: () => ipcRenderer.invoke(CHANNELS.DB_EXPORT_BINARY),
    importBinary: (data) => ipcRenderer.invoke(CHANNELS.DB_IMPORT_BINARY, data),
    deleteStorage: (databaseName) => ipcRenderer.invoke(CHANNELS.DB_DELETE_STORAGE, databaseName),
  },
  files: {
    saveFile: (request) => ipcRenderer.invoke(CHANNELS.FILE_SAVE, request),
  },
};

contextBridge.exposeInMainWorld('ubaElectron', api);
