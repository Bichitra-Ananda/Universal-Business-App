import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { AuthService } from '../authentication/auth.service';
import { SessionService } from '../authentication/session.service';
import { WebSqliteAdapter } from '../database/adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from '../database/database-adapter.interface';
import { DatabaseService } from '../database/database.service';
import {
  BINARY_PERSISTENCE_STORE,
  MemoryBinaryStore,
} from '../database/storage/binary-persistence-store';
import { BusinessModuleRegistryService } from '../modules/business-module-registry.service';
import { NavigationService } from '../navigation/navigation.service';
import { ARGON2_COST_CONFIG } from '../security/password-hasher.service';
import { FileSizePipe } from '../../shared/pipes/file-size.pipe';
import { AppPreferencesService } from './app-preferences.service';
import { UserProfileService } from './user-profile.service';

describe('AppPreferencesService, UserProfileService, ModuleRegistry & Pipes', () => {
  let dbService: DatabaseService;
  let prefsService: AppPreferencesService;
  let profileService: UserProfileService;
  let authService: AuthService;
  let sessionService: SessionService;
  let store: MemoryBinaryStore;

  beforeEach(() => {
    store = new MemoryBinaryStore();
    TestBed.configureTestingModule({
      providers: [
        { provide: BINARY_PERSISTENCE_STORE, useValue: store },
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
    });

    dbService = TestBed.inject(DatabaseService);
    prefsService = TestBed.inject(AppPreferencesService);
    profileService = TestBed.inject(UserProfileService);
    authService = TestBed.inject(AuthService);
    sessionService = TestBed.inject(SessionService);
  });

  it('persists theme, date format, and currency preferences across database reopen', async () => {
    const doc = TestBed.inject(DOCUMENT);
    await dbService.createDatabase('prefs_db');

    await prefsService.savePreferences({
      theme: 'dark',
      dateFormat: 'DD/MM/YYYY',
      currencyCode: 'EUR',
      autoBackupEnabled: true,
      backupReminderDays: 14,
      confirmBeforeLogout: false,
    });
    TestBed.flushEffects();

    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(prefsService.formatDate(new Date(2026, 11, 14))).toBe('14/12/2026');

    await dbService.closeDatabase();
    await dbService.openDatabase('prefs_db');
    const reloaded = await prefsService.loadFromDatabase();

    expect(reloaded.theme).toBe('dark');
    expect(reloaded.dateFormat).toBe('DD/MM/YYYY');
    expect(reloaded.currencyCode).toBe('EUR');
    expect(reloaded.autoBackupEnabled).toBe(true);
    expect(reloaded.backupReminderDays).toBe(14);
    expect(reloaded.confirmBeforeLogout).toBe(false);
  });

  it('loads, validates, and updates current user profile in SQLite and SessionService', async () => {
    await dbService.createDatabase('profile_db');
    await authService.register({
      userId: 'manager',
      password: 'ManagerPass#2026',
      confirmPassword: 'ManagerPass#2026',
    });
    await authService.login({ userId: 'manager', password: 'ManagerPass#2026' });

    await expect(
      profileService.updateCurrentProfile({
        displayName: 'A',
        businessName: 'Acme',
        email: 'bad-email',
        phone: '',
        jobTitle: '',
      }),
    ).rejects.toThrow();

    const updated = await profileService.updateCurrentProfile({
      displayName: 'Jane Manager',
      businessName: 'Northwind Trading Co.',
      email: 'jane@northwind.local',
      phone: '+1-555-0100',
      jobTitle: 'Operations Lead',
    });

    expect(updated.displayName).toBe('Jane Manager');
    expect(updated.businessName).toBe('Northwind Trading Co.');
    expect(sessionService.session()?.displayName).toBe('Jane Manager');
  });

  it('BusinessModuleRegistryService registers modules and injects sidebar navigation', () => {
    const registry = TestBed.inject(BusinessModuleRegistryService);
    const nav = TestBed.inject(NavigationService);

    registry.registerModule({
      id: 'billing',
      name: 'Billing',
      description: 'Invoicing and receipts',
      version: '1.0.0',
      baseRoute: '/billing',
      navItems: [
        {
          id: 'mod-billing',
          label: 'Billing',
          route: '/billing',
          icon: 'layers',
          section: 'modules',
          order: 100,
        },
      ],
    });

    expect(registry.moduleCount()).toBe(1);
    expect(nav.items().some((item) => item.id === 'mod-billing')).toBe(true);
  });

  it('FileSizePipe formats byte sizes accurately', () => {
    const pipe = new FileSizePipe();
    expect(pipe.transform(512)).toBe('512 B');
    expect(pipe.transform(2048)).toBe('2.0 KB');
    expect(pipe.transform(2 * 1024 * 1024)).toBe('2.00 MB');
  });
});
