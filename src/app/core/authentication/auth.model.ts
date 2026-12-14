/**
 * Error codes returned safely by authentication and registration operations.
 */
export type AuthErrorCode =
  | 'DATABASE_NOT_READY'
  | 'VALIDATION_ERROR'
  | 'DUPLICATE_USER'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'ACCOUNT_DISABLED'
  | 'UNAUTHENTICATED';

/**
 * In-memory authenticated session state (never persisted to localStorage).
 */
export interface AuthSession {
  readonly sessionId: string;
  readonly userPkId: string;
  readonly userId: string;
  readonly role: string;
  readonly displayName: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly lastActivityAt: string;
}

/**
 * Registration payload validated at both UI and application-service layers.
 */
export interface RegisterAccountInput {
  readonly userId: string;
  readonly password: string;
  readonly confirmPassword: string;
  readonly displayName?: string;
}

export interface SafeUserSummary {
  readonly id: string;
  readonly userId: string;
  readonly role: string;
  readonly displayName: string;
}

export type RegisterAccountResult =
  | {
      readonly success: true;
      readonly user: SafeUserSummary;
    }
  | {
      readonly success: false;
      readonly code: AuthErrorCode;
      readonly message: string;
    };

/**
 * Login credential payload.
 */
export interface LoginInput {
  readonly userId: string;
  readonly password: string;
}

export type LoginResult =
  | {
      readonly success: true;
      readonly session: AuthSession;
    }
  | {
      readonly success: false;
      readonly code: AuthErrorCode;
      readonly message: string;
      readonly remainingAttempts?: number;
      readonly lockedUntil?: string;
    };

export interface ChangePasswordInput {
  readonly currentPassword: string;
  readonly newPassword: string;
  readonly confirmNewPassword: string;
}

export type ChangePasswordResult =
  | { readonly success: true }
  | { readonly success: false; readonly code: AuthErrorCode; readonly message: string };
