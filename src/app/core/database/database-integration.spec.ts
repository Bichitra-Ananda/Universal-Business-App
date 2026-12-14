import { TestBed } from '@angular/core/testing';
import { WebSqliteAdapter } from './adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from './database-adapter.interface';
import { DatabaseService } from './database.service';
import { DATABASE_MIGRATIONS, DatabaseMigration } from './migrations/migration.model';
import { AppMetadataRepository } from './repositories/app-metadata.repository';
import { AppSettingsRepository } from './repositories/app-settings.repository';
import { AuditLogRepository } from './repositories/audit-log.repository';
import { LoginAttemptsRepository } from './repositories/login-attempts.repository';
import { UsersRepository } from './repositories/users.repository';
import { BINARY_PERSISTENCE_STORE, MemoryBinaryStore } from './storage/binary-persistence-store';

describe('Offline SQLite Database & Repositories Integration', () => {
  let store: MemoryBinaryStore;
  let dbService: DatabaseService;
  let settingsRepo: AppSettingsRepository;
  let metadataRepo: AppMetadataRepository;
  let usersRepo: UsersRepository;
  let loginAttemptsRepo: LoginAttemptsRepository;
  let auditRepo: AuditLogRepository;

  const extraModuleMigration: readonly DatabaseMigration[] = [
    {
      version: 2,
      name: '002_test_module_notes',
      description: 'Verifies extensible module migrations preserve existing data.',
      upSql: [
        `CREATE TABLE IF NOT EXISTS module_test_notes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          note TEXT NOT NULL
        );`,
      ],
    },
  ];

  function setupTestBed(withModuleMigration = false): void {
    store = new MemoryBinaryStore();
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: BINARY_PERSISTENCE_STORE, useValue: store },
        { provide: DATABASE_ADAPTER, useClass: WebSqliteAdapter },
        ...(withModuleMigration
          ? [{ provide: DATABASE_MIGRATIONS, useValue: extraModuleMigration, multi: true }]
          : []),
      ],
    });

    dbService = TestBed.inject(DatabaseService);
    settingsRepo = TestBed.inject(AppSettingsRepository);
    metadataRepo = TestBed.inject(AppMetadataRepository);
    usersRepo = TestBed.inject(UsersRepository);
    loginAttemptsRepo = TestBed.inject(LoginAttemptsRepository);
    auditRepo = TestBed.inject(AuditLogRepository);
  }

  beforeEach(() => {
    setupTestBed(false);
  });

  it('rejects opening a missing database and succeeds after createDatabase()', async () => {
    await expect(dbService.checkDatabaseExists('test_db')).resolves.toBe(false);
    await expect(dbService.openDatabase('test_db')).rejects.toThrow();

    const report = await dbService.createDatabase('test_db');
    expect(report.status).toBe('ready');
    expect(report.coreTablesPresent).toBe(true);
    expect(report.integrityOk).toBe(true);
    expect(report.foreignKeysOk).toBe(true);
    expect(report.schemaVersion).toBe(1);
    expect(report.sizeBytes).toBeGreaterThan(0);

    await expect(dbService.checkDatabaseExists('test_db')).resolves.toBe(true);
  });

  it('persists data across close and reopen without losing records', async () => {
    await dbService.createDatabase('persist_db');
    await settingsRepo.setValue('currency_code', 'INR', 'string');
    await metadataRepo.setValue('custom_flag', 'enabled');

    await dbService.closeDatabase();
    expect(dbService.status()).toBe('closed');

    const reopened = await dbService.openDatabase('persist_db');
    expect(reopened.status).toBe('ready');
    await expect(settingsRepo.getValue('currency_code')).resolves.toBe('INR');
    await expect(metadataRepo.getValue('custom_flag')).resolves.toBe('enabled');
  });

  it('enforces foreign keys, atomic transactions, and SQL injection safety', async () => {
    await dbService.createDatabase('repos_db');

    const injectionLikeId = "' OR '1'='1";
    await usersRepo.createUserWithProfile({
      id: 'pk-1',
      profileId: 'prof-1',
      userId: injectionLikeId,
      passwordHash: 'argon2id$placeholder',
      passwordAlgo: 'argon2id',
      displayName: 'Test Owner',
    });

    // Parameterized query safely matches literal string without returning unintended rows
    const found = await usersRepo.findByUserId(injectionLikeId);
    expect(found?.id).toBe('pk-1');
    await expect(usersRepo.findByUserId('nonexistent')).resolves.toBeNull();

    const profile = await usersRepo.getProfileByUserPk('pk-1');
    expect(profile?.display_name).toBe('Test Owner');

    await loginAttemptsRepo.recordAttempt({
      userIdentifier: injectionLikeId,
      success: false,
      failureReason: 'INVALID_PASSWORD',
      platform: 'web',
    });
    const attempts = await loginAttemptsRepo.listRecentForUser(injectionLikeId);
    expect(attempts.length).toBe(1);

    // Verify failed transaction rolls back cleanly
    const adapter = TestBed.inject(DATABASE_ADAPTER);
    await expect(
      adapter.transaction(async () => {
        await settingsRepo.setValue('rollback_key', 'should_not_persist');
        throw new Error('Simulated failure');
      }),
    ).rejects.toThrow('Simulated failure');

    await expect(settingsRepo.getValue('rollback_key')).resolves.toBeNull();
  });

  it('backs up, detects tampered backups, and restores valid snapshots', async () => {
    await dbService.createDatabase('backup_db');
    await settingsRepo.setValue('theme', 'dark', 'string');

    const backup = await dbService.backupDatabase();
    expect(backup.formatVersion).toBe(1);
    expect(backup.byteLength).toBeGreaterThan(0);

    // Mutate live database after backup
    await settingsRepo.setValue('theme', 'light', 'string');
    await expect(settingsRepo.getValue('theme')).resolves.toBe('light');

    // Tampered backup must be rejected without changing live DB
    await expect(
      dbService.restoreDatabase({
        ...backup,
        checksumSha256: '0'.repeat(64),
      }),
    ).rejects.toThrow();
    await expect(settingsRepo.getValue('theme')).resolves.toBe('light');

    // Valid backup restores previous state cleanly
    const restoredReport = await dbService.restoreDatabase(backup);
    expect(restoredReport.status).toBe('ready');
    await expect(settingsRepo.getValue('theme')).resolves.toBe('dark');

    const logs = await auditRepo.listRecent(10);
    expect(logs.some((log) => log.action === 'DATABASE_RESTORED')).toBe(true);
  });

  it('rejects invalid binary imports without corrupting the active database', async () => {
    await dbService.createDatabase('import_guard_db');
    await settingsRepo.setValue('guard', 'intact');

    await expect(
      dbService.importDatabase(new TextEncoder().encode('not-a-sqlite-file-at-all')),
    ).rejects.toThrow();

    await expect(settingsRepo.getValue('guard')).resolves.toBe('intact');
    expect(dbService.isReady()).toBe(true);
  });

  it('applies additive module migrations without deleting existing data', async () => {
    await dbService.createDatabase('upgrade_db');
    await settingsRepo.setValue('keep_me', 'yes');
    await usersRepo.createUserWithProfile({
      id: 'usr-upgrade',
      profileId: 'prf-upgrade',
      userId: 'upgrade_owner',
      passwordHash: '$argon2id$placeholder',
      passwordAlgo: 'argon2id',
      displayName: 'Upgrade Owner',
    });
    const binaryBeforeUpgrade = await dbService.exportDatabase();
    await dbService.closeDatabase();

    // Re-bootstrap TestBed with v2 module migration registered, loading the v1 database binary
    setupTestBed(true);
    await store.save('upgrade_db', binaryBeforeUpgrade);

    const upgraded = await dbService.openDatabase('upgrade_db');
    expect(upgraded.schemaVersion).toBe(2);
    expect(upgraded.appliedMigrations).toBe(2);
    await expect(settingsRepo.getValue('keep_me')).resolves.toBe('yes');
    const survivingUser = await usersRepo.findByUserId('upgrade_owner');
    expect(survivingUser?.id).toBe('usr-upgrade');
    const survivingProfile = await usersRepo.getProfileByUserPk('usr-upgrade');
    expect(survivingProfile?.display_name).toBe('Upgrade Owner');
  });

  it('autoSetupDatabase creates once on first run and reopens the exact same database after close without creating a duplicate', async () => {
    const firstReport = await dbService.autoSetupDatabase('auto_lifecycle_db');
    expect(firstReport).toBeTruthy();
    expect(dbService.startupOutcome()).toBe('created_new');
    expect(firstReport?.databaseUuid).toBeTruthy();

    await settingsRepo.setValue('persisted_flag', 'stay_intact');
    await usersRepo.createUserWithProfile({
      id: 'usr-auto',
      profileId: 'prf-auto',
      userId: 'reopen_owner',
      passwordHash: '$argon2id$placeholder',
      passwordAlgo: 'argon2id',
      displayName: 'Reopen Owner',
    });

    await dbService.closeDatabase();

    // Re-create TestBed against the same persisted binary snapshot (simulating full app close + reopen)
    const persistedSnapshot = await store.load('auto_lifecycle_db');
    setupTestBed(false);
    await store.save('auto_lifecycle_db', persistedSnapshot!);

    const secondReport = await dbService.autoSetupDatabase('auto_lifecycle_db');
    expect(secondReport).toBeTruthy();
    expect(dbService.startupOutcome()).toBe('opened_existing');
    expect(secondReport?.databaseUuid).toBe(firstReport?.databaseUuid);
    await expect(settingsRepo.getValue('persisted_flag')).resolves.toBe('stay_intact');
    const restoredUser = await usersRepo.findByUserId('reopen_owner');
    expect(restoredUser?.id).toBe('usr-auto');
  });
});
