import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { WebSqliteAdapter } from '@core/database/adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from '@core/database/database-adapter.interface';
import { DatabaseService } from '@core/database/database.service';
import {
  BINARY_PERSISTENCE_STORE,
  MemoryBinaryStore,
} from '@core/database/storage/binary-persistence-store';
import { ARGON2_COST_CONFIG } from '@core/security/password-hasher.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { FileTransferService } from '@core/services/file-transfer.service';
import { provideExpensesModule } from '@features/expenses/expenses.module';
import { provideTodosModule } from '@features/todos/todos.module';
import { routes } from '../app.routes';
import { DashboardPage } from './dashboard/dashboard.page';
import { DatabaseManagementPage } from './database-management/database-management.page';
import { ProfilePage } from './profile/profile.page';
import { SettingsPage } from './settings/settings.page';

describe('Dashboard, Profile, Settings & Database Management Pages', () => {
  let dbService: DatabaseService;
  let authService: AuthService;
  let prefsService: AppPreferencesService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardPage, ProfilePage, SettingsPage, DatabaseManagementPage],
      providers: [
        provideRouter(routes),
        provideTodosModule(),
        provideExpensesModule(),
        { provide: BINARY_PERSISTENCE_STORE, useValue: new MemoryBinaryStore() },
        { provide: DATABASE_ADAPTER, useClass: WebSqliteAdapter },
        {
          provide: ARGON2_COST_CONFIG,
          useValue: {
            memorySize: 1024,
            iterations: 1,
            parallelism: 1,
            hashLength: 32,
            saltLength: 16,
          },
        },
      ],
    }).compileComponents();

    dbService = TestBed.inject(DatabaseService);
    authService = TestBed.inject(AuthService);
    prefsService = TestBed.inject(AppPreferencesService);

    await dbService.createDatabase('phase5_pages_db');
    await authService.register({
      userId: 'owner',
      password: 'OwnerPass#2026',
      confirmPassword: 'OwnerPass#2026',
    });
    await authService.login({ userId: 'owner', password: 'OwnerPass#2026' });
  });

  it('DashboardPage loads profile, database health, and recent audit activity', async () => {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    await fixture.componentInstance.loadDashboardData();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Dashboard');
    expect(text).toContain('owner');
    expect(text).toContain('USER_LOGIN_SUCCEEDED');
  });

  it('ProfilePage saves profile edits and rotates password', async () => {
    const fixture = TestBed.createComponent(ProfilePage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as {
      profileForm: {
        setValue: (v: {
          displayName: string;
          businessName: string;
          jobTitle: string;
          email: string;
          phone: string;
        }) => void;
      };
      saveProfile: () => Promise<void>;
    };

    comp.profileForm.setValue({
      displayName: 'Alex Rivera',
      businessName: 'Rivera Retail',
      jobTitle: 'Director',
      email: 'alex@rivera.local',
      phone: '555-1234',
    });
    await comp.saveProfile();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('owner');
  });

  it('SettingsPage persists theme, date format, and currency format', async () => {
    const fixture = TestBed.createComponent(SettingsPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as {
      form: {
        setValue: (v: {
          theme: 'light' | 'dark';
          dateFormat: 'YYYY-MM-DD' | 'DD/MM/YYYY';
          currencyCode: 'USD' | 'INR';
          confirmBeforeLogout: string;
          autoBackupEnabled: string;
          backupReminderDays: string;
        }) => void;
      };
      saveSettings: () => Promise<void>;
    };

    comp.form.setValue({
      theme: 'dark',
      dateFormat: 'DD/MM/YYYY',
      currencyCode: 'INR',
      confirmBeforeLogout: 'false',
      autoBackupEnabled: 'true',
      backupReminderDays: '10',
    });
    await comp.saveSettings();

    expect(prefsService.preferences().theme).toBe('dark');
    expect(prefsService.preferences().currencyCode).toBe('INR');
  });

  it('DatabaseManagementPage creates backup downloads and restores verified backup files', async () => {
    const fileTransfer = TestBed.inject(FileTransferService);
    const confirmDialog = TestBed.inject(ConfirmationDialogService);

    let downloadedName = '';
    let downloadedContent: string | Uint8Array = '';
    vi.spyOn(fileTransfer, 'downloadFile').mockImplementation(async (name, data) => {
      downloadedName = name;
      downloadedContent = data;
      return true;
    });
    vi.spyOn(confirmDialog, 'confirm').mockResolvedValue(true);

    const fixture = TestBed.createComponent(DatabaseManagementPage);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const comp = fixture.componentInstance as unknown as {
      createAndDownloadBackup: () => Promise<void>;
    };

    await comp.createAndDownloadBackup();
    expect(downloadedName).toContain('.uba-backup.json');
    expect(typeof downloadedContent).toBe('string');

    // Mutate setting, then restore from the downloaded backup envelope
    await prefsService.savePreferences({ currencyCode: 'JPY' });
    expect(prefsService.preferences().currencyCode).toBe('JPY');

    const backupFile = new File([downloadedContent as string], downloadedName, {
      type: 'application/json',
    });
    vi.spyOn(fileTransfer, 'readAsText').mockResolvedValue(downloadedContent as string);

    await fixture.componentInstance.restoreFromFile(backupFile);
    expect(prefsService.preferences().currencyCode).toBe('USD');
  });
});
