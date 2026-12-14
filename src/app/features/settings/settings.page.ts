import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { DatabaseService } from '@core/database/database.service';
import { PwaInstallService } from '@core/offline/pwa-install.service';
import { WebCacheService } from '@core/offline/web-cache.service';
import { PlatformService } from '@core/platform/platform.service';
import {
  AppPreferencesService,
  CurrencyCodeOption,
  DateFormatOption,
} from '@core/services/app-preferences.service';
import { NotificationService } from '@core/services/notification.service';
import { ThemeMode } from '@core/services/theme.service';
import { environment } from '@env/environment';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { InputComponent } from '@shared/components/input/input.component';
import { SelectComponent, SelectOption } from '@shared/components/select/select.component';
import { AppCurrencyPipe } from '@shared/pipes/app-currency.pipe';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { FileSizePipe } from '@shared/pipes/file-size.pipe';

/**
 * Application Settings screen (Section 9F).
 *
 * Manages persisted light/dark theme, date format, currency format,
 * application behavior preferences, backup reminder settings, database summary,
 * and application version diagnostics.
 */
@Component({
  selector: 'uba-settings-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageLayoutComponent,
    SelectComponent,
    InputComponent,
    ButtonComponent,
    AppDatePipe,
    AppCurrencyPipe,
    FileSizePipe,
  ],
  template: `
    <uba-page-layout
      title="Settings"
      subtitle="Configure local appearance, regional formats, backup preferences, and inspect system info."
    >
      <div page-actions>
        <uba-button variant="outline" size="sm" (clicked)="goToDatabaseManagement()">
          Manage Database
        </uba-button>
      </div>

      <form [formGroup]="form" (ngSubmit)="saveSettings()" class="uba-settings__layout">
        <div class="uba-settings__grid">
          <section class="uba-card">
            <div class="uba-card__header">
              <div>
                <h2 class="uba-card__title">Appearance &amp; Formats</h2>
                <p class="uba-card__subtitle">Persisted locally in <code>app_settings</code>.</p>
              </div>
            </div>

            <div class="uba-settings__fields">
              <uba-select
                formControlName="theme"
                label="Theme"
                [options]="themeOptions"
                hint="Light or Dark interface theme."
              />

              <uba-select
                formControlName="dateFormat"
                label="Date Format"
                [options]="dateFormatOptions"
                [hint]="'Preview: ' + (today | ubaDate)"
              />

              <uba-select
                formControlName="currencyCode"
                label="Currency Format"
                [options]="currencyOptions"
                [hint]="'Preview: ' + (1234.56 | ubaCurrency)"
              />
            </div>
          </section>

          <section class="uba-card">
            <div class="uba-card__header">
              <div>
                <h2 class="uba-card__title">Application &amp; Backup Preferences</h2>
                <p class="uba-card__subtitle">
                  Control session confirmation and local backup reminder behavior.
                </p>
              </div>
            </div>

            <div class="uba-settings__fields">
              <uba-select
                formControlName="confirmBeforeLogout"
                label="Confirm Before Logout"
                [options]="booleanOptions"
              />

              <uba-select
                formControlName="autoBackupEnabled"
                label="Backup Reminders"
                [options]="booleanOptions"
              />

              <uba-input
                formControlName="backupReminderDays"
                type="number"
                label="Backup Reminder Interval (Days)"
                hint="Between 1 and 90 days."
                [errorMessage]="reminderDaysError()"
              />
            </div>
          </section>
        </div>

        <div class="uba-settings__save-bar">
          <uba-button type="submit" variant="primary" [loading]="saving()">
            Save Settings
          </uba-button>
        </div>
      </form>

      <div class="uba-settings__grid">
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Database Information</h2>
              <p class="uba-card__subtitle">Active local SQLite storage snapshot.</p>
            </div>
            <span class="uba-badge uba-badge--success">{{ databaseService.status() }}</span>
          </div>

          @if (databaseService.healthReport(); as report) {
            <dl class="uba-settings__dl">
              <div>
                <dt>Adapter</dt>
                <dd>{{ report.adapterName }}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{{ report.location }}</dd>
              </div>
              <div>
                <dt>Schema Version</dt>
                <dd>v{{ report.schemaVersion }}</dd>
              </div>
              <div>
                <dt>Size</dt>
                <dd>{{ report.sizeBytes | ubaFileSize }}</dd>
              </div>
            </dl>
          }
        </section>

        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Application Information</h2>
              <p class="uba-card__subtitle">Build and offline runtime details.</p>
            </div>
            <uba-button variant="outline" size="sm" (clicked)="checkOfflineUpdate()">
              Check Cache Update
            </uba-button>
          </div>

          <dl class="uba-settings__dl">
            <div>
              <dt>Application Name</dt>
              <dd>{{ appName }}</dd>
            </div>
            <div>
              <dt>Version</dt>
              <dd>v{{ appVersion }}</dd>
            </div>
            <div>
              <dt>Platform Runtime</dt>
              <dd>{{ platform.platform() }}</dd>
            </div>
            <div>
              <dt>Offline Asset Cache</dt>
              <dd>{{ webCache.status() }}</dd>
            </div>
            <div>
              <dt>PWA Installation</dt>
              <dd>
                {{
                  pwaInstall.isInstalled()
                    ? 'Installed (Standalone)'
                    : pwaInstall.canInstall()
                      ? 'Installable'
                      : 'Browser Tab'
                }}
              </dd>
            </div>
          </dl>
        </section>
      </div>
    </uba-page-layout>
  `,
  styleUrl: './settings.page.scss',
})
export class SettingsPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly preferences = inject(AppPreferencesService);
  private readonly notifications = inject(NotificationService);

  protected readonly databaseService = inject(DatabaseService);
  protected readonly platform = inject(PlatformService);
  protected readonly webCache = inject(WebCacheService);
  protected readonly pwaInstall = inject(PwaInstallService);

  protected readonly appName = environment.appName;
  protected readonly appVersion = environment.appVersion;
  protected readonly today = new Date();
  protected readonly saving = signal(false);

  protected readonly themeOptions: readonly SelectOption[] = [
    { label: 'Light Theme', value: 'light' },
    { label: 'Dark Theme', value: 'dark' },
  ];

  protected readonly dateFormatOptions: readonly SelectOption[] = [
    { label: 'YYYY-MM-DD (ISO)', value: 'YYYY-MM-DD' },
    { label: 'DD/MM/YYYY', value: 'DD/MM/YYYY' },
    { label: 'MM/DD/YYYY', value: 'MM/DD/YYYY' },
    { label: 'DD MMM YYYY', value: 'DD MMM YYYY' },
  ];

  protected readonly currencyOptions: readonly SelectOption[] = [
    { label: 'USD ($)', value: 'USD' },
    { label: 'EUR (€)', value: 'EUR' },
    { label: 'GBP (£)', value: 'GBP' },
    { label: 'INR (₹)', value: 'INR' },
    { label: 'AED (AED)', value: 'AED' },
    { label: 'JPY (¥)', value: 'JPY' },
  ];

  protected readonly booleanOptions: readonly SelectOption[] = [
    { label: 'Enabled', value: 'true' },
    { label: 'Disabled', value: 'false' },
  ];

  protected readonly form = this.fb.nonNullable.group({
    theme: ['light' as ThemeMode],
    dateFormat: ['YYYY-MM-DD' as DateFormatOption],
    currencyCode: ['USD' as CurrencyCodeOption],
    confirmBeforeLogout: ['true'],
    autoBackupEnabled: ['false'],
    backupReminderDays: ['7', [Validators.required, Validators.min(1), Validators.max(90)]],
  });

  async ngOnInit(): Promise<void> {
    const prefs = await this.preferences.loadFromDatabase();
    this.form.setValue({
      theme: prefs.theme,
      dateFormat: prefs.dateFormat,
      currencyCode: prefs.currencyCode,
      confirmBeforeLogout: String(prefs.confirmBeforeLogout),
      autoBackupEnabled: String(prefs.autoBackupEnabled),
      backupReminderDays: String(prefs.backupReminderDays),
    });
  }

  protected async saveSettings(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.notifications.warning('Please fix invalid setting values.');
      return;
    }

    this.saving.set(true);
    try {
      const raw = this.form.getRawValue();
      await this.preferences.savePreferences({
        theme: raw.theme,
        dateFormat: raw.dateFormat,
        currencyCode: raw.currencyCode,
        confirmBeforeLogout: raw.confirmBeforeLogout === 'true',
        autoBackupEnabled: raw.autoBackupEnabled === 'true',
        backupReminderDays: Number(raw.backupReminderDays),
      });
      this.notifications.success('Application settings saved locally.', 'Settings Saved');
    } finally {
      this.saving.set(false);
    }
  }

  protected reminderDaysError(): string | null {
    const ctrl = this.form.controls.backupReminderDays;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'Enter a whole number between 1 and 90 days.';
  }

  protected async checkOfflineUpdate(): Promise<void> {
    const found = await this.webCache.checkForUpdate();
    if (found) {
      this.notifications.info('A newer offline app version is ready to activate.', 'Update Ready');
    } else {
      this.notifications.info('Offline application assets are up to date.');
    }
  }

  protected goToDatabaseManagement(): void {
    void this.router.navigateByUrl('/database-management');
  }
}
