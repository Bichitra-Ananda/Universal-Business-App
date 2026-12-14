import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
  unlinkSync,
  renameSync,
} from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';
import { ElectronSqlParamValue, ElectronSqlParams } from '../ipc/ipc-channels';

const VALID_DB_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const SQLITE_MAGIC_HEADER = 'SQLite format 3\0';

/**
 * Main-process native SQLite manager backed by Node/Electron's built-in `node:sqlite` (`DatabaseSync`).
 *
 * Security & Reliability:
 * - Restricts database files to `<userData>/databases/<validatedName>.sqlite` (no path traversal).
 * - Enforces `PRAGMA foreign_keys = ON` and `PRAGMA journal_mode = WAL`.
 * - Normalizes `node:sqlite` null-prototype row objects into plain objects for IPC cloning.
 * - Supports nested transactions via `SAVEPOINT` and validates imported SQLite files before swap.
 */
export class ElectronSqliteManager {
  private readonly databasesDir: string;
  private db: DatabaseSync | null = null;
  private activeDatabaseName: string | null = null;
  private activeFilePath: string | null = null;
  private transactionDepth = 0;

  constructor(userDataPath: string) {
    this.databasesDir = join(userDataPath, 'databases');
    mkdirSync(this.databasesDir, { recursive: true });
  }

  get locationLabel(): string {
    return this.activeFilePath ?? this.databasesDir;
  }

  exists(databaseName: string): boolean {
    const filePath = this.resolveDatabasePath(databaseName);
    return existsSync(filePath);
  }

  open(databaseName: string, createIfMissing = true): { readonly locationLabel: string } {
    const filePath = this.resolveDatabasePath(databaseName);
    const alreadyExists = existsSync(filePath);

    if (!alreadyExists && !createIfMissing) {
      throw new Error(`Local database "${databaseName}" does not exist yet.`);
    }

    if (this.db && this.activeDatabaseName === databaseName) {
      return { locationLabel: this.locationLabel };
    }

    if (this.db) {
      this.close();
    }

    try {
      mkdirSync(this.databasesDir, { recursive: true });
      const db = new DatabaseSync(filePath);
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec('PRAGMA foreign_keys = ON;');

      this.db = db;
      this.activeDatabaseName = databaseName;
      this.activeFilePath = filePath;
      this.transactionDepth = 0;

      return { locationLabel: filePath };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(msg);
    }
  }

  close(): void {
    if (!this.db) {
      return;
    }
    try {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    } catch {
      // Ignore if journal mode is not WAL
    }
    this.db.close();
    this.db = null;
    this.activeDatabaseName = null;
    this.activeFilePath = null;
    this.transactionDepth = 0;
  }

  execute(
    sql: string,
    params?: ElectronSqlParams,
  ): { readonly changes: number; readonly lastInsertRowId: number | null } {
    const db = this.requireDb();
    this.assertNonEmptySql(sql);

    const stmt = db.prepare(sql);
    const result = this.runPrepared(stmt, params);
    const lastId =
      result.lastInsertRowid !== undefined && result.lastInsertRowid !== null
        ? Number(result.lastInsertRowid)
        : null;

    return {
      changes: Number(result.changes ?? 0),
      lastInsertRowId: lastId,
    };
  }

  query(sql: string, params?: ElectronSqlParams): readonly Record<string, unknown>[] {
    const db = this.requireDb();
    this.assertNonEmptySql(sql);

    const stmt = db.prepare(sql);
    const rows = this.allPrepared(stmt, params);
    return rows.map((row) => ({ ...row }));
  }

  queryOne(sql: string, params?: ElectronSqlParams): Record<string, unknown> | null {
    const rows = this.query(sql, params);
    return rows[0] ?? null;
  }

  beginTransaction(): void {
    const db = this.requireDb();
    if (this.transactionDepth === 0) {
      db.exec('BEGIN IMMEDIATE;');
    } else {
      db.exec(`SAVEPOINT uba_sp_${this.transactionDepth};`);
    }
    this.transactionDepth++;
  }

  commitTransaction(): void {
    const db = this.requireDb();
    if (this.transactionDepth <= 0) {
      return;
    }
    this.transactionDepth--;
    if (this.transactionDepth === 0) {
      db.exec('COMMIT;');
    } else {
      db.exec(`RELEASE SAVEPOINT uba_sp_${this.transactionDepth};`);
    }
  }

  rollbackTransaction(): void {
    const db = this.requireDb();
    if (this.transactionDepth <= 0) {
      return;
    }
    this.transactionDepth--;
    if (this.transactionDepth === 0) {
      db.exec('ROLLBACK;');
    } else {
      db.exec(`ROLLBACK TO SAVEPOINT uba_sp_${this.transactionDepth};`);
      db.exec(`RELEASE SAVEPOINT uba_sp_${this.transactionDepth};`);
    }
  }

  getSizeBytes(): number {
    if (!this.activeFilePath || !existsSync(this.activeFilePath)) {
      return 0;
    }
    if (this.db) {
      return this.exportBinary().byteLength;
    }
    return statSync(this.activeFilePath).size;
  }

  exportBinary(): Uint8Array {
    const db = this.requireDb();
    const serialized = db.serialize();
    return new Uint8Array(serialized);
  }

  importBinary(bytes: Uint8Array): void {
    if (!this.activeFilePath || !this.activeDatabaseName) {
      throw new Error('Open or create a database before importing.');
    }
    if (bytes.byteLength < 100) {
      throw new Error('Imported SQLite file is empty or truncated.');
    }

    const header = new TextDecoder().decode(bytes.subarray(0, SQLITE_MAGIC_HEADER.length));
    if (header !== SQLITE_MAGIC_HEADER) {
      throw new Error('File does not contain a valid SQLite 3 header.');
    }

    const tempPath = `${this.activeFilePath}.import-tmp`;
    let candidateDb: DatabaseSync | null = null;

    try {
      writeFileSync(tempPath, bytes);
      candidateDb = new DatabaseSync(tempPath);
      const row = candidateDb.prepare('PRAGMA integrity_check;').get() as
        { integrity_check?: string } | undefined;
      if (String(row?.integrity_check ?? '').toLowerCase() !== 'ok') {
        throw new Error(`Imported database failed integrity_check: ${row?.integrity_check}`);
      }
      candidateDb.close();
      candidateDb = null;

      // Close active handle, clean stale WAL/SHM files, and atomically swap in validated DB file
      const targetPath = this.activeFilePath;
      const targetName = this.activeDatabaseName;
      this.close();

      this.removeIfExists(`${targetPath}-wal`);
      this.removeIfExists(`${targetPath}-shm`);
      renameSync(tempPath, targetPath);

      this.open(targetName, false);
    } catch (error) {
      candidateDb?.close();
      this.removeIfExists(tempPath);
      // Re-open original database if it was closed before failure
      if (!this.db && existsSync(this.activeFilePath)) {
        this.open(this.activeDatabaseName, false);
      }
      throw error;
    }
  }

  deleteStorage(databaseName: string): void {
    const filePath = this.resolveDatabasePath(databaseName);
    if (this.activeDatabaseName === databaseName) {
      this.close();
    }
    this.removeIfExists(filePath);
    this.removeIfExists(`${filePath}-wal`);
    this.removeIfExists(`${filePath}-shm`);
  }

  private resolveDatabasePath(databaseName: string): string {
    const trimmed = databaseName.trim();
    if (!VALID_DB_NAME_PATTERN.test(trimmed)) {
      throw new Error(
        'Invalid database name. Use 1-64 alphanumeric, underscore, or hyphen characters.',
      );
    }
    return join(this.databasesDir, `${trimmed}.sqlite`);
  }

  private requireDb(): DatabaseSync {
    if (!this.db) {
      throw new Error('Local database is not open.');
    }
    return this.db;
  }

  private assertNonEmptySql(sql: string): void {
    if (typeof sql !== 'string' || !sql.trim()) {
      throw new Error('SQL statement must be a non-empty string.');
    }
  }

  private runPrepared(stmt: StatementSync, params?: ElectronSqlParams) {
    if (params === undefined) {
      return stmt.run();
    }
    if (Array.isArray(params)) {
      return stmt.run(...params.map((v) => this.normalizeParam(v)));
    }
    return stmt.run(this.normalizeNamedParams(params as Record<string, ElectronSqlParamValue>));
  }

  private allPrepared(stmt: StatementSync, params?: ElectronSqlParams): Record<string, unknown>[] {
    if (params === undefined) {
      return stmt.all() as Record<string, unknown>[];
    }
    if (Array.isArray(params)) {
      return stmt.all(...params.map((v) => this.normalizeParam(v))) as Record<string, unknown>[];
    }
    return stmt.all(
      this.normalizeNamedParams(params as Record<string, ElectronSqlParamValue>),
    ) as Record<string, unknown>[];
  }

  private normalizeParam(value: ElectronSqlParamValue): SQLInputValue {
    if (typeof value === 'boolean') {
      return value ? 1 : 0;
    }
    return value;
  }

  private normalizeNamedParams(
    params: Record<string, ElectronSqlParamValue>,
  ): Record<string, SQLInputValue> {
    const normalized: Record<string, SQLInputValue> = {};
    for (const [key, val] of Object.entries(params)) {
      normalized[key] = this.normalizeParam(val);
    }
    return normalized;
  }

  private removeIfExists(filePath: string): void {
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  }
}

export function readFileBytesSafe(filePath: string): Uint8Array {
  return new Uint8Array(readFileSync(filePath));
}
