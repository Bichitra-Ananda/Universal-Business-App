import { Injectable, inject } from '@angular/core';
import { AppError } from '../../errors/app-error.model';
import { LoggerService } from '../../logging/logger.service';
import { sha256Hex } from '../crypto-hash.util';
import { DatabaseAdapter } from '../database-adapter.interface';
import { INITIAL_CORE_MIGRATIONS } from './initial-schema.migrations';
import { DATABASE_MIGRATIONS, DatabaseMigration } from './migration.model';

interface AppliedMigrationRow extends Record<string, unknown> {
  readonly version: number;
  readonly name: string;
  readonly checksum: string;
  readonly applied_at: string;
}

export interface MigrationRunSummary {
  readonly previousVersion: number;
  readonly currentVersion: number;
  readonly newlyAppliedCount: number;
  readonly totalAppliedCount: number;
}

/**
 * Executes versioned, checksum-verified, non-destructive SQLite schema migrations.
 *
 * Collects `INITIAL_CORE_MIGRATIONS` plus any additional module migrations registered
 * via `DATABASE_MIGRATIONS` and applies pending versions inside transactions.
 */
@Injectable({ providedIn: 'root' })
export class MigrationRunnerService {
  private readonly logger = inject(LoggerService);
  private readonly moduleMigrationGroups = inject(DATABASE_MIGRATIONS, { optional: true }) ?? [];

  /**
   * Returns all registered migrations sorted strictly by ascending `version`,
   * rejecting duplicate version numbers or names.
   */
  getAllMigrations(): readonly DatabaseMigration[] {
    const combined: DatabaseMigration[] = [
      ...INITIAL_CORE_MIGRATIONS,
      ...this.moduleMigrationGroups.flat(),
    ];

    const seenVersions = new Set<number>();
    const seenNames = new Set<string>();
    for (const migration of combined) {
      if (migration.version <= 0 || !Number.isInteger(migration.version)) {
        throw new AppError(
          'DATABASE_ERROR',
          'Invalid database migration version.',
          `Migration "${migration.name}" has invalid version ${migration.version}`,
        );
      }
      if (seenVersions.has(migration.version)) {
        throw new AppError(
          'DATABASE_ERROR',
          'Duplicate database migration version detected.',
          `Duplicate migration version ${migration.version}`,
        );
      }
      if (seenNames.has(migration.name)) {
        throw new AppError(
          'DATABASE_ERROR',
          'Duplicate database migration name detected.',
          `Duplicate migration name "${migration.name}"`,
        );
      }
      seenVersions.add(migration.version);
      seenNames.add(migration.name);
    }

    return combined.sort((a, b) => a.version - b.version);
  }

  /**
   * Applies all pending migrations against the provided open `DatabaseAdapter`.
   * Verifies checksums of already-applied migrations to detect unexpected schema drift.
   */
  async runPendingMigrations(adapter: DatabaseAdapter): Promise<MigrationRunSummary> {
    const migrations = this.getAllMigrations();

    // Ensure tracking table exists before querying applied versions.
    await adapter.execute(
      `CREATE TABLE IF NOT EXISTS database_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        checksum TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );`,
    );

    const appliedRows = await adapter.query<AppliedMigrationRow>(
      'SELECT version, name, checksum, applied_at FROM database_migrations ORDER BY version ASC;',
    );
    const appliedByVersion = new Map<number, AppliedMigrationRow>();
    for (const row of appliedRows) {
      appliedByVersion.set(Number(row.version), row);
    }

    const previousVersion =
      appliedRows.length > 0 ? Number(appliedRows[appliedRows.length - 1]!.version) : 0;

    let newlyAppliedCount = 0;

    for (const migration of migrations) {
      const checksum = await this.computeMigrationChecksum(migration);
      const existing = appliedByVersion.get(migration.version);

      if (existing) {
        if (existing.checksum !== checksum) {
          throw new AppError(
            'DATABASE_ERROR',
            'Database schema verification failed due to a migration checksum mismatch.',
            `Migration v${migration.version} (${migration.name}) checksum mismatch`,
          );
        }
        continue;
      }

      await adapter.transaction(async () => {
        for (const statement of migration.upSql) {
          await adapter.execute(statement);
        }

        await adapter.execute(
          `INSERT INTO database_migrations (version, name, checksum, applied_at)
           VALUES (?, ?, ?, ?);`,
          [migration.version, migration.name, checksum, new Date().toISOString()],
        );
      });

      newlyAppliedCount++;
      this.logger.info('MigrationRunnerService', `Applied migration v${migration.version}`, {
        name: migration.name,
      });
    }

    const currentVersion =
      migrations.length > 0 ? migrations[migrations.length - 1]!.version : previousVersion;

    return {
      previousVersion,
      currentVersion,
      newlyAppliedCount,
      totalAppliedCount: appliedRows.length + newlyAppliedCount,
    };
  }

  /**
   * Returns current applied schema version and count from an open adapter.
   */
  async getAppliedStatus(
    adapter: DatabaseAdapter,
  ): Promise<{ readonly schemaVersion: number; readonly appliedMigrations: number }> {
    const tableExists = await adapter.queryOne<{ readonly name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?;`,
      ['database_migrations'],
    );
    if (!tableExists) {
      return { schemaVersion: 0, appliedMigrations: 0 };
    }

    const stats = await adapter.queryOne<{
      readonly max_version: number | null;
      readonly total: number;
    }>('SELECT MAX(version) AS max_version, COUNT(*) AS total FROM database_migrations;');

    return {
      schemaVersion: Number(stats?.max_version ?? 0),
      appliedMigrations: Number(stats?.total ?? 0),
    };
  }

  private async computeMigrationChecksum(migration: DatabaseMigration): Promise<string> {
    const normalizedSql = migration.upSql.map((sql) => sql.trim()).join('\n');
    return sha256Hex(`${migration.version}:${migration.name}:${normalizedSql}`);
  }
}
