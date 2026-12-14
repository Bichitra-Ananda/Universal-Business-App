import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import { WebSqliteAdapter } from '../database/adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from '../database/database-adapter.interface';
import { DatabaseService } from '../database/database.service';
import { AuditLogRepository } from '../database/repositories/audit-log.repository';
import { LoginAttemptsRepository } from '../database/repositories/login-attempts.repository';
import { UsersRepository } from '../database/repositories/users.repository';
import {
  BINARY_PERSISTENCE_STORE,
  MemoryBinaryStore,
} from '../database/storage/binary-persistence-store';
import { ARGON2_COST_CONFIG } from '../security/password-hasher.service';
import { authGuard, databaseReadyGuard, guestOnlyGuard, isSafeInternalPath } from './auth.guards';
import { AuthService, MAX_FAILED_LOGIN_ATTEMPTS } from './auth.service';
import { SESSION_POLICY_CONFIG, SessionService } from './session.service';

describe('Authentication, Lockout, Session & Route Guards Integration', () => {
  let dbService: DatabaseService;
  let authService: AuthService;
  let sessionService: SessionService;
  let usersRepo: UsersRepository;
  let loginAttemptsRepo: LoginAttemptsRepository;
  let auditRepo: AuditLogRepository;
  let envInjector: EnvironmentInjector;

  function setupTestBed(idleTimeoutMs = 30 * 60 * 1000): void {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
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
        {
          provide: SESSION_POLICY_CONFIG,
          useValue: {
            idleTimeoutMs,
            absoluteTimeoutMs: 60 * 60 * 1000,
          },
        },
      ],
    });

    dbService = TestBed.inject(DatabaseService);
    authService = TestBed.inject(AuthService);
    sessionService = TestBed.inject(SessionService);
    usersRepo = TestBed.inject(UsersRepository);
    loginAttemptsRepo = TestBed.inject(LoginAttemptsRepository);
    auditRepo = TestBed.inject(AuditLogRepository);
    envInjector = TestBed.inject(EnvironmentInjector);
  }

  beforeEach(() => {
    setupTestBed();
  });

  it('blocks registration and login before database initialization', async () => {
    const reg = await authService.register({
      userId: 'owner1',
      password: 'Password#123',
      confirmPassword: 'Password#123',
    });
    expect(reg.success).toBe(false);
    if (!reg.success) {
      expect(reg.code).toBe('DATABASE_NOT_READY');
    }

    const login = await authService.login({ userId: 'owner1', password: 'Password#123' });
    expect(login.success).toBe(false);
    if (!login.success) {
      expect(login.code).toBe('DATABASE_NOT_READY');
    }
  });

  it('registers account with Argon2id hash, rejects case-insensitive duplicates, and authenticates', async () => {
    await dbService.createDatabase('auth_test_db');

    const reg = await authService.register({
      userId: '  Owner_One  ',
      password: 'StrongPassword#2026',
      confirmPassword: 'StrongPassword#2026',
    });

    expect(reg.success).toBe(true);
    if (reg.success) {
      expect(reg.user.userId).toBe('owner_one');
    }

    const storedUser = await usersRepo.findByUserId('owner_one');
    expect(storedUser).not.toBeNull();
    expect(storedUser?.password_hash.startsWith('$argon2id$')).toBe(true);
    expect(storedUser?.password_hash).not.toContain('StrongPassword#2026');

    // Duplicate check (case-insensitive)
    const dup = await authService.register({
      userId: 'OWNER_ONE',
      password: 'AnotherPassword#2026',
      confirmPassword: 'AnotherPassword#2026',
    });
    expect(dup.success).toBe(false);
    if (!dup.success) {
      expect(dup.code).toBe('DUPLICATE_USER');
    }

    // Login succeeds and starts session
    const login = await authService.login({
      userId: 'Owner_One',
      password: 'StrongPassword#2026',
    });
    expect(login.success).toBe(true);
    expect(sessionService.isAuthenticated()).toBe(true);
    expect(sessionService.currentUserId()).toBe('owner_one');

    // Logout clears session and writes audit log
    await authService.logout();
    expect(sessionService.isAuthenticated()).toBe(false);

    const logs = await auditRepo.listRecent(10);
    expect(logs.some((l) => l.action === 'USER_REGISTERED')).toBe(true);
    expect(logs.some((l) => l.action === 'USER_LOGIN_SUCCEEDED')).toBe(true);
    expect(logs.some((l) => l.action === 'USER_LOGOUT')).toBe(true);
  });

  it('tracks failed login attempts and locks account after 5 consecutive failures', async () => {
    await dbService.createDatabase('lockout_db');
    await authService.register({
      userId: 'cashier1',
      password: 'CashierPass#2026',
      confirmPassword: 'CashierPass#2026',
    });

    for (let attempt = 1; attempt < MAX_FAILED_LOGIN_ATTEMPTS; attempt++) {
      const res = await authService.login({ userId: 'cashier1', password: 'WrongPassword#1' });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.code).toBe('INVALID_CREDENTIALS');
        expect(res.remainingAttempts).toBe(MAX_FAILED_LOGIN_ATTEMPTS - attempt);
      }
    }

    // 5th consecutive failure triggers lockout
    const lockRes = await authService.login({ userId: 'cashier1', password: 'WrongPassword#1' });
    expect(lockRes.success).toBe(false);
    if (!lockRes.success) {
      expect(lockRes.code).toBe('ACCOUNT_LOCKED');
      expect(lockRes.lockedUntil).toBeTruthy();
    }

    // Even the correct password is rejected while locked
    const blockedRes = await authService.login({
      userId: 'cashier1',
      password: 'CashierPass#2026',
    });
    expect(blockedRes.success).toBe(false);
    if (!blockedRes.success) {
      expect(blockedRes.code).toBe('ACCOUNT_LOCKED');
    }

    const attempts = await loginAttemptsRepo.listRecentForUser('cashier1');
    expect(attempts.length).toBe(6);
  });

  it('rotates password cleanly via changePassword()', async () => {
    await dbService.createDatabase('pw_change_db');
    await authService.register({
      userId: 'admin',
      password: 'OldPassword#123',
      confirmPassword: 'OldPassword#123',
    });
    await authService.login({ userId: 'admin', password: 'OldPassword#123' });

    const wrongCurrent = await authService.changePassword({
      currentPassword: 'NotOldPassword#123',
      newPassword: 'NewPassword#456',
      confirmNewPassword: 'NewPassword#456',
    });
    expect(wrongCurrent.success).toBe(false);

    const changed = await authService.changePassword({
      currentPassword: 'OldPassword#123',
      newPassword: 'NewPassword#456',
      confirmNewPassword: 'NewPassword#456',
    });
    expect(changed.success).toBe(true);

    await authService.logout();

    const oldLogin = await authService.login({ userId: 'admin', password: 'OldPassword#123' });
    expect(oldLogin.success).toBe(false);

    const newLogin = await authService.login({ userId: 'admin', password: 'NewPassword#456' });
    expect(newLogin.success).toBe(true);
  });

  it('expires inactive sessions automatically and enforces route guards', async () => {
    setupTestBed(250); // 250ms idle timeout for deterministic expiration check without CPU flake
    await dbService.createDatabase('guard_db');

    const routeSnap = {} as ActivatedRouteSnapshot;
    const stateSnap = { url: '/overview' } as RouterStateSnapshot;

    // Unauthenticated authGuard redirects to /login with returnUrl
    const unauthResult = runInInjectionContext(envInjector, () => authGuard(routeSnap, stateSnap));
    expect(unauthResult instanceof UrlTree).toBe(true);
    expect((unauthResult as UrlTree).toString()).toContain('/login');

    // Database ready allows register/login routes
    expect(runInInjectionContext(envInjector, () => databaseReadyGuard(routeSnap, stateSnap))).toBe(
      true,
    );
    expect(runInInjectionContext(envInjector, () => guestOnlyGuard(routeSnap, stateSnap))).toBe(
      true,
    );

    await authService.register({
      userId: 'guarduser',
      password: 'GuardPass#2026',
      confirmPassword: 'GuardPass#2026',
    });
    await authService.login({ userId: 'guarduser', password: 'GuardPass#2026' });

    expect(runInInjectionContext(envInjector, () => authGuard(routeSnap, stateSnap))).toBe(true);
    expect(
      runInInjectionContext(envInjector, () => guestOnlyGuard(routeSnap, stateSnap)) instanceof
        UrlTree,
    ).toBe(true);

    // Wait past idle timeout
    await new Promise<void>((resolve) => setTimeout(resolve, 320));
    expect(sessionService.checkExpiration()).toBe(false);
    expect(sessionService.isAuthenticated()).toBe(false);

    // Safe internal path validation rejects external/protocol-relative redirects
    expect(isSafeInternalPath('/overview')).toBe(true);
    expect(isSafeInternalPath('//evil.example')).toBe(false);
    expect(isSafeInternalPath('https://evil.example')).toBe(false);
  });
});
