import { app, BrowserWindow, ipcMain } from 'electron';
import { saveBackupOrExportFile } from '../backup/file-backup.service';
import { ElectronSqliteManager } from '../database/sqlite-manager';
import { assertTrustedIpcSender } from '../security/window-security';
import { ElectronSaveFileRequest, ElectronSqlParams, IPC_CHANNELS } from './ipc-channels';

interface SqlInvokePayload {
  readonly sql: string;
  readonly params?: ElectronSqlParams;
}

interface OpenDbPayload {
  readonly databaseName: string;
  readonly createIfMissing?: boolean;
}

/**
 * Registers all validated main-process IPC handlers for app metadata,
 * native SQLite operations, and native save dialogs.
 */
export function registerElectronIpcHandlers(params: {
  readonly sqliteManager: ElectronSqliteManager;
  readonly allowedOrigins: readonly string[];
  readonly getMainWindow: () => BrowserWindow | null;
}): void {
  const { sqliteManager, allowedOrigins, getMainWindow } = params;

  const secureHandle = <TArg, TResult>(
    channel: string,
    handler: (arg: TArg) => Promise<TResult> | TResult,
  ): void => {
    ipcMain.removeHandler(channel);
    ipcMain.handle(channel, (event, arg: TArg) => {
      assertTrustedIpcSender(event, allowedOrigins);
      return handler(arg);
    });
  };

  secureHandle<void, ReturnType<typeof getAppInfo>>(IPC_CHANNELS.APP_GET_INFO, () => getAppInfo());

  secureHandle<OpenDbPayload, { readonly locationLabel: string }>(IPC_CHANNELS.DB_OPEN, (payload) =>
    sqliteManager.open(payload.databaseName, payload.createIfMissing ?? true),
  );

  secureHandle<void, void>(IPC_CHANNELS.DB_CLOSE, () => {
    sqliteManager.close();
  });

  secureHandle<string, boolean>(IPC_CHANNELS.DB_EXISTS, (databaseName) =>
    sqliteManager.exists(databaseName),
  );

  secureHandle<
    SqlInvokePayload,
    { readonly changes: number; readonly lastInsertRowId: number | null }
  >(IPC_CHANNELS.DB_EXECUTE, (payload) => sqliteManager.execute(payload.sql, payload.params));

  secureHandle<SqlInvokePayload, readonly Record<string, unknown>[]>(
    IPC_CHANNELS.DB_QUERY,
    (payload) => sqliteManager.query(payload.sql, payload.params),
  );

  secureHandle<SqlInvokePayload, Record<string, unknown> | null>(
    IPC_CHANNELS.DB_QUERY_ONE,
    (payload) => sqliteManager.queryOne(payload.sql, payload.params),
  );

  secureHandle<void, void>(IPC_CHANNELS.DB_TX_BEGIN, () => {
    sqliteManager.beginTransaction();
  });

  secureHandle<void, void>(IPC_CHANNELS.DB_TX_COMMIT, () => {
    sqliteManager.commitTransaction();
  });

  secureHandle<void, void>(IPC_CHANNELS.DB_TX_ROLLBACK, () => {
    sqliteManager.rollbackTransaction();
  });

  secureHandle<void, number>(IPC_CHANNELS.DB_GET_SIZE, () => sqliteManager.getSizeBytes());

  secureHandle<void, Uint8Array>(IPC_CHANNELS.DB_EXPORT_BINARY, () => sqliteManager.exportBinary());

  secureHandle<Uint8Array, void>(IPC_CHANNELS.DB_IMPORT_BINARY, (bytes) => {
    sqliteManager.importBinary(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  });

  secureHandle<string, void>(IPC_CHANNELS.DB_DELETE_STORAGE, (databaseName) => {
    sqliteManager.deleteStorage(databaseName);
  });

  secureHandle<ElectronSaveFileRequest, ReturnType<typeof saveBackupOrExportFile>>(
    IPC_CHANNELS.FILE_SAVE,
    (request) => saveBackupOrExportFile(getMainWindow(), request),
  );

  function getAppInfo() {
    return {
      platform: process.platform,
      arch: process.arch,
      electronVersion: process.versions.electron,
      nodeVersion: process.versions.node,
      appVersion: app.getVersion(),
      userDataPath: sqliteManager.locationLabel,
    };
  }
}
