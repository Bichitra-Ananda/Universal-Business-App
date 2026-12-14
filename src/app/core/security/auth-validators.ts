import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

export const USER_ID_MIN_LENGTH = 3;
export const USER_ID_MAX_LENGTH = 32;
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const USER_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/;

export interface UserIdValidationResult {
  readonly valid: boolean;
  readonly normalized: string;
  readonly error?: string;
}

export interface PasswordStrengthResult {
  readonly valid: boolean;
  readonly score: 0 | 1 | 2 | 3 | 4;
  readonly label: 'Weak' | 'Fair' | 'Good' | 'Strong';
  readonly errors: readonly string[];
  readonly checks: {
    readonly minLength: boolean;
    readonly hasUpper: boolean;
    readonly hasLower: boolean;
    readonly hasDigit: boolean;
    readonly hasSpecial: boolean;
  };
}

/**
 * Validates and normalizes a User ID for both frontend forms and application services.
 * User IDs are trimmed and normalized to lowercase to prevent visually ambiguous duplicates.
 */
export function validateUserId(rawUserId: string): UserIdValidationResult {
  const normalized = rawUserId.trim().toLowerCase();

  if (!normalized) {
    return { valid: false, normalized, error: 'User ID is required.' };
  }
  if (normalized.length < USER_ID_MIN_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `User ID must be at least ${USER_ID_MIN_LENGTH} characters.`,
    };
  }
  if (normalized.length > USER_ID_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: `User ID must not exceed ${USER_ID_MAX_LENGTH} characters.`,
    };
  }
  if (!USER_ID_PATTERN.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        'User ID must start with a letter or digit and use only letters, digits, ".", "_", or "-".',
    };
  }

  return { valid: true, normalized };
}

/**
 * Evaluates password complexity rules shared by Angular forms and `AuthService`.
 */
export function validatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasDigit: /[0-9]/.test(password),
    hasSpecial: /[^A-Za-z0-9]/.test(password),
  };

  const errors: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Use at least ${PASSWORD_MIN_LENGTH} characters.`);
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    errors.push(`Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`);
  }
  if (!checks.hasUpper) {
    errors.push('Include at least one uppercase letter.');
  }
  if (!checks.hasLower) {
    errors.push('Include at least one lowercase letter.');
  }
  if (!checks.hasDigit) {
    errors.push('Include at least one number.');
  }
  if (!checks.hasSpecial) {
    errors.push('Include at least one special character.');
  }

  const passedCriteriaCount = [
    checks.minLength,
    checks.hasUpper,
    checks.hasLower,
    checks.hasDigit,
    checks.hasSpecial,
  ].filter(Boolean).length;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  let label: 'Weak' | 'Fair' | 'Good' | 'Strong' = 'Weak';

  if (passedCriteriaCount >= 5 && password.length >= 12) {
    score = 4;
    label = 'Strong';
  } else if (passedCriteriaCount >= 5) {
    score = 3;
    label = 'Good';
  } else if (passedCriteriaCount >= 3) {
    score = 2;
    label = 'Fair';
  } else if (password.length > 0) {
    score = 1;
    label = 'Weak';
  }

  return {
    valid: errors.length === 0,
    score,
    label,
    errors,
    checks,
  };
}

/**
 * Angular Reactive Form validator enforcing User ID rules.
 */
export function userIdValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = typeof control.value === 'string' ? control.value : '';
    if (!raw) {
      return null; // Let Validators.required handle empty state cleanly.
    }
    const result = validateUserId(raw);
    return result.valid ? null : { invalidUserId: result.error };
  };
}

/**
 * Angular Reactive Form validator enforcing password strength rules.
 */
export function passwordStrengthValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = typeof control.value === 'string' ? control.value : '';
    if (!raw) {
      return null;
    }
    const result = validatePasswordStrength(raw);
    return result.valid ? null : { weakPassword: result.errors[0] ?? 'Password is too weak.' };
  };
}

/**
 * Cross-field Reactive Form validator confirming password and confirmation controls match.
 */
export function passwordsMatchValidator(
  passwordControlName: string,
  confirmControlName: string,
): ValidatorFn {
  return (group: AbstractControl): ValidationErrors | null => {
    const password = group.get(passwordControlName)?.value;
    const confirm = group.get(confirmControlName)?.value;
    if (!confirm) {
      return null;
    }
    return password === confirm ? null : { passwordMismatch: true };
  };
}
