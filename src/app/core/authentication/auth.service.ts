import { Injectable, inject } from '@angular/core';
import { DatabaseService } from '../database/database.service';
import { AuditLogRepository } from '../database/repositories/audit-log.repository';
import { LoginAttemptsRepository } from '../database/repositories/login-attempts.repository';
import { UsersRepository } from '../database/repositories/users.repository';
import { LoggerService } from '../logging/logger.service';
import { PlatformService } from '../platform/platform.service';
import { validatePasswordStrength, validateUserId } from '../security/auth-validators';
import { PasswordHasherService } from '../security/password-hasher.service';
import {
  ChangePasswordInput,
  ChangePasswordResult,
  LoginInput,
  LoginResult,
  RegisterAccountInput,
  RegisterAccountResult,
} from './auth.model';
import { SessionService } from './session.service';

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_DURATION_MS = 15 * 60 * 1000;

/**
 * Local offline-first authentication, registration, password rotation, and lockout service.
 *
 * Security responsibilities:
 * - Re-validates all inputs independently of Angular UI forms.
 * - Hashes passwords with Argon2id via `PasswordHasherService` (never stores plaintext).
 * - Tracks every authentication attempt in `login_attempts` and enforces account lockout.
 * - Records security audit events in `audit_logs` without exposing secrets.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly databaseService = inject(DatabaseService);
  private readonly usersRepo = inject(UsersRepository);
  private readonly loginAttemptsRepo = inject(LoginAttemptsRepository);
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly passwordHasher = inject(PasswordHasherService);
  private readonly sessionService = inject(SessionService);
  private readonly platformService = inject(PlatformService);
  private readonly logger = inject(LoggerService);

  /**
   * Creates a new user account in the local database.
   *
   * Steps:
   * 1. Verify the local database is open and ready.
   * 2. Validate User ID, password strength, and confirmation match.
   * 3. Check whether the normalized User ID already exists.
   * 4. Hash the password securely using Argon2id.
   * 5. Save the user and default profile atomically via `UsersRepository`.
   * 6. Record an audit entry and return a safe result without any password hash.
   *
   * Security:
   * Never save, log, or return the plaintext password.
   *
   * @param userData Registration information.
   * @returns Safe account creation result.
   */
  async register(userData: RegisterAccountInput): Promise<RegisterAccountResult> {
    if (!this.databaseService.isReady()) {
      return {
        success: false,
        code: 'DATABASE_NOT_READY',
        message: 'Open or create a local database before registering an account.',
      };
    }

    const userIdCheck = validateUserId(userData.userId);
    if (!userIdCheck.valid) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: userIdCheck.error ?? 'Invalid User ID.',
      };
    }

    const strength = validatePasswordStrength(userData.password);
    if (!strength.valid) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: strength.errors[0] ?? 'Password does not meet complexity requirements.',
      };
    }

    if (userData.password !== userData.confirmPassword) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'Password and confirmation password do not match.',
      };
    }

    const existing = await this.usersRepo.findByUserId(userIdCheck.normalized);
    if (existing) {
      return {
        success: false,
        code: 'DUPLICATE_USER',
        message: `An account with User ID "${userIdCheck.normalized}" already exists.`,
      };
    }

    const { hash, algorithm } = await this.passwordHasher.hashPassword(userData.password);
    const accountId = this.generateId('usr');
    const profileId = this.generateId('prf');
    const displayName = userData.displayName?.trim() || userIdCheck.normalized;

    await this.usersRepo.createUserWithProfile({
      id: accountId,
      profileId,
      userId: userIdCheck.normalized,
      passwordHash: hash,
      passwordAlgo: algorithm,
      role: 'owner',
      displayName,
    });

    await this.auditRepo.record({
      actorUserId: accountId,
      action: 'USER_REGISTERED',
      entityType: 'user',
      entityId: accountId,
      details: {
        userId: userIdCheck.normalized,
        algorithm,
        platform: this.platformService.platform(),
      },
    });

    this.logger.info('AuthService', 'Registered new local account', {
      userId: userIdCheck.normalized,
    });

    return {
      success: true,
      user: {
        id: accountId,
        userId: userIdCheck.normalized,
        role: 'owner',
        displayName,
      },
    };
  }

  /**
   * Authenticates a local user, enforces lockout policy, records attempt history,
   * and starts an in-memory session upon success.
   */
  async login(credentials: LoginInput): Promise<LoginResult> {
    if (!this.databaseService.isReady()) {
      return {
        success: false,
        code: 'DATABASE_NOT_READY',
        message: 'Open or create a local database before signing in.',
      };
    }

    const normalizedUserId = credentials.userId.trim().toLowerCase();
    if (!normalizedUserId || !credentials.password) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'User ID and password are required.',
      };
    }

    const platform = this.platformService.platform();
    const user = await this.usersRepo.findByUserId(normalizedUserId);

    if (!user) {
      await this.loginAttemptsRepo.recordAttempt({
        userIdentifier: normalizedUserId,
        success: false,
        failureReason: 'USER_NOT_FOUND',
        platform,
      });
      return {
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid User ID or password.',
      };
    }

    if (user.is_active !== 1) {
      await this.loginAttemptsRepo.recordAttempt({
        userIdentifier: normalizedUserId,
        success: false,
        failureReason: 'ACCOUNT_DISABLED',
        platform,
      });
      return {
        success: false,
        code: 'ACCOUNT_DISABLED',
        message: 'This local account is disabled.',
      };
    }

    const nowMs = Date.now();
    const lockedUntilMs = user.locked_until ? Date.parse(user.locked_until) : 0;
    if (user.locked_until && lockedUntilMs > nowMs) {
      await this.loginAttemptsRepo.recordAttempt({
        userIdentifier: normalizedUserId,
        success: false,
        failureReason: 'ACCOUNT_LOCKED',
        platform,
      });
      return {
        success: false,
        code: 'ACCOUNT_LOCKED',
        lockedUntil: user.locked_until,
        message: `Account is temporarily locked due to repeated failed attempts until ${new Date(lockedUntilMs).toLocaleTimeString()}.`,
      };
    }

    const passwordValid = await this.passwordHasher.verifyPassword(
      credentials.password,
      user.password_hash,
    );

    if (!passwordValid) {
      // If a previous lockout window already expired, grant a fresh attempt window.
      const hadExpiredLockout = Boolean(user.locked_until && lockedUntilMs <= nowMs);
      const baseAttempts = hadExpiredLockout ? 0 : Number(user.failed_attempts);
      const nextFailedAttempts = baseAttempts + 1;
      const shouldLock = nextFailedAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;
      const newLockedUntil = shouldLock
        ? new Date(nowMs + ACCOUNT_LOCKOUT_DURATION_MS).toISOString()
        : null;

      await this.usersRepo.updateLoginSecurityState(user.id, nextFailedAttempts, newLockedUntil);

      await this.loginAttemptsRepo.recordAttempt({
        userIdentifier: normalizedUserId,
        success: false,
        failureReason: shouldLock ? 'LOCKOUT_TRIGGERED' : 'INVALID_PASSWORD',
        platform,
      });

      if (shouldLock) {
        await this.auditRepo.record({
          actorUserId: user.id,
          action: 'ACCOUNT_LOCKED',
          entityType: 'user',
          entityId: user.id,
          details: {
            userId: normalizedUserId,
            failedAttempts: nextFailedAttempts,
            lockedUntil: newLockedUntil,
          },
        });

        this.logger.warn('AuthService', 'Account locked after failed login attempts', {
          userId: normalizedUserId,
          failedAttempts: nextFailedAttempts,
        });

        return {
          success: false,
          code: 'ACCOUNT_LOCKED',
          lockedUntil: newLockedUntil ?? undefined,
          remainingAttempts: 0,
          message: 'Too many failed login attempts. This account is locked for 15 minutes.',
        };
      }

      const remainingAttempts = MAX_FAILED_LOGIN_ATTEMPTS - nextFailedAttempts;
      return {
        success: false,
        code: 'INVALID_CREDENTIALS',
        remainingAttempts,
        message: `Invalid User ID or password. ${remainingAttempts} attempt(s) remaining before lockout.`,
      };
    }

    // Successful verification resets failure counter and starts session.
    const nowIso = new Date(nowMs).toISOString();
    await this.usersRepo.updateLoginSecurityState(user.id, 0, null, nowIso);
    await this.loginAttemptsRepo.recordAttempt({
      userIdentifier: normalizedUserId,
      success: true,
      platform,
    });

    const profile = await this.usersRepo.getProfileByUserPk(user.id);
    const displayName = profile?.display_name || user.user_id;

    const session = this.sessionService.startSession({
      userPkId: user.id,
      userId: user.user_id,
      role: user.role,
      displayName,
    });

    await this.auditRepo.record({
      actorUserId: user.id,
      action: 'USER_LOGIN_SUCCEEDED',
      entityType: 'user',
      entityId: user.id,
      details: { userId: user.user_id, platform },
    });

    this.logger.info('AuthService', 'Local user signed in', { userId: user.user_id });

    return {
      success: true,
      session,
    };
  }

  /**
   * Ends the current session and records an audit trail entry when the database is open.
   */
  async logout(reason = 'USER_LOGOUT'): Promise<void> {
    const active = this.sessionService.session();
    this.sessionService.clearSession();

    if (active && this.databaseService.isReady()) {
      await this.auditRepo.record({
        actorUserId: active.userPkId,
        action: reason,
        entityType: 'session',
        entityId: active.sessionId,
        details: { userId: active.userId },
      });
    }

    if (active) {
      this.logger.info('AuthService', 'User signed out', { userId: active.userId, reason });
    }
  }

  /**
   * Rotates the currently authenticated user's password after verifying their current password.
   */
  async changePassword(input: ChangePasswordInput): Promise<ChangePasswordResult> {
    if (!this.databaseService.isReady()) {
      return {
        success: false,
        code: 'DATABASE_NOT_READY',
        message: 'Local database is not open.',
      };
    }

    if (!this.sessionService.checkExpiration()) {
      return {
        success: false,
        code: 'UNAUTHENTICATED',
        message: 'Your session is not active. Please sign in again.',
      };
    }

    const session = this.sessionService.session();
    if (!session) {
      return {
        success: false,
        code: 'UNAUTHENTICATED',
        message: 'Authentication required.',
      };
    }

    const strength = validatePasswordStrength(input.newPassword);
    if (!strength.valid) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: strength.errors[0] ?? 'New password is too weak.',
      };
    }

    if (input.newPassword !== input.confirmNewPassword) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'New password and confirmation do not match.',
      };
    }

    if (input.currentPassword === input.newPassword) {
      return {
        success: false,
        code: 'VALIDATION_ERROR',
        message: 'New password must differ from your current password.',
      };
    }

    const user = await this.usersRepo.findById(session.userPkId);
    if (!user) {
      return {
        success: false,
        code: 'UNAUTHENTICATED',
        message: 'Account record could not be found.',
      };
    }

    const currentValid = await this.passwordHasher.verifyPassword(
      input.currentPassword,
      user.password_hash,
    );
    if (!currentValid) {
      return {
        success: false,
        code: 'INVALID_CREDENTIALS',
        message: 'Current password is incorrect.',
      };
    }

    const { hash, algorithm } = await this.passwordHasher.hashPassword(input.newPassword);
    await this.usersRepo.updatePasswordHash(user.id, hash, algorithm);

    await this.auditRepo.record({
      actorUserId: user.id,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: user.id,
      details: { userId: user.user_id, algorithm },
    });

    this.logger.info('AuthService', 'Password changed', { userId: user.user_id });
    return { success: true };
  }

  private generateId(prefix: string): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return `${prefix}_${globalThis.crypto.randomUUID()}`;
    }
    return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }
}
