import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { LogEntry, LogLevel } from '@core/logging/log.model';
import { LoggerService } from '@core/logging/logger.service';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { LoadingService } from '@core/services/loading.service';
import { NotificationService } from '@core/services/notification.service';
import { ThemeService } from '@core/services/theme.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { DialogComponent } from '@shared/components/dialog/dialog.component';
import { InputComponent } from '@shared/components/input/input.component';
import { SelectComponent, SelectOption } from '@shared/components/select/select.component';
import { TableColumn, TableComponent } from '@shared/components/table/table.component';

/**
 * Phase 2 interactive overview page verifying the application shell,
 * reusable controls, reactive form validation, dialogs, notifications,
 * theme switching, loading tracker, and structured logger in one view.
 */
@Component({
  selector: 'uba-shell-overview',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageLayoutComponent,
    ButtonComponent,
    InputComponent,
    SelectComponent,
    TableComponent,
    DialogComponent,
  ],
  template: `
    <uba-page-layout
      title="Shared Application Foundation"
      subtitle="Phase 2 shell, reusable accessible UI components, error handling, and structured logging."
    >
      <div page-actions class="uba-overview__actions">
        <uba-button variant="outline" size="sm" (clicked)="themeService.toggleTheme()">
          Theme: {{ themeService.theme() }}
        </uba-button>
        <uba-button variant="primary" size="sm" [loading]="taskBusy()" (clicked)="runTrackedTask()">
          Run Async Task
        </uba-button>
      </div>

      <div class="uba-overview__grid">
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Core Services &amp; Feedback</h2>
              <p class="uba-card__subtitle">
                Exercise live toast notifications, modal dialogs, confirmation prompts, and log
                output.
              </p>
            </div>
            <span class="uba-badge uba-badge--primary"> {{ logger.entryCount() }} logs </span>
          </div>

          <div class="uba-overview__btn-group">
            <uba-button
              variant="secondary"
              size="sm"
              (clicked)="notifications.success('Operation completed cleanly.', 'Success')"
            >
              Success Toast
            </uba-button>
            <uba-button
              variant="secondary"
              size="sm"
              (clicked)="
                notifications.warning('Verify local configuration before continuing.', 'Notice')
              "
            >
              Warning Toast
            </uba-button>
            <uba-button variant="outline" size="sm" (clicked)="detailsDialogOpen.set(true)">
              Open Modal
            </uba-button>
            <uba-button variant="danger" size="sm" (clicked)="requestClearLogs()">
              Clear Logs
            </uba-button>
          </div>
        </section>

        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Form Controls &amp; Validation</h2>
              <p class="uba-card__subtitle">
                Reactive Forms integration with accessible labels, error messages, and password
                toggle.
              </p>
            </div>
          </div>

          <form [formGroup]="sampleForm" (ngSubmit)="submitSampleForm()" class="uba-overview__form">
            <uba-input
              formControlName="operatorName"
              label="Operator Identifier"
              placeholder="Enter operator ID (min 3 chars)"
              [required]="true"
              [errorMessage]="getFieldError('operatorName')"
            />

            <uba-input
              formControlName="passcode"
              type="password"
              label="Passcode Preview"
              placeholder="Min 6 characters"
              hint="Password toggle uses accessible aria-pressed state."
              [required]="true"
              [errorMessage]="getFieldError('passcode')"
            />

            <uba-select
              formControlName="logFilter"
              label="Minimum Log Filter"
              [options]="logFilterOptions"
            />

            <div class="uba-overview__form-actions">
              <uba-button type="submit" variant="primary" size="sm"> Validate Form </uba-button>
            </div>
          </form>
        </section>
      </div>

      <section class="uba-card">
        <div class="uba-card__header">
          <div>
            <h2 class="uba-card__title">In-Memory Application Logs</h2>
            <p class="uba-card__subtitle">
              Structured ring buffer from LoggerService with automatic sensitive-key redaction.
            </p>
          </div>
          <span class="uba-badge uba-badge--neutral"> Filter: {{ selectedLogFilter() }} </span>
        </div>

        <uba-table
          [columns]="logColumns"
          [rows]="filteredLogs()"
          [trackByFn]="trackLogRow"
          emptyTitle="No log entries match this filter"
          emptyDescription="Trigger an action above or switch the log filter level to view entries."
        />
      </section>
    </uba-page-layout>

    <uba-dialog
      [open]="detailsDialogOpen()"
      title="Foundation Architecture Status"
      (closed)="detailsDialogOpen.set(false)"
    >
      <p>
        Phase 2 provides the shared responsive shell, design tokens, light/dark themes, accessible
        form and table primitives, global error boundary, and structured logger.
      </p>
      <p>
        Local database storage (Phase 3) and offline authentication (Phase 4) will plug into this
        shell via core dependency-injection interfaces.
      </p>

      <div dialog-footer>
        <uba-button variant="primary" size="sm" (clicked)="detailsDialogOpen.set(false)">
          Close
        </uba-button>
      </div>
    </uba-dialog>
  `,
  styleUrl: './shell-overview.page.scss',
})
export class ShellOverviewPage {
  private readonly fb = inject(FormBuilder);
  private readonly confirmDialog = inject(ConfirmationDialogService);
  private readonly loadingService = inject(LoadingService);
  protected readonly logger = inject(LoggerService);
  protected readonly notifications = inject(NotificationService);
  protected readonly themeService = inject(ThemeService);

  protected readonly detailsDialogOpen = signal(false);
  protected readonly taskBusy = signal(false);

  protected readonly logFilterOptions: readonly SelectOption[] = [
    { label: 'All Levels (debug+)', value: 'debug' },
    { label: 'Info & Above', value: 'info' },
    { label: 'Warnings & Errors', value: 'warn' },
    { label: 'Errors Only', value: 'error' },
  ];

  protected readonly logColumns: readonly TableColumn<LogEntry>[] = [
    { key: 'id', header: '#', width: '64px', sortable: true },
    { key: 'level', header: 'Level', width: '96px', sortable: true },
    { key: 'source', header: 'Source', width: '170px', sortable: true },
    { key: 'message', header: 'Message', sortable: true },
    { key: 'timestamp', header: 'Timestamp (UTC)', width: '210px', sortable: true },
  ];

  protected readonly sampleForm = this.fb.nonNullable.group({
    operatorName: ['', [Validators.required, Validators.minLength(3)]],
    passcode: ['', [Validators.required, Validators.minLength(6)]],
    logFilter: ['debug' as LogLevel],
  });

  protected readonly selectedLogFilter = signal<LogLevel>('debug');

  protected readonly filteredLogs = computed<readonly LogEntry[]>(() => {
    const min = this.selectedLogFilter();
    const order: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };
    return this.logger
      .entries()
      .filter((entry) => order[entry.level] >= order[min])
      .slice()
      .reverse();
  });

  protected readonly trackLogRow = (row: LogEntry): number => row.id;

  constructor() {
    this.sampleForm.controls.logFilter.valueChanges.subscribe((value) => {
      this.selectedLogFilter.set(value);
    });
    this.logger.info('ShellOverviewPage', 'Phase 2 foundation shell initialized');
  }

  protected async runTrackedTask(): Promise<void> {
    this.taskBusy.set(true);
    try {
      await this.loadingService.track(
        () => new Promise<void>((resolve) => setTimeout(resolve, 450)),
        'overview-task',
      );
      this.logger.info('ShellOverviewPage', 'Tracked async task completed');
      this.notifications.info('Tracked async task finished.', 'Task Complete');
    } finally {
      this.taskBusy.set(false);
    }
  }

  protected async requestClearLogs(): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      title: 'Clear Application Logs?',
      message: 'This clears all in-memory diagnostic entries from the current session.',
      confirmLabel: 'Clear Logs',
      cancelLabel: 'Keep Logs',
      tone: 'danger',
    });

    if (confirmed) {
      this.logger.clear();
      this.notifications.info('In-memory log buffer cleared.');
    }
  }

  protected submitSampleForm(): void {
    this.sampleForm.markAllAsTouched();
    if (this.sampleForm.invalid) {
      this.notifications.warning('Please resolve highlighted form validation errors.');
      return;
    }

    const { operatorName, passcode } = this.sampleForm.getRawValue();
    // Passcode intentionally passed under a redacted key to verify logger redaction.
    this.logger.info('ShellOverviewPage', 'Sample form validated', {
      operatorName,
      password: passcode,
    });
    this.notifications.success(`Validated operator "${operatorName}".`);
  }

  protected getFieldError(controlName: 'operatorName' | 'passcode'): string | null {
    const control = this.sampleForm.controls[controlName];
    if (!control.touched || control.valid) {
      return null;
    }
    if (control.hasError('required')) {
      return 'This field is required.';
    }
    const minErr = control.getError('minlength') as { requiredLength: number } | null;
    if (minErr) {
      return `Must be at least ${minErr.requiredLength} characters.`;
    }
    return 'Invalid value.';
  }
}
