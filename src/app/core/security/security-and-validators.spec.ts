import { FormControl, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import {
  passwordStrengthValidator,
  passwordsMatchValidator,
  userIdValidator,
  validatePasswordStrength,
  validateUserId,
} from './auth-validators';
import { ARGON2_COST_CONFIG, PasswordHasherService } from './password-hasher.service';

describe('Security validators & Argon2id PasswordHasherService', () => {
  it('validateUserId normalizes case/whitespace and enforces length and character rules', () => {
    expect(validateUserId('  Alice.01  ')).toEqual({ valid: true, normalized: 'alice.01' });
    expect(validateUserId('ab').valid).toBe(false);
    expect(validateUserId('.badstart').valid).toBe(false);
    expect(validateUserId('bad space').valid).toBe(false);
  });

  it('validatePasswordStrength enforces complexity rules and computes strength labels', () => {
    const weak = validatePasswordStrength('abc');
    expect(weak.valid).toBe(false);
    expect(weak.label).toBe('Weak');

    const good = validatePasswordStrength('Secure1!');
    expect(good.valid).toBe(true);
    expect(good.label).toBe('Good');

    const strong = validatePasswordStrength('VerySecure#2026!');
    expect(strong.valid).toBe(true);
    expect(strong.label).toBe('Strong');
  });

  it('Reactive Form validators integrate User ID, password strength, and confirmation matching', () => {
    const group = new FormGroup(
      {
        userId: new FormControl('x', [userIdValidator()]),
        password: new FormControl('weak', [passwordStrengthValidator()]),
        confirmPassword: new FormControl('different'),
      },
      { validators: [passwordsMatchValidator('password', 'confirmPassword')] },
    );

    expect(group.controls.userId.hasError('invalidUserId')).toBe(true);
    expect(group.controls.password.hasError('weakPassword')).toBe(true);
    expect(group.hasError('passwordMismatch')).toBe(true);

    group.setValue({
      userId: 'manager_1',
      password: 'ValidPass#2026',
      confirmPassword: 'ValidPass#2026',
    });

    expect(group.valid).toBe(true);
  });

  it('PasswordHasherService hashes with Argon2id + unique salts and verifies accurately', async () => {
    TestBed.configureTestingModule({
      providers: [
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
    const hasher = TestBed.inject(PasswordHasherService);

    const first = await hasher.hashPassword('MySecret#123');
    const second = await hasher.hashPassword('MySecret#123');

    expect(first.algorithm).toBe('argon2id');
    expect(first.hash.startsWith('$argon2id$')).toBe(true);
    expect(first.hash).not.toBe(second.hash); // Unique random salts

    await expect(hasher.verifyPassword('MySecret#123', first.hash)).resolves.toBe(true);
    await expect(hasher.verifyPassword('WrongPass#123', first.hash)).resolves.toBe(false);
    await expect(hasher.verifyPassword('MySecret#123', 'not-an-argon2-hash')).resolves.toBe(false);
  });
});
