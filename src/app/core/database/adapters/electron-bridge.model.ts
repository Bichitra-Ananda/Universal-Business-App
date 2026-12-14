import { SqlExecuteResult, SqlParams } from '../database.model';

/**
 * Renderer-side contract for the `window.ubaElectron` contextBridge API
 * exposed by `electron/preload/preload.ts`.
 */
export interface ElectronBridgeApi {
  readonly getAppInfo: () => Promise<{
    readonly platform: string;
    readonly arch: string;
    readonly electronVersion: string;
    readonly nodeVersion: string;
    readonly appVersion: string;
    readonly userDataPath: string;
  }>;
  readonly database: {
    readonly open: (options: {
      readonly databaseName: string;
      readonly createIfMissing?: boolean;
    }) => Promise<{ readonly locationLabel: string }>;
    readonly close: () => Promise<void>;
    readonly exists: (databaseName: string) => Promise<boolean>;
    readonly execute: (sql: string, params?: SqlParams) => Promise<SqlExecuteResult>;
    readonly query: (
      sql: string,
      params?: SqlParams,
    ) => Promise<readonly Record<string, unknown>[]>;
    readonly queryOne: (sql: string, params?: SqlParams) => Promise<Record<string, unknown> | null>;
    readonly beginTransaction: () => Promise<void>;
    readonly commitTransaction: () => Promise<void>;
    readonly rollbackTransaction: () => Promise<void>;
    readonly getSizeBytes: () => Promise<number>;
    readonly exportBinary: () => Promise<Uint8Array>;
    readonly importBinary: (data: Uint8Array) => Promise<void>;
    readonly deleteStorage: (databaseName: string) => Promise<void>;
  };
  readonly files: {
    readonly saveFile: (request: {
      readonly defaultFilename: string;
      readonly data: string | Uint8Array;
      readonly mimeType: string;
    }) => Promise<{
      readonly saved: boolean;
      readonly canceled: boolean;
      readonly filePath?: string;
    }>;
  };
}

export function getElectronBridge(): ElectronBridgeApi | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as Window & { readonly ubaElectron?: ElectronBridgeApi };
  return win.ubaElectron ?? null;
}
