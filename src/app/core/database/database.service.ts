import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '@env/environment';
import { AppError } from '../errors/app-error.model';
import { LoggerService } from '../logging/logger.service';
import { base64ToUint8Array, sha256Hex, uint8ArrayToBase64 } from './crypto-hash.util';
import { DATABASE_ADAPTER } from './database-adapter.interface';
import {
  CORE_DATABASE_TABLES,
  DEFAULT_DATABASE_NAME,
  DatabaseBackupEnvelope,
  DatabaseHealthReport,
  DatabaseStartupOutcome,
  DatabaseStatus,
} from './database.model';
import { MigrationRunnerService } from './migrations/migration-runner.service';
import { AppMetadataRepository } from './repositories/app-metadata.repository';
import { AppSettingsRepository } from './repositories/app-settings.repository';
import { AuditLogRepository } from './repositories/audit-log.repository';

/**
 * High-level local database lifecycle, validation, migration, integrity,
 * backup/restore, and export/import service.
 *
 * UI components interact with `DatabaseService` (for lifecycle/status/backup)
 * and domain services/repositories — never directly with SQLite adapters.
 */
@Injectable({ providedIn: 'root' })
export class DatabaseService {
  private readonly adapter = inject(DATABASE_ADAPTER);
  private readonly migrationRunner = inject(MigrationRunnerService);
  private readonly metadataRepo = inject(AppMetadataRepository);
  private readonly settingsRepo = inject(AppSettingsRepository);
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly logger = inject(LoggerService);

  private activeName = DEFAULT_DATABASE_NAME;
  private autoSetupInFlight: Promise<DatabaseHealthReport | null> | null = null;

  private readonly statusSignal = signal<DatabaseStatus>('uninitialized');
  private readonly databaseExistsSignal = signal<boolean>(false);
  private readonly startupOutcomeSignal = signal<DatabaseStartupOutcome>(null);
  private readonly healthReportSignal = signal<DatabaseHealthReport | null>(null);
  private readonly lastErrorSignal = signal<string | null>(null);

  /** Current database lifecycle state. */
  readonly status = this.statusSignal.asReadonly();

  /** True when the database is open, migrated, and ready for reads/writes. */
  readonly isReady = computed(() => this.statusSignal() === 'ready');

  /** Whether a persisted database already exists in local storage. */
  readonly databaseExists = this.databaseExistsSignal.asReadonly();

  /** Outcome of automatic startup setup (`created_new`, `opened_existing`, or `error`). */
  readonly startupOutcome = this.startupOutcomeSignal.asReadonly();

  /** Latest validated database health and integrity snapshot. */
  readonly healthReport = this.healthReportSignal.asReadonly();

  /** Latest database error message, or `null` when healthy. */
  readonly lastError = this.lastErrorSignal.asReadonly();

  /**
   * Idempotent application startup setup.
   *
   * Guarantees:
   * - If the local database already exists (reopened after app close or refresh),
   *   opens the exact existing database (`createIfMissing: false`) and applies only
   *   pending forward migrations — never creating or overwriting a new database.
   * - If no database exists yet (clean first install), creates and initializes the
   *   single canonical local database once.
   * - Concurrent calls share a single in-flight promise so setup never races.
   */
  async autoSetupDatabase(
    databaseName = DEFAULT_DATABASE_NAME,
  ): Promise<DatabaseHealthReport | null> {
    if (this.adapter.isOpen() && this.isReady() && this.activeName === databaseName) {
      return this.healthReportSignal();
    }

    if (this.autoSetupInFlight) {
      return this.autoSetupInFlight;
    }

    this.autoSetupInFlight = (async (): Promise<DatabaseHealthReport | null> => {
      try {
        const exists = await this.checkDatabaseExists(databaseName);
        if (exists) {
          const report = await this.openDatabase(databaseName);
          this.startupOutcomeSignal.set('opened_existing');
          await this.auditRepo.record({
            action: 'DATABASE_OPENED_EXISTING',
            entityType: 'database',
            entityId: databaseName,
            details: {
              databaseUuid: report.databaseUuid,
              schemaVersion: report.schemaVersion,
            },
          });
          this.logger.info('DatabaseService', 'Reopened existing local database on startup', {
            databaseName,
            databaseUuid: report.databaseUuid,
            schemaVersion: report.schemaVersion,
          });
          return report;
        }

        const report = await this.createDatabase(databaseName);
        this.startupOutcomeSignal.set('created_new');
        await this.auditRepo.record({
          action: 'DATABASE_CREATED_NEW',
          entityType: 'database',
          entityId: databaseName,
          details: {
            databaseUuid: report.databaseUuid,
            schemaVersion: report.schemaVersion,
          },
        });
        this.logger.info('DatabaseService', 'Auto-created initial local database on first launch', {
          databaseName,
          databaseUuid: report.databaseUuid,
          schemaVersion: report.schemaVersion,
        });
        return report;
      } catch (error) {
        this.startupOutcomeSignal.set('error');
        const message =
          error instanceof AppError
            ? error.userMessage
            : error instanceof Error
              ? error.message
              : 'Automatic local database setup failed.';
        this.statusSignal.set('error');
        this.lastErrorSignal.set(message);
        this.logger.error('DatabaseService', 'Automatic database setup failed', {
          databaseName,
          message,
        });
        return null;
      } finally {
        this.autoSetupInFlight = null;
      }
    })();

    return this.autoSetupInFlight;
  }

  /**
   * Probes whether the default (or named) database already exists in local storage
   * without creating a new database automatically.
   */
  async checkDatabaseExists(databaseName = DEFAULT_DATABASE_NAME): Promise<boolean> {
    this.activeName = databaseName;
    const exists = await this.adapter.exists(databaseName);
    this.databaseExistsSignal.set(exists);
    if (!exists && this.statusSignal() === 'uninitialized') {
      this.statusSignal.set('closed');
    }
    return exists;
  }

  /**
   * Creates and initializes a brand-new local database (or opens an existing one),
   * executes pending schema migrations, seeds default metadata/settings, and verifies integrity.
   */
  async createDatabase(databaseName = DEFAULT_DATABASE_NAME): Promise<DatabaseHealthReport> {
    return this.initializeInternal(databaseName, true);
  }

  /**
   * Opens an existing local database, executes any pending forward migrations,
   * and verifies schema and integrity. Fails cleanly if no database exists yet.
   */
  async openDatabase(databaseName = DEFAULT_DATABASE_NAME): Promise<DatabaseHealthReport> {
    return this.initializeInternal(databaseName, false);
  }

  /**
   * Alias for `createDatabase` when the application wants to ensure an initialized database.
   */
  async initializeDatabase(databaseName = DEFAULT_DATABASE_NAME): Promise<DatabaseHealthReport> {
    return this.initializeInternal(databaseName, true);
  }

  /**
   * Flushes pending writes and closes the active database connection.
   */
  async closeDatabase(): Promise<void> {
    await this.adapter.close();
    this.statusSignal.set('closed');
    this.logger.info('DatabaseService', 'Local database closed', {
      databaseName: this.activeName,
    });
  }

  /**
   * Validates that the database is open, all required core tables exist,
   * and SQLite structural & foreign-key integrity checks pass.
   */
  async validateDatabase(): Promise<DatabaseHealthReport> {
    if (!this.adapter.isOpen()) {
      throw new AppError('DATABASE_ERROR', 'Database is not currently open.');
    }

    const coreTablesPresent = await this.verifyCoreTablesExist();
    const { integrityOk, integrityMessage, foreignKeysOk } = await this.checkIntegrity();
    const migrationStatus = await this.migrationRunner.getAppliedStatus(this.adapter);
    const sizeBytes = await this.adapter.getSizeBytes();
    let databaseUuid: string | null = null;
    if (coreTablesPresent) {
      try {
        databaseUuid = await this.metadataRepo.getValue('database_uuid');
      } catch {
        databaseUuid = null;
      }
    }

    const report: DatabaseHealthReport = {
      status: coreTablesPresent && integrityOk && foreignKeysOk ? 'ready' : 'error',
      databaseName: this.activeName,
      databaseUuid,
      adapterName: this.adapter.adapterName,
      location: this.adapter.locationLabel,
      schemaVersion: migrationStatus.schemaVersion,
      appliedMigrations: migrationStatus.appliedMigrations,
      coreTablesPresent,
      integrityOk,
      integrityMessage,
      foreignKeysOk,
      sizeBytes,
      lastCheckedAt: new Date().toISOString(),
    };

    this.healthReportSignal.set(report);
    if (report.status === 'error') {
      this.statusSignal.set('error');
      this.lastErrorSignal.set(
        `Database validation failed (integrity: ${integrityMessage}, tables: ${coreTablesPresent})`,
      );
    } else {
      this.statusSignal.set('ready');
      this.lastErrorSignal.set(null);
    }

    return report;
  }

  /**
   * Executes SQLite `PRAGMA integrity_check` and `PRAGMA foreign_key_check`.
   */
  async checkIntegrity(): Promise<{
    readonly integrityOk: boolean;
    readonly integrityMessage: string;
    readonly foreignKeysOk: boolean;
  }> {
    const integrityRow = await this.adapter.queryOne<{ readonly integrity_check?: string }>(
      'PRAGMA integrity_check;',
    );
    const integrityMessage = String(integrityRow?.integrity_check ?? 'unknown');
    const integrityOk = integrityMessage.toLowerCase() === 'ok';

    const fkViolations = await this.adapter.query<Record<string, unknown>>(
      'PRAGMA foreign_key_check;',
    );
    const foreignKeysOk = fkViolations.length === 0;

    return { integrityOk, integrityMessage, foreignKeysOk };
  }

  /**
   * Produces a checksum-protected JSON backup envelope of the current database.
   */
  async backupDatabase(): Promise<DatabaseBackupEnvelope> {
    const bytes = await this.exportDatabase();
    const checksumSha256 = await sha256Hex(bytes);
    const migrationStatus = await this.migrationRunner.getAppliedStatus(this.adapter);

    const envelope: DatabaseBackupEnvelope = {
      formatVersion: 1,
      appName: environment.appName,
      appVersion: environment.appVersion,
      databaseName: this.activeName,
      schemaVersion: migrationStatus.schemaVersion,
      createdAt: new Date().toISOString(),
      byteLength: bytes.byteLength,
      checksumSha256,
      payloadBase64: uint8ArrayToBase64(bytes),
    };

    await this.auditRepo.record({
      action: 'DATABASE_BACKUP_CREATED',
      entityType: 'database',
      entityId: this.activeName,
      details: {
        schemaVersion: envelope.schemaVersion,
        byteLength: envelope.byteLength,
        checksumSha256: envelope.checksumSha256,
      },
    });

    this.logger.info('DatabaseService', 'Database backup envelope generated', {
      byteLength: envelope.byteLength,
      schemaVersion: envelope.schemaVersion,
    });

    return envelope;
  }

  /**
   * Verifies a backup envelope's format and SHA-256 checksum, then atomically
   * replaces and re-validates the active local database.
   */
  async restoreDatabase(envelope: DatabaseBackupEnvelope): Promise<DatabaseHealthReport> {
    if (envelope.formatVersion !== 1 || !envelope.payloadBase64 || !envelope.checksumSha256) {
      throw new AppError('VALIDATION_ERROR', 'Backup file format is invalid or unsupported.');
    }

    let bytes: Uint8Array;
    try {
      bytes = base64ToUint8Array(envelope.payloadBase64);
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Backup payload is corrupted (invalid Base64).');
    }

    const actualChecksum = await sha256Hex(bytes);
    if (actualChecksum !== envelope.checksumSha256) {
      throw new AppError(
        'DATABASE_ERROR',
        'Backup checksum verification failed. The backup file may be corrupted or modified.',
        `Expected ${envelope.checksumSha256}, got ${actualChecksum}`,
      );
    }

    return this.importDatabase(bytes, 'DATABASE_RESTORED');
  }

  /**
   * Exports the raw SQLite binary image (`Uint8Array`).
   */
  async exportDatabase(): Promise<Uint8Array> {
    if (!this.adapter.isOpen()) {
      throw new AppError('DATABASE_ERROR', 'Open the database before exporting.');
    }
    return this.adapter.exportBinary();
  }

  /**
   * Imports a raw SQLite binary image after verifying SQLite integrity,
   * running any forward migrations, and confirming core schema presence.
   */
  async importDatabase(
    bytes: Uint8Array,
    auditAction = 'DATABASE_IMPORTED',
  ): Promise<DatabaseHealthReport> {
    if (!this.adapter.isOpen()) {
      await this.adapter.open({ databaseName: this.activeName, createIfMissing: true });
    }

    await this.adapter.importBinary(bytes);
    await this.migrationRunner.runPendingMigrations(this.adapter);
    const report = await this.validateDatabase();

    if (!report.coreTablesPresent) {
      throw new AppError(
        'DATABASE_ERROR',
        'Imported database does not contain required Universal Business App tables.',
      );
    }

    await this.auditRepo.record({
      action: auditAction,
      entityType: 'database',
      entityId: this.activeName,
      details: {
        schemaVersion: report.schemaVersion,
        sizeBytes: report.sizeBytes,
      },
    });

    this.logger.info('DatabaseService', 'Database import/restore completed', {
      action: auditAction,
      schemaVersion: report.schemaVersion,
      sizeBytes: report.sizeBytes,
    });

    return report;
  }

  private async initializeInternal(
    databaseName: string,
    createIfMissing: boolean,
  ): Promise<DatabaseHealthReport> {
    this.activeName = databaseName;
    this.statusSignal.set('opening');
    this.lastErrorSignal.set(null);

    try {
      await this.adapter.open({ databaseName, createIfMissing });
      const migrationSummary = await this.migrationRunner.runPendingMigrations(this.adapter);
      await this.seedInitialDefaults();
      const report = await this.validateDatabase();
      this.databaseExistsSignal.set(true);

      this.logger.info('DatabaseService', 'Database initialized', {
        databaseName,
        adapter: this.adapter.adapterName,
        schemaVersion: migrationSummary.currentVersion,
        newlyAppliedMigrations: migrationSummary.newlyAppliedCount,
      });

      return report;
    } catch (error) {
      const message =
        error instanceof AppError ? error.userMessage : 'Unable to initialize local database.';
      this.statusSignal.set('error');
      this.lastErrorSignal.set(message);
      throw error;
    }
  }

  private async seedInitialDefaults(): Promise<void> {
    await this.adapter.transaction(async () => {
      await this.metadataRepo.seedDefault('app_name', environment.appName);
      await this.metadataRepo.seedDefault('app_version', environment.appVersion);
      await this.metadataRepo.seedDefault('created_at', new Date().toISOString());
      await this.metadataRepo.seedDefault('database_uuid', this.generateUuid());

      await this.settingsRepo.seedDefault('theme', 'light', 'string');
      await this.settingsRepo.seedDefault('date_format', 'YYYY-MM-DD', 'string');
      await this.settingsRepo.seedDefault('currency_code', 'USD', 'string');
      await this.settingsRepo.seedDefault('auto_backup_enabled', 'false', 'boolean');
    });
  }

  private async verifyCoreTablesExist(): Promise<boolean> {
    const placeholders = CORE_DATABASE_TABLES.map(() => '?').join(', ');
    const rows = await this.adapter.query<{ readonly name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (${placeholders});`,
      [...CORE_DATABASE_TABLES],
    );
    const present = new Set(rows.map((row) => row.name));
    return CORE_DATABASE_TABLES.every((tableName) => present.has(tableName));
  }

  private generateUuid(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}
