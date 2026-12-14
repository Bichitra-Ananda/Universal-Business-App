import { Component, OnInit, inject, signal } from '@angular/core';
import { DatabaseBackupEnvelope } from '@core/database/database.model';
import { DatabaseService } from '@core/database/database.service';
import {
  AuditLogRecord,
  AuditLogRepository,
} from '@core/database/repositories/audit-log.repository';
import { AppError } from '@core/errors/app-error.model';
import { LoggerService } from '@core/logging/logger.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { FileTransferService } from '@core/services/file-transfer.service';
import { NotificationService } from '@core/services/notification.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { StateMessageComponent } from '@shared/components/state-message/state-message.component';
import { TableColumn, TableComponent } from '@shared/components/table/table.component';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { FileSizePipe } from '@shared/pipes/file-size.pipe';

/**
 * Database Management screen (Section 9G).
 *
 * Displays database location, size, schema version, and integrity checks,
 * and provides real SHA-256 verified backup/restore, raw SQLite export/import,
 * and database error/audit reporting.
 */
@Component({
  selector: 'uba-database-management-page',
  standalone: true,
  imports: [
    PageLayoutComponent,
    ButtonComponent,
    StateMessageComponent,
    TableComponent,
    AppDatePipe,
    FileSizePipe,
  ],
  template: `
    <uba-page-layout
      title="Database Management"
      subtitle="Inspect local database health, verify integrity, and manage offline backups or SQLite files."
    >
      <div page-actions>
        <uba-button variant="outline" size="sm" [loading]="busy()" (clicked)="verifyIntegrity()">
          Verify Integrity
        </uba-button>
      </div>

      @if (operationError() || databaseService.lastError()) {
        <uba-state-message
          tone="error"
          title="Database Error Reported"
          [description]="operationError() ?? databaseService.lastError() ?? ''"
          actionLabel="Clear Error"
          (actionClicked)="operationError.set(null)"
        />
      }

      @if (databaseService.healthReport(); as report) {
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Health &amp; Storage Overview</h2>
              <p class="uba-card__subtitle">Last verified: {{ report.lastCheckedAt | ubaDate }}</p>
            </div>
            <span
              class="uba-badge"
              [class]="
                report.integrityOk && report.foreignKeysOk
                  ? 'uba-badge--success'
                  : 'uba-badge--danger'
              "
            >
              {{ report.integrityOk && report.foreignKeysOk ? 'Integrity OK' : 'Issue Detected' }}
            </span>
          </div>

          <dl class="uba-db__metrics">
            <div>
              <dt>Database UUID</dt>
              <dd>{{ report.databaseUuid || '—' }}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{{ report.location }}</dd>
            </div>
            <div>
              <dt>Database Size</dt>
              <dd>{{ report.sizeBytes | ubaFileSize }} ({{ report.sizeBytes }} bytes)</dd>
            </div>
            <div>
              <dt>Schema Version</dt>
              <dd>v{{ report.schemaVersion }} ({{ report.appliedMigrations }} migrations)</dd>
            </div>
            <div>
              <dt>Integrity Check</dt>
              <dd>{{ report.integrityMessage }}</dd>
            </div>
            <div>
              <dt>Foreign Keys</dt>
              <dd>{{ report.foreignKeysOk ? 'Consistent' : 'Violation detected' }}</dd>
            </div>
            <div>
              <dt>Core Tables</dt>
              <dd>
                {{ report.coreTablesPresent ? 'All 7 core tables present' : 'Missing tables' }}
              </dd>
            </div>
          </dl>
        </section>
      }

      <div class="uba-db__grid">
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Verified Backup &amp; Restore</h2>
              <p class="uba-card__subtitle">
                Creates a SHA-256 checksummed JSON backup envelope (<code>.uba-backup.json</code>).
              </p>
            </div>
          </div>

          <div class="uba-db__actions">
            <uba-button variant="primary" [loading]="busy()" (clicked)="createAndDownloadBackup()">
              Create Backup
            </uba-button>

            <label class="uba-db__file-btn">
              <input
                type="file"
                accept=".json,application/json"
                [disabled]="busy()"
                (change)="onRestoreFileSelected($event)"
              />
              <span>Restore from Backup File</span>
            </label>
          </div>
        </section>

        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">SQLite Export &amp; Import</h2>
              <p class="uba-card__subtitle">
                Exports or imports raw SQLite 3 binary files (<code>.sqlite</code>).
              </p>
            </div>
          </div>

          <div class="uba-db__actions">
            <uba-button variant="secondary" [loading]="busy()" (clicked)="exportSqliteBinary()">
              Export SQLite (.sqlite)
            </uba-button>

            <label class="uba-db__file-btn">
              <input
                type="file"
                accept=".sqlite,.db,application/octet-stream"
                [disabled]="busy()"
                (change)="onImportSqliteSelected($event)"
              />
              <span>Import SQLite File</span>
            </label>
          </div>
        </section>
      </div>

      <section class="uba-card">
        <div class="uba-card__header">
          <div>
            <h2 class="uba-card__title">Database Audit &amp; Maintenance Log</h2>
            <p class="uba-card__subtitle">
              Recent database backup, restore, import, and system events.
            </p>
          </div>
          <uba-button variant="outline" size="sm" (clicked)="loadAuditLogs()"> Refresh </uba-button>
        </div>

        <uba-table
          [columns]="auditColumns"
          [rows]="auditLogs()"
          [trackByFn]="trackAuditRow"
          emptyTitle="No database maintenance events yet"
          emptyDescription="Backups, restores, imports, and integrity updates are recorded here."
        />
      </section>
    </uba-page-layout>
  `,
  styleUrl: './database-management.page.scss',
})
export class DatabaseManagementPage implements OnInit {
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly preferences = inject(AppPreferencesService);
  private readonly confirmDialog = inject(ConfirmationDialogService);
  private readonly fileTransfer = inject(FileTransferService);
  private readonly notifications = inject(NotificationService);
  private readonly logger = inject(LoggerService);

  protected readonly databaseService = inject(DatabaseService);

  protected readonly busy = signal(false);
  protected readonly operationError = signal<string | null>(null);
  protected readonly auditLogs = signal<readonly AuditLogRecord[]>([]);

  protected readonly auditColumns: readonly TableColumn<AuditLogRecord>[] = [
    { key: 'id', header: '#', width: '64px', sortable: true },
    { key: 'action', header: 'Action', sortable: true },
    { key: 'entity_type', header: 'Entity', width: '130px', sortable: true },
    { key: 'created_at', header: 'Timestamp (UTC)', width: '210px', sortable: true },
  ];

  protected readonly trackAuditRow = (row: AuditLogRecord): number => row.id;

  async ngOnInit(): Promise<void> {
    if (this.databaseService.isReady()) {
      await this.databaseService.validateDatabase();
      await this.loadAuditLogs();
    }
  }

  protected async verifyIntegrity(): Promise<void> {
    this.busy.set(true);
    this.operationError.set(null);
    try {
      const report = await this.databaseService.validateDatabase();
      if (report.integrityOk && report.foreignKeysOk && report.coreTablesPresent) {
        this.notifications.success('Database integrity and foreign key checks passed.');
      } else {
        const msg = `Integrity check reported issues (${report.integrityMessage}).`;
        this.operationError.set(msg);
        this.notifications.error(msg);
      }
      await this.loadAuditLogs();
    } catch (error) {
      this.handleFailure('Failed to verify database integrity.', error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async createAndDownloadBackup(): Promise<void> {
    this.busy.set(true);
    this.operationError.set(null);
    try {
      const envelope = await this.databaseService.backupDatabase();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${envelope.databaseName}-${stamp}.uba-backup.json`;
      const saved = await this.fileTransfer.downloadFile(
        filename,
        JSON.stringify(envelope, null, 2),
        'application/json',
      );
      await this.loadAuditLogs();
      if (saved) {
        this.notifications.success(`Backup "${filename}" saved.`, 'Backup Created');
      } else {
        this.notifications.info('Backup save was cancelled.');
      }
    } catch (error) {
      this.handleFailure('Failed to create backup.', error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async onRestoreFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }

    await this.restoreFromFile(file);
  }

  async restoreFromFile(file: File): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      title: 'Restore Database from Backup?',
      message: `Replace the active local database with "${file.name}"? Unbacked changes since that backup will be overwritten.`,
      confirmLabel: 'Restore Backup',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });

    if (!confirmed) {
      return;
    }

    this.busy.set(true);
    this.operationError.set(null);
    try {
      const text = await this.fileTransfer.readAsText(file);
      const parsed = JSON.parse(text) as DatabaseBackupEnvelope;
      const report = await this.databaseService.restoreDatabase(parsed);
      await this.preferences.loadFromDatabase();
      await this.loadAuditLogs();
      this.notifications.success(
        `Database restored cleanly (schema v${report.schemaVersion}).`,
        'Restore Complete',
      );
    } catch (error) {
      this.handleFailure('Failed to restore backup file.', error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async exportSqliteBinary(): Promise<void> {
    this.busy.set(true);
    this.operationError.set(null);
    try {
      const bytes = await this.databaseService.exportDatabase();
      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `universal-business-app-${stamp}.sqlite`;
      const saved = await this.fileTransfer.downloadFile(filename, bytes, 'application/x-sqlite3');
      if (saved) {
        this.notifications.success(`Exported "${filename}" (${bytes.byteLength} bytes).`);
      } else {
        this.notifications.info('SQLite export was cancelled.');
      }
    } catch (error) {
      this.handleFailure('Failed to export SQLite database.', error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async onImportSqliteSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }

    await this.importSqliteFile(file);
  }

  async importSqliteFile(file: File): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      title: 'Import SQLite Database?',
      message: `Validate and replace the current local database with "${file.name}"?`,
      confirmLabel: 'Import SQLite',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });

    if (!confirmed) {
      return;
    }

    this.busy.set(true);
    this.operationError.set(null);
    try {
      const bytes = await this.fileTransfer.readAsBytes(file);
      const report = await this.databaseService.importDatabase(bytes);
      await this.preferences.loadFromDatabase();
      await this.loadAuditLogs();
      this.notifications.success(
        `SQLite database imported cleanly (schema v${report.schemaVersion}).`,
        'Import Complete',
      );
    } catch (error) {
      this.handleFailure('Failed to import SQLite file.', error);
    } finally {
      this.busy.set(false);
    }
  }

  protected async loadAuditLogs(): Promise<void> {
    if (!this.databaseService.isReady()) {
      return;
    }
    const logs = await this.auditRepo.listRecent(25);
    this.auditLogs.set(logs);
  }

  private handleFailure(fallback: string, error: unknown): void {
    const msg = error instanceof AppError ? error.userMessage : fallback;
    this.operationError.set(msg);
    this.logger.error('DatabaseManagementPage', msg, { error });
    this.notifications.error(msg, 'Database Error');
  }
}
