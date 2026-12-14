import { Injectable, InjectionToken, OnDestroy, computed, inject, signal } from '@angular/core';
import { LoggerService } from '../logging/logger.service';
import { AuthSession } from './auth.model';

/**
 * Configurable session timeout policy.
 */
export interface SessionPolicyConfig {
  /** Idle inactivity duration before automatic session expiration (ms). */
  readonly idleTimeoutMs: number;
  /** Maximum total lifetime of a single session regardless of activity (ms). */
  readonly absoluteTimeoutMs: number;
}

export const DEFAULT_SESSION_POLICY: SessionPolicyConfig = {
  idleTimeoutMs: 30 * 60 * 1000,
  absoluteTimeoutMs: 8 * 60 * 60 * 1000,
};

export const SESSION_POLICY_CONFIG = new InjectionToken<SessionPolicyConfig>(
  'SESSION_POLICY_CONFIG',
);

/**
 * Manages the active authenticated user session strictly in memory.
 *
 * Security:
 * - Never writes session identifiers, secret keys, or credentials to `localStorage`.
 * - Enforces both idle inactivity timeout and absolute session lifetime.
 */
@Injectable({ providedIn: 'root' })
export class SessionService implements OnDestroy {
  private readonly logger = inject(LoggerService);
  private readonly policy: SessionPolicyConfig =
    inject(SESSION_POLICY_CONFIG, { optional: true }) ?? DEFAULT_SESSION_POLICY;

  private readonly sessionSignal = signal<AuthSession | null>(null);
  private readonly lastExpiredNoticeSignal = signal<string | null>(null);
  private expiryTimer: ReturnType<typeof setTimeout> | null = null;

  /** Active session snapshot or `null` when unauthenticated. */
  readonly session = this.sessionSignal.asReadonly();

  /** True when a non-expired session is active. */
  readonly isAuthenticated = computed(() => {
    const current = this.sessionSignal();
    return current !== null && !this.isSessionExpired(current, Date.now());
  });

  /** Convenience signal returning the signed-in User ID or `null`. */
  readonly currentUserId = computed(() => this.sessionSignal()?.userId ?? null);

  /** Optional message explaining the most recent automatic session expiration. */
  readonly lastExpiredReason = this.lastExpiredNoticeSignal.asReadonly();

  /**
   * Starts a new authenticated session in memory and schedules automatic expiration.
   */
  startSession(params: {
    readonly userPkId: string;
    readonly userId: string;
    readonly role: string;
    readonly displayName: string;
  }): AuthSession {
    this.clearTimer();
    this.lastExpiredNoticeSignal.set(null);

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const session: AuthSession = {
      sessionId: this.generateSessionId(),
      userPkId: params.userPkId,
      userId: params.userId,
      role: params.role,
      displayName: params.displayName,
      issuedAt: nowIso,
      expiresAt: new Date(nowMs + this.policy.absoluteTimeoutMs).toISOString(),
      lastActivityAt: nowIso,
    };

    this.sessionSignal.set(session);
    this.scheduleExpiryCheck(session);
    return session;
  }

  /**
   * Updates `lastActivityAt` when the user interacts with protected routes/actions.
   * Clears the session instead if it has already expired.
   */
  touchActivity(): boolean {
    const current = this.sessionSignal();
    if (!current) {
      return false;
    }

    const nowMs = Date.now();
    if (this.isSessionExpired(current, nowMs)) {
      this.expireSession('Your session expired due to inactivity or timeout.');
      return false;
    }

    const updated: AuthSession = {
      ...current,
      lastActivityAt: new Date(nowMs).toISOString(),
    };
    this.sessionSignal.set(updated);
    this.scheduleExpiryCheck(updated);
    return true;
  }

  /**
   * Checks whether the current session is valid and not expired, clearing it if expired.
   */
  checkExpiration(): boolean {
    const current = this.sessionSignal();
    if (!current) {
      return false;
    }
    if (this.isSessionExpired(current, Date.now())) {
      this.expireSession('Your session has expired. Please sign in again.');
      return false;
    }
    return true;
  }

  /**
   * Updates cached display name in the active session after a profile edit.
   */
  updateDisplayName(displayName: string): void {
    this.sessionSignal.update((current) => (current ? { ...current, displayName } : null));
  }

  /**
   * Clears the active session immediately (logout or database close).
   */
  clearSession(): void {
    this.clearTimer();
    this.sessionSignal.set(null);
  }

  /**
   * Clears the transient session-expired notice once displayed to the user.
   */
  clearExpiredReason(): void {
    this.lastExpiredNoticeSignal.set(null);
  }

  ngOnDestroy(): void {
    this.clearTimer();
  }

  private expireSession(reason: string): void {
    const expiredUserId = this.sessionSignal()?.userId;
    this.clearTimer();
    this.sessionSignal.set(null);
    this.lastExpiredNoticeSignal.set(reason);
    this.logger.warn('SessionService', 'Session expired', { userId: expiredUserId });
  }

  private isSessionExpired(session: AuthSession, nowMs: number): boolean {
    const absoluteExpiryMs = Date.parse(session.expiresAt);
    const lastActivityMs = Date.parse(session.lastActivityAt);
    const idleExpiryMs = lastActivityMs + this.policy.idleTimeoutMs;
    return nowMs >= absoluteExpiryMs || nowMs >= idleExpiryMs;
  }

  private scheduleExpiryCheck(session: AuthSession): void {
    this.clearTimer();
    const nowMs = Date.now();
    const absoluteRemaining = Date.parse(session.expiresAt) - nowMs;
    const idleRemaining = Date.parse(session.lastActivityAt) + this.policy.idleTimeoutMs - nowMs;
    const nextCheckMs = Math.max(50, Math.min(absoluteRemaining, idleRemaining));

    this.expiryTimer = setTimeout(() => {
      this.checkExpiration();
    }, nextCheckMs);
  }

  private clearTimer(): void {
    if (this.expiryTimer !== null) {
      clearTimeout(this.expiryTimer);
      this.expiryTimer = null;
    }
  }

  private generateSessionId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    return `sess-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}
