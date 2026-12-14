import { Component, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { isSafeInternalPath } from '@core/authentication/auth.guards';
import { AuthService } from '@core/authentication/auth.service';
import { NotificationService } from '@core/services/notification.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { InputComponent } from '@shared/components/input/input.component';

/**
 * Local user login screen (Section 9C).
 *
 * Verifies credentials offline against the local SQLite database, enforces
 * lockout policies, supports show/hide password toggle, and navigates to
 * the protected workspace or validated `returnUrl`.
 */
@Component({
  selector: 'uba-login-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, PageLayoutComponent, InputComponent, ButtonComponent],
  template: `
    <uba-page-layout
      title="Sign In"
      subtitle="Authenticate offline using your local Universal Business App account."
    >
      <div class="uba-login-shell">
        <section class="uba-card uba-login-card">
          @if (loginError()) {
            <div class="uba-login-alert" role="alert">
              {{ loginError() }}
            </div>
          }

          <form [formGroup]="form" (ngSubmit)="onSubmit()" class="uba-login-form" novalidate>
            <uba-input
              formControlName="userId"
              label="User ID"
              placeholder="Enter your User ID"
              autocomplete="username"
              [required]="true"
              [errorMessage]="userIdError()"
            />

            <uba-input
              formControlName="password"
              type="password"
              label="Password"
              placeholder="Enter your password"
              autocomplete="current-password"
              [required]="true"
              [showPasswordToggle]="true"
              [errorMessage]="passwordError()"
            />

            <uba-button type="submit" variant="primary" [fullWidth]="true" [loading]="submitting()">
              Sign In
            </uba-button>
          </form>

          <footer class="uba-login-footer">
            <span>Need a local account?</span>
            <a routerLink="/register">Create account</a>
          </footer>
        </section>
      </div>
    </uba-page-layout>
  `,
  styleUrl: './login.page.scss',
})
export class LoginPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly submitting = signal(false);
  protected readonly loginError = signal<string | null>(null);
  private returnUrl = '/dashboard';

  protected readonly form = this.fb.nonNullable.group({
    userId: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  ngOnInit(): void {
    const queryUserId = this.route.snapshot.queryParamMap.get('userId');
    if (queryUserId) {
      this.form.controls.userId.setValue(queryUserId);
    }

    const requestedReturn = this.route.snapshot.queryParamMap.get('returnUrl');
    if (isSafeInternalPath(requestedReturn) && requestedReturn !== '/login') {
      this.returnUrl = requestedReturn;
    }
  }

  protected userIdError(): string | null {
    const ctrl = this.form.controls.userId;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'User ID is required.';
  }

  protected passwordError(): string | null {
    const ctrl = this.form.controls.password;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'Password is required.';
  }

  protected async onSubmit(): Promise<void> {
    this.form.markAllAsTouched();
    this.loginError.set(null);

    if (this.form.invalid) {
      return;
    }

    this.submitting.set(true);
    try {
      const { userId, password } = this.form.getRawValue();
      const result = await this.authService.login({ userId, password });

      if (!result.success) {
        this.loginError.set(result.message);
        this.notifications.error(result.message, 'Sign In Failed');
        return;
      }

      this.notifications.success(`Signed in as ${result.session.displayName}.`, 'Welcome');
      await this.router.navigateByUrl(this.returnUrl);
    } finally {
      this.submitting.set(false);
    }
  }
}
