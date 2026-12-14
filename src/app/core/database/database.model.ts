/**
 * Primitive parameter types permitted in parameterized SQL queries.
 */
export type SqlParamValue = string | number | boolean | null | Uint8Array;

/**
 * Positional or named parameter bindings passed safely to SQL execution.
 */
export type SqlParams = readonly SqlParamValue[] | Readonly<Record<string, SqlParamValue>>;

/**
 * Lifecycle status of the local database connection.
 */
export type DatabaseStatus = 'uninitialized' | 'closed' | 'opening' | 'ready' | 'error';

/**
 * Outcome of automatic database initialization on application startup.
 */
export type DatabaseStartupOutcome = 'created_new' | 'opened_existing' | 'error' | null;

/**
 * Options passed when opening or creating a local database instance.
 */
export interface DatabaseOpenOptions {
  /** Logical database identifier (mapped to storage key on Web or filename on desktop/mobile). */
  readonly databaseName: string;
  /** When false, opening a missing database fails instead of creating an empty one. */
  readonly createIfMissing?: boolean;
}

/**
 * Result returned by write/DDL SQL statements.
 */
export interface SqlExecuteResult {
  readonly changes: number;
  readonly lastInsertRowId: number | null;
}

/**
 * Diagnostic snapshot describing current database health, schema version, and storage metrics.
 */
export interface DatabaseHealthReport {
  readonly status: DatabaseStatus;
  readonly databaseName: string;
  readonly databaseUuid: string | null;
  readonly adapterName: string;
  readonly location: string;
  readonly schemaVersion: number;
  readonly appliedMigrations: number;
  readonly coreTablesPresent: boolean;
  readonly integrityOk: boolean;
  readonly integrityMessage: string;
  readonly foreignKeysOk: boolean;
  readonly sizeBytes: number;
  readonly lastCheckedAt: string;
}

/**
 * Portable verified backup envelope produced by `DatabaseService.backupDatabase()`.
 */
export interface DatabaseBackupEnvelope {
  readonly formatVersion: 1;
  readonly appName: string;
  readonly appVersion: string;
  readonly databaseName: string;
  readonly schemaVersion: number;
  readonly createdAt: string;
  readonly byteLength: number;
  readonly checksumSha256: string;
  readonly payloadBase64: string;
}

/**
 * Core table names required by the foundational schema (Migration v1).
 */
export const CORE_DATABASE_TABLES = [
  'users',
  'user_profiles',
  'app_settings',
  'app_metadata',
  'database_migrations',
  'login_attempts',
  'audit_logs',
] as const;

export const DEFAULT_DATABASE_NAME = 'universal_business_app';
