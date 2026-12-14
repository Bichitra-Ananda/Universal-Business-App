/**
 * Strongly typed IPC channel names shared between Electron main and preload.
 */
export const IPC_CHANNELS = {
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

export type ElectronSqlParamValue = string | number | boolean | null | Uint8Array;
export type ElectronSqlParams =
  readonly ElectronSqlParamValue[] | Readonly<Record<string, ElectronSqlParamValue>>;

export interface ElectronSaveFileRequest {
  readonly defaultFilename: string;
  readonly data: string | Uint8Array;
  readonly mimeType: string;
}

export interface ElectronSaveFileResult {
  readonly saved: boolean;
  readonly canceled: boolean;
  readonly filePath?: string;
}

export interface ElectronAppInfo {
  readonly platform: NodeJS.Platform;
  readonly arch: string;
  readonly electronVersion: string;
  readonly nodeVersion: string;
  readonly appVersion: string;
  readonly userDataPath: string;
}
