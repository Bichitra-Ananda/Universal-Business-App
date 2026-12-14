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

const MAX_BINARY_IMPORT_BYTES = 100 * 1024 * 1024;

function assertRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Invalid IPC payload for ${label}.`);
  }
  return value as Record<string, unknown>;
}

function assertSqlPayload(value: unknown): SqlInvokePayload {
  const rec = assertRecord(value, 'SQL operation');
  if (typeof rec['sql'] !== 'string' || !rec['sql'].trim()) {
    throw new Error('Invalid SQL statement.');
  }
  const params = rec['params'];
  if (params !== undefined && typeof params !== 'object') {
    throw new Error('Invalid SQL parameter bindings.');
  }
  return {
    sql: rec['sql'],
    params: params as ElectronSqlParams | undefined,
  };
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

  secureHandle<unknown, { readonly locationLabel: string }>(IPC_CHANNELS.DB_OPEN, (rawPayload) => {
    const rec = assertRecord(rawPayload, 'DB_OPEN');
    if (typeof rec['databaseName'] !== 'string') {
      throw new Error('Invalid databaseName.');
    }
    const createIfMissing =
      rec['createIfMissing'] === undefined ? true : Boolean(rec['createIfMissing']);
    const payload: OpenDbPayload = {
      databaseName: rec['databaseName'],
      createIfMissing,
    };
    return sqliteManager.open(payload.databaseName, payload.createIfMissing);
  });

  secureHandle<void, void>(IPC_CHANNELS.DB_CLOSE, () => {
    sqliteManager.close();
  });

  secureHandle<unknown, boolean>(IPC_CHANNELS.DB_EXISTS, (databaseName) => {
    if (typeof databaseName !== 'string') {
      throw new Error('Invalid databaseName.');
    }
    return sqliteManager.exists(databaseName);
  });

  secureHandle<unknown, { readonly changes: number; readonly lastInsertRowId: number | null }>(
    IPC_CHANNELS.DB_EXECUTE,
    (rawPayload) => {
      const payload = assertSqlPayload(rawPayload);
      return sqliteManager.execute(payload.sql, payload.params);
    },
  );

  secureHandle<unknown, readonly Record<string, unknown>[]>(IPC_CHANNELS.DB_QUERY, (rawPayload) => {
    const payload = assertSqlPayload(rawPayload);
    return sqliteManager.query(payload.sql, payload.params);
  });

  secureHandle<unknown, Record<string, unknown> | null>(IPC_CHANNELS.DB_QUERY_ONE, (rawPayload) => {
    const payload = assertSqlPayload(rawPayload);
    return sqliteManager.queryOne(payload.sql, payload.params);
  });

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

  secureHandle<unknown, void>(IPC_CHANNELS.DB_IMPORT_BINARY, (rawBytes) => {
    const bytes =
      rawBytes instanceof Uint8Array
        ? rawBytes
        : rawBytes instanceof ArrayBuffer
          ? new Uint8Array(rawBytes)
          : null;
    if (!bytes || bytes.byteLength > MAX_BINARY_IMPORT_BYTES) {
      throw new Error('Invalid or oversized SQLite binary import.');
    }
    sqliteManager.importBinary(bytes);
  });

  secureHandle<unknown, void>(IPC_CHANNELS.DB_DELETE_STORAGE, (databaseName) => {
    if (typeof databaseName !== 'string') {
      throw new Error('Invalid databaseName.');
    }
    sqliteManager.deleteStorage(databaseName);
  });

  secureHandle<unknown, ReturnType<typeof saveBackupOrExportFile>>(
    IPC_CHANNELS.FILE_SAVE,
    (rawRequest) => {
      const rec = assertRecord(rawRequest, 'FILE_SAVE');
      if (
        typeof rec['defaultFilename'] !== 'string' ||
        typeof rec['mimeType'] !== 'string' ||
        (typeof rec['data'] !== 'string' && !(rec['data'] instanceof Uint8Array))
      ) {
        throw new Error('Invalid file save request.');
      }
      const byteSize =
        typeof rec['data'] === 'string'
          ? Buffer.byteLength(rec['data'], 'utf8')
          : rec['data'].byteLength;
      if (byteSize > MAX_BINARY_IMPORT_BYTES) {
        throw new Error('File exceeds maximum export limit.');
      }
      const request: ElectronSaveFileRequest = {
        defaultFilename: rec['defaultFilename'],
        data: rec['data'],
        mimeType: rec['mimeType'],
      };
      return saveBackupOrExportFile(getMainWindow(), request);
    },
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
