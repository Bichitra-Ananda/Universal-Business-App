import { Injectable, effect, inject, signal } from '@angular/core';
import { SessionService } from '../authentication/session.service';
import { DatabaseService } from '../database/database.service';
import { AppSettingsRepository } from '../database/repositories/app-settings.repository';
import { AuditLogRepository } from '../database/repositories/audit-log.repository';
import { LoggerService } from '../logging/logger.service';
import { ThemeMode, ThemeService } from './theme.service';

export type DateFormatOption = 'YYYY-MM-DD' | 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'DD MMM YYYY';
export type CurrencyCodeOption = 'USD' | 'EUR' | 'GBP' | 'INR' | 'AED' | 'JPY';

export interface AppPreferences {
  readonly theme: ThemeMode;
  readonly dateFormat: DateFormatOption;
  readonly currencyCode: CurrencyCodeOption;
  readonly autoBackupEnabled: boolean;
  readonly backupReminderDays: number;
  readonly confirmBeforeLogout: boolean;
}

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  theme: 'light',
  dateFormat: 'YYYY-MM-DD',
  currencyCode: 'USD',
  autoBackupEnabled: false,
  backupReminderDays: 7,
  confirmBeforeLogout: true,
};

const VALID_DATE_FORMATS = new Set<string>([
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'DD MMM YYYY',
]);
const VALID_CURRENCIES = new Set<string>(['USD', 'EUR', 'GBP', 'INR', 'AED', 'JPY']);

/**
 * Manages persisted application preferences stored in the local `app_settings` table.
 *
 * Automatically reloads persisted preferences whenever `DatabaseService.isReady()`
 * becomes true (after open, create, or restore) and synchronizes `ThemeService`.
 */
@Injectable({ providedIn: 'root' })
export class AppPreferencesService {
  private readonly databaseService = inject(DatabaseService);
  private readonly settingsRepo = inject(AppSettingsRepository);
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly sessionService = inject(SessionService);
  private readonly themeService = inject(ThemeService);
  private readonly logger = inject(LoggerService);

  private readonly preferencesSignal = signal<AppPreferences>(DEFAULT_APP_PREFERENCES);
  private readonly loadedSignal = signal(false);

  /** Current effective preferences snapshot. */
  readonly preferences = this.preferencesSignal.asReadonly();

  /** True once preferences have been loaded from the active local database. */
  readonly loaded = this.loadedSignal.asReadonly();

  constructor() {
    effect(() => {
      if (this.databaseService.isReady()) {
        void this.loadFromDatabase();
      } else {
        this.loadedSignal.set(false);
      }
    });
  }

  /**
   * Loads persisted preferences from `app_settings` and applies the stored theme.
   */
  async loadFromDatabase(): Promise<AppPreferences> {
    if (!this.databaseService.isReady()) {
      return this.preferencesSignal();
    }

    const rows = await this.settingsRepo.getAll();
    const map = new Map<string, string>();
    for (const row of rows) {
      map.set(row.key, row.value);
    }

    const rawTheme = map.get('theme');
    const theme: ThemeMode = rawTheme === 'dark' ? 'dark' : 'light';

    const rawDate = map.get('date_format') ?? '';
    const dateFormat: DateFormatOption = VALID_DATE_FORMATS.has(rawDate)
      ? (rawDate as DateFormatOption)
      : DEFAULT_APP_PREFERENCES.dateFormat;

    const rawCurrency = map.get('currency_code') ?? '';
    const currencyCode: CurrencyCodeOption = VALID_CURRENCIES.has(rawCurrency)
      ? (rawCurrency as CurrencyCodeOption)
      : DEFAULT_APP_PREFERENCES.currencyCode;

    const autoBackupEnabled = map.get('auto_backup_enabled') === 'true';

    const parsedReminderDays = Number(map.get('backup_reminder_days'));
    const backupReminderDays =
      Number.isFinite(parsedReminderDays) && parsedReminderDays >= 1 && parsedReminderDays <= 90
        ? Math.floor(parsedReminderDays)
        : DEFAULT_APP_PREFERENCES.backupReminderDays;

    const confirmBeforeLogout = map.get('confirm_before_logout') !== 'false';

    const resolved: AppPreferences = {
      theme,
      dateFormat,
      currencyCode,
      autoBackupEnabled,
      backupReminderDays,
      confirmBeforeLogout,
    };

    this.preferencesSignal.set(resolved);
    this.themeService.setTheme(resolved.theme);
    this.loadedSignal.set(true);
    return resolved;
  }

  /**
   * Validates, persists, and activates updated preferences in `app_settings`.
   */
  async savePreferences(updates: Partial<AppPreferences>): Promise<AppPreferences> {
    const merged: AppPreferences = {
      ...this.preferencesSignal(),
      ...updates,
    };

    const sanitized: AppPreferences = {
      theme: merged.theme === 'dark' ? 'dark' : 'light',
      dateFormat: VALID_DATE_FORMATS.has(merged.dateFormat)
        ? merged.dateFormat
        : DEFAULT_APP_PREFERENCES.dateFormat,
      currencyCode: VALID_CURRENCIES.has(merged.currencyCode)
        ? merged.currencyCode
        : DEFAULT_APP_PREFERENCES.currencyCode,
      autoBackupEnabled: Boolean(merged.autoBackupEnabled),
      backupReminderDays: Math.min(90, Math.max(1, Math.floor(merged.backupReminderDays || 7))),
      confirmBeforeLogout: Boolean(merged.confirmBeforeLogout),
    };

    if (this.databaseService.isReady()) {
      const actorId = this.sessionService.session()?.userPkId ?? null;
      await this.settingsRepo.setValue('theme', sanitized.theme, 'string', actorId);
      await this.settingsRepo.setValue('date_format', sanitized.dateFormat, 'string', actorId);
      await this.settingsRepo.setValue('currency_code', sanitized.currencyCode, 'string', actorId);
      await this.settingsRepo.setValue(
        'auto_backup_enabled',
        String(sanitized.autoBackupEnabled),
        'boolean',
        actorId,
      );
      await this.settingsRepo.setValue(
        'backup_reminder_days',
        String(sanitized.backupReminderDays),
        'number',
        actorId,
      );
      await this.settingsRepo.setValue(
        'confirm_before_logout',
        String(sanitized.confirmBeforeLogout),
        'boolean',
        actorId,
      );

      await this.auditRepo.record({
        actorUserId: actorId,
        action: 'SETTINGS_UPDATED',
        entityType: 'app_settings',
        details: {
          theme: sanitized.theme,
          dateFormat: sanitized.dateFormat,
          currencyCode: sanitized.currencyCode,
        },
      });
    }

    this.preferencesSignal.set(sanitized);
    this.themeService.setTheme(sanitized.theme);
    this.logger.info('AppPreferencesService', 'Application preferences updated');
    return sanitized;
  }

  /**
   * Formats an ISO timestamp or `Date` according to the user's configured `dateFormat`.
   */
  formatDate(value: string | Date | null | undefined): string {
    if (!value) {
      return '—';
    }
    const date = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '—';
    }

    const yyyy = String(date.getFullYear());
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];

    switch (this.preferencesSignal().dateFormat) {
      case 'DD/MM/YYYY':
        return `${dd}/${mm}/${yyyy}`;
      case 'MM/DD/YYYY':
        return `${mm}/${dd}/${yyyy}`;
      case 'DD MMM YYYY':
        return `${dd} ${months[date.getMonth()] ?? mm} ${yyyy}`;
      case 'YYYY-MM-DD':
      default:
        return `${yyyy}-${mm}-${dd}`;
    }
  }

  /**
   * Formats a numeric amount using the user's configured `currencyCode`.
   */
  formatCurrency(amount: number | null | undefined): string {
    if (amount === null || amount === undefined || !Number.isFinite(amount)) {
      return '—';
    }
    const currency = this.preferencesSignal().currencyCode;
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
    }).format(amount);
  }
}
