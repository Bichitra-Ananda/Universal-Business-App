import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { AppError } from '@core/errors/app-error.model';
import {
  passwordStrengthValidator,
  passwordsMatchValidator,
  validatePasswordStrength,
} from '@core/security/auth-validators';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { NotificationService } from '@core/services/notification.service';
import { UserProfileService, UserProfileView } from '@core/services/user-profile.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { InputComponent } from '@shared/components/input/input.component';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';

/**
 * User Profile management screen (Section 9E).
 *
 * Supports viewing account metadata, editing profile fields (`user_profiles`),
 * changing the local Argon2id password, and signing out cleanly.
 */
@Component({
  selector: 'uba-profile-page',
  standalone: true,
  imports: [ReactiveFormsModule, PageLayoutComponent, InputComponent, ButtonComponent, AppDatePipe],
  template: `
    <uba-page-layout
      title="User Profile"
      subtitle="View and update your local account details, business identity, and password."
      [loading]="loading()"
      [errorMessage]="loadError()"
      (retry)="loadProfile()"
    >
      <div page-actions>
        <uba-button variant="danger" size="sm" (clicked)="logout()"> Logout </uba-button>
      </div>

      @if (profile(); as user) {
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Account Summary</h2>
              <p class="uba-card__subtitle">Immutable User ID and local account timestamps.</p>
            </div>
            <span class="uba-badge uba-badge--primary">{{ user.role }}</span>
          </div>

          <dl class="uba-profile__summary">
            <div>
              <dt>User ID</dt>
              <dd>{{ user.userId }}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{{ user.createdAt | ubaDate }}</dd>
            </div>
            <div>
              <dt>Last Updated</dt>
              <dd>{{ user.updatedAt | ubaDate }}</dd>
            </div>
            <div>
              <dt>Last Sign-In</dt>
              <dd>{{ user.lastLoginAt | ubaDate }}</dd>
            </div>
          </dl>
        </section>
      }

      <div class="uba-profile__grid">
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Edit Profile</h2>
              <p class="uba-card__subtitle">Saved locally in <code>user_profiles</code>.</p>
            </div>
          </div>

          <form
            [formGroup]="profileForm"
            (ngSubmit)="saveProfile()"
            class="uba-profile__form"
            novalidate
          >
            <uba-input
              formControlName="displayName"
              label="Display Name"
              placeholder="Your full or display name"
              [required]="true"
              [errorMessage]="profileFieldError('displayName')"
            />

            <uba-input
              formControlName="businessName"
              label="Business Name"
              placeholder="Optional company or store name"
            />

            <uba-input
              formControlName="jobTitle"
              label="Role / Title"
              placeholder="e.g. Owner, Accountant, Manager"
            />

            <uba-input
              formControlName="email"
              type="email"
              label="Email"
              placeholder="name@company.local"
              [errorMessage]="profileFieldError('email')"
            />

            <uba-input
              formControlName="phone"
              label="Phone"
              placeholder="Optional contact number"
            />

            <div class="uba-profile__form-actions">
              <uba-button type="submit" variant="primary" [loading]="savingProfile()">
                Save Profile
              </uba-button>
            </div>
          </form>
        </section>

        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Change Password</h2>
              <p class="uba-card__subtitle">
                Requires your current password and creates a new Argon2id hash.
              </p>
            </div>
          </div>

          @if (passwordErrorBanner()) {
            <div class="uba-profile__alert" role="alert">
              {{ passwordErrorBanner() }}
            </div>
          }

          <form
            [formGroup]="passwordForm"
            (ngSubmit)="changePassword()"
            class="uba-profile__form"
            novalidate
          >
            <uba-input
              formControlName="currentPassword"
              type="password"
              label="Current Password"
              autocomplete="current-password"
              [required]="true"
              [showPasswordToggle]="true"
              [errorMessage]="passwordFieldError('currentPassword')"
            />

            <uba-input
              formControlName="newPassword"
              type="password"
              label="New Password"
              autocomplete="new-password"
              [required]="true"
              [showPasswordToggle]="true"
              [hint]="'Strength: ' + newPasswordStrength().label"
              [errorMessage]="passwordFieldError('newPassword')"
            />

            <uba-input
              formControlName="confirmNewPassword"
              type="password"
              label="Confirm New Password"
              autocomplete="new-password"
              [required]="true"
              [showPasswordToggle]="true"
              [errorMessage]="confirmPasswordError()"
            />

            <div class="uba-profile__form-actions">
              <uba-button type="submit" variant="secondary" [loading]="savingPassword()">
                Update Password
              </uba-button>
            </div>
          </form>
        </section>
      </div>
    </uba-page-layout>
  `,
  styleUrl: './profile.page.scss',
})
export class ProfilePage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly profileService = inject(UserProfileService);
  private readonly authService = inject(AuthService);
  private readonly preferences = inject(AppPreferencesService);
  private readonly confirmDialog = inject(ConfirmationDialogService);
  private readonly notifications = inject(NotificationService);

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly profile = signal<UserProfileView | null>(null);
  protected readonly savingProfile = signal(false);
  protected readonly savingPassword = signal(false);
  protected readonly passwordErrorBanner = signal<string | null>(null);
  private readonly newPasswordValue = signal('');

  protected readonly newPasswordStrength = computed(() =>
    validatePasswordStrength(this.newPasswordValue()),
  );

  protected readonly profileForm = this.fb.nonNullable.group({
    displayName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    businessName: ['', [Validators.maxLength(120)]],
    jobTitle: ['', [Validators.maxLength(80)]],
    email: ['', [Validators.email]],
    phone: ['', [Validators.maxLength(40)]],
  });

  protected readonly passwordForm = this.fb.nonNullable.group(
    {
      currentPassword: ['', [Validators.required]],
      newPassword: ['', [Validators.required, passwordStrengthValidator()]],
      confirmNewPassword: ['', [Validators.required]],
    },
    {
      validators: [passwordsMatchValidator('newPassword', 'confirmNewPassword')],
    },
  );

  constructor() {
    this.passwordForm.controls.newPassword.valueChanges.subscribe((value) => {
      this.newPasswordValue.set(value);
    });
  }

  async ngOnInit(): Promise<void> {
    await this.loadProfile();
  }

  protected async loadProfile(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const data = await this.profileService.loadCurrentProfile();
      this.profile.set(data);
      this.profileForm.setValue({
        displayName: data.displayName,
        businessName: data.businessName,
        jobTitle: data.jobTitle,
        email: data.email,
        phone: data.phone,
      });
    } catch (error) {
      this.loadError.set(error instanceof AppError ? error.userMessage : 'Unable to load profile.');
    } finally {
      this.loading.set(false);
    }
  }

  protected async saveProfile(): Promise<void> {
    this.profileForm.markAllAsTouched();
    if (this.profileForm.invalid) {
      this.notifications.warning('Please correct highlighted profile fields.');
      return;
    }

    this.savingProfile.set(true);
    try {
      const updated = await this.profileService.updateCurrentProfile(
        this.profileForm.getRawValue(),
      );
      this.profile.set(updated);
      this.notifications.success('User profile saved locally.', 'Profile Updated');
    } catch (error) {
      const msg = error instanceof AppError ? error.userMessage : 'Failed to save profile.';
      this.notifications.error(msg, 'Profile Error');
    } finally {
      this.savingProfile.set(false);
    }
  }

  protected async changePassword(): Promise<void> {
    this.passwordForm.markAllAsTouched();
    this.passwordErrorBanner.set(null);
    if (this.passwordForm.invalid) {
      return;
    }

    this.savingPassword.set(true);
    try {
      const result = await this.authService.changePassword(this.passwordForm.getRawValue());
      if (!result.success) {
        this.passwordErrorBanner.set(result.message);
        this.notifications.error(result.message, 'Password Update Failed');
        return;
      }

      this.passwordForm.reset({
        currentPassword: '',
        newPassword: '',
        confirmNewPassword: '',
      });
      this.notifications.success('Password updated securely.', 'Password Changed');
    } finally {
      this.savingPassword.set(false);
    }
  }

  protected async logout(): Promise<void> {
    if (this.preferences.preferences().confirmBeforeLogout) {
      const confirmed = await this.confirmDialog.confirm({
        title: 'Sign Out?',
        message: 'End your current local session and return to the login screen?',
        confirmLabel: 'Logout',
        cancelLabel: 'Stay Signed In',
      });
      if (!confirmed) {
        return;
      }
    }

    await this.authService.logout();
    this.notifications.info('Signed out cleanly.');
    await this.router.navigate(['/login']);
  }

  protected profileFieldError(field: 'displayName' | 'email'): string | null {
    const ctrl = this.profileForm.controls[field];
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return 'Display name is required.';
    }
    if (ctrl.hasError('minlength')) {
      return 'Must be at least 2 characters.';
    }
    if (ctrl.hasError('email')) {
      return 'Enter a valid email address.';
    }
    return 'Invalid value.';
  }

  protected passwordFieldError(field: 'currentPassword' | 'newPassword'): string | null {
    const ctrl = this.passwordForm.controls[field];
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return 'This field is required.';
    }
    const weak = ctrl.getError('weakPassword') as string | undefined;
    return weak ?? 'Invalid password.';
  }

  protected confirmPasswordError(): string | null {
    const ctrl = this.passwordForm.controls.confirmNewPassword;
    if (!ctrl.touched) {
      return null;
    }
    if (ctrl.hasError('required')) {
      return 'Please confirm your new password.';
    }
    if (this.passwordForm.hasError('passwordMismatch')) {
      return 'Passwords do not match.';
    }
    return null;
  }
}
