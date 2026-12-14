import { Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import {
  passwordStrengthValidator,
  passwordsMatchValidator,
  userIdValidator,
  validatePasswordStrength,
} from '@core/security/auth-validators';
import { NotificationService } from '@core/services/notification.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { InputComponent } from '@shared/components/input/input.component';

/**
 * Local user account registration screen (Section 9B).
 *
 * Features User ID validation, live password strength feedback, password confirmation
 * matching, duplicate detection, and Argon2id hashing via `AuthService`.
 */
@Component({
  selector: 'uba-registration-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, PageLayoutComponent, InputComponent, ButtonComponent],
  template: `
    <uba-page-layout
      title="Create Local Account"
      subtitle="Register an offline user account stored securely in your local SQLite database."
    >
      <div class="uba-auth-shell">
        <section class="uba-card uba-auth-card">
          @if (formError()) {
            <div class="uba-auth-alert uba-auth-alert--error" role="alert">
              {{ formError() }}
            </div>
          }

          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="uba-auth-form" novalidate>
            <uba-input
              formControlName="userId"
              label="User ID"
              placeholder="e.g. john.doe"
              hint="3–32 characters; letters, numbers, '.', '_', or '-'."
              autocomplete="username"
              [required]="true"
              [errorMessage]="userIdError()"
            />

            <uba-input
              formControlName="password"
              type="password"
              label="Password"
              placeholder="Enter a strong password"
              autocomplete="new-password"
              [required]="true"
              [showPasswordToggle]="true"
              [errorMessage]="passwordError()"
            />

            <div class="uba-strength" aria-live="polite">
              <div class="uba-strength__header">
                <span>Password strength</span>
                <strong>{{ passwordStrength().label }}</strong>
              </div>
              <div class="uba-strength__bars" aria-hidden="true">
                @for (step of [1, 2, 3, 4]; track step) {
                  <span
                    class="uba-strength__bar"
                    [class.uba-strength__bar--active]="passwordStrength().score >= step"
                  ></span>
                }
              </div>
              <ul class="uba-strength__rules">
                <li [class.met]="passwordStrength().checks.minLength">At least 8 characters</li>
                <li [class.met]="passwordStrength().checks.hasUpper">Uppercase letter (A–Z)</li>
                <li [class.met]="passwordStrength().checks.hasLower">Lowercase letter (a–z)</li>
                <li [class.met]="passwordStrength().checks.hasDigit">Digit (0–9)</li>
                <li [class.met]="passwordStrength().checks.hasSpecial">
                  Special character (!&#64;#...)
                </li>
              </ul>
            </div>

            <uba-input
              formControlName="confirmPassword"
              type="password"
              label="Confirm Password"
              placeholder="Re-enter your password"
              autocomplete="new-password"
              [required]="true"
              [showPasswordToggle]="true"
              [errorMessage]="confirmPasswordError()"
            />

            <div class="uba-auth-actions">
              <uba-button
                type="submit"
                variant="primary"
                [fullWidth]="true"
                [loading]="submitting()"
              >
                Create Account
              </uba-button>
            </div>
          </form>

          <footer class="uba-auth-footer">
            <span>Already have a local account?</span>
            <a routerLink="/login">Sign in</a>
          </footer>
        </section>
      </div>
    </uba-page-layout>
  `,
  styleUrl: './registration.page.scss',
})
export class RegistrationPage {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  protected readonly submitting = signal(false);
  protected readonly formError = signal<string | null>(null);
  private readonly passwordValue = signal('');

  protected readonly form = this.fb.nonNullable.group(
    {
      userId: ['', [Validators.required, userIdValidator()]],
      password: ['', [Validators.required, passwordStrengthValidator()]],
      confirmPassword: ['', [Validators.required]],
    },
    {
      validators: [passwordsMatchValidator('password', 'confirmPassword')],
    },
  );

  protected readonly passwordStrength = computed(() =>
    validatePasswordStrength(this.passwordValue()),
  );

  constructor() {
    this.form.controls.password.valueChanges.subscribe((value) => {
      this.passwordValue.set(value);
    });
  }

  protected userIdError(): string | null {
    const ctrl = this.form.controls.userId;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return 'User ID is required.';
    }
    const custom = ctrl.getError('invalidUserId') as string | undefined;
    return custom ?? 'Invalid User ID.';
  }

  protected passwordError(): string | null {
    const ctrl = this.form.controls.password;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return 'Password is required.';
    }
    const weak = ctrl.getError('weakPassword') as string | undefined;
    return weak ?? 'Password does not meet complexity requirements.';
  }

  protected confirmPasswordError(): string | null {
    const ctrl = this.form.controls.confirmPassword;
    if (!ctrl.touched) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return 'Please confirm your password.';
    }
    if (this.form.hasError('passwordMismatch')) {
      return 'Passwords do not match.';
    }
    return null;
  }

  protected async onSubmit(): Promise<void> {
    this.form.markAllAsTouched();
    this.formError.set(null);

    if (this.form.invalid) {
      this.notifications.warning('Please fix the highlighted registration errors.');
      return;
    }

    this.submitting.set(true);
    try {
      const { userId, password, confirmPassword } = this.form.getRawValue();
      const result = await this.authService.register({
        userId,
        password,
        confirmPassword,
      });

      if (!result.success) {
        this.formError.set(result.message);
        this.notifications.error(result.message, 'Registration Failed');
        return;
      }

      this.notifications.success(
        `Account "${result.user.userId}" created. You can now sign in.`,
        'Registration Complete',
      );
      await this.router.navigate(['/login'], {
        queryParams: { userId: result.user.userId },
      });
    } finally {
      this.submitting.set(false);
    }
  }
}
