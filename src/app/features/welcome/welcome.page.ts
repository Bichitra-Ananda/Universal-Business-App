import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SessionService } from '@core/authentication/session.service';
import { DatabaseService } from '@core/database/database.service';
import { UsersRepository } from '@core/database/repositories/users.repository';
import { AppError } from '@core/errors/app-error.model';
import { ConnectivityService } from '@core/offline/connectivity.service';
import { PlatformService } from '@core/platform/platform.service';
import { NotificationService } from '@core/services/notification.service';
import { environment } from '@env/environment';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { IconComponent } from '@shared/components/icon/icon.component';

/**
 * Welcome & local database bootstrap screen (Section 9A).
 *
 * Allows the user to create a new local database or open an existing one,
 * inspect database health/status and application version, and navigate to
 * Registration or Login once the database is ready.
 */
@Component({
  selector: 'uba-welcome-page',
  standalone: true,
  imports: [PageLayoutComponent, ButtonComponent, IconComponent],
  template: `
    <uba-page-layout
      title="Welcome"
      subtitle="Initialize or open your local offline-first database to begin."
    >
      <div class="uba-welcome__hero uba-card">
        <div class="uba-welcome__identity">
          <div class="uba-welcome__logo" aria-hidden="true">UB</div>
          <div>
            <h2 class="uba-welcome__app-name">{{ appName }}</h2>
            <p class="uba-welcome__meta">
              Version <strong>v{{ appVersion }}</strong> · Platform:
              <strong>{{ platform.platform() }}</strong> · Network:
              <strong>{{ connectivity.status() }}</strong>
            </p>
          </div>
        </div>

        <span
          class="uba-badge"
          [class]="databaseService.isReady() ? 'uba-badge--success' : 'uba-badge--neutral'"
        >
          Database: {{ databaseService.status() }}
        </span>
      </div>

      <div class="uba-welcome__grid">
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h3 class="uba-card__title">Local Database</h3>
              <p class="uba-card__subtitle">
                @if (
                  databaseService.isReady() &&
                  databaseService.startupOutcome() === 'opened_existing'
                ) {
                  Existing local database reopened automatically — all saved data preserved (no new
                  database was created).
                } @else if (
                  databaseService.isReady() && databaseService.startupOutcome() === 'created_new'
                ) {
                  Initial local database was set up automatically for offline storage.
                } @else if (databaseService.databaseExists()) {
                  An existing local database was detected on this device.
                } @else {
                  No local database was found yet. Create one to get started offline.
                }
              </p>
            </div>
            <uba-icon name="database" [size]="20" />
          </div>

          <div class="uba-welcome__actions">
            <uba-button
              variant="primary"
              [loading]="busyAction() === 'create'"
              [disabled]="
                busyAction() !== null ||
                databaseService.databaseExists() ||
                databaseService.isReady()
              "
              (clicked)="createDatabase()"
            >
              Create Database
            </uba-button>

            <uba-button
              variant="secondary"
              [loading]="busyAction() === 'open'"
              [disabled]="
                busyAction() !== null ||
                !databaseService.databaseExists() ||
                databaseService.isReady()
              "
              (clicked)="openDatabase()"
            >
              Open Database
            </uba-button>
          </div>

          @if (errorMessage()) {
            <p class="uba-welcome__error" role="alert">{{ errorMessage() }}</p>
          }

          @if (databaseService.healthReport(); as report) {
            <dl class="uba-welcome__details">
              <div>
                <dt>Storage Adapter</dt>
                <dd>{{ report.adapterName }}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{{ report.location }}</dd>
              </div>
              <div>
                <dt>Schema Version</dt>
                <dd>v{{ report.schemaVersion }}</dd>
              </div>
              <div>
                <dt>Database ID</dt>
                <dd>{{ report.databaseUuid || '—' }}</dd>
              </div>
              <div>
                <dt>Registered Accounts</dt>
                <dd>{{ registeredUserCount() }}</dd>
              </div>
            </dl>
          }
        </section>

        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h3 class="uba-card__title">Account Access</h3>
              <p class="uba-card__subtitle">
                @if (sessionService.isAuthenticated()) {
                  Signed in as {{ sessionService.currentUserId() }}.
                } @else if (databaseService.isReady()) {
                  Database is ready. Sign in or register a local account.
                } @else {
                  Create or open the local database first to enable registration and sign-in.
                }
              </p>
            </div>
            <uba-icon name="users" [size]="20" />
          </div>

          <div class="uba-welcome__actions">
            @if (sessionService.isAuthenticated()) {
              <uba-button variant="primary" (clicked)="goTo('/dashboard')">
                Open Dashboard
              </uba-button>
            } @else {
              <uba-button
                variant="primary"
                [disabled]="!databaseService.isReady()"
                (clicked)="goTo('/login')"
              >
                Go to Login
              </uba-button>

              <uba-button
                variant="outline"
                [disabled]="!databaseService.isReady()"
                (clicked)="goTo('/register')"
              >
                Register Account
              </uba-button>
            }
          </div>
        </section>
      </div>
    </uba-page-layout>
  `,
  styleUrl: './welcome.page.scss',
})
export class WelcomePage implements OnInit {
  private readonly router = inject(Router);
  private readonly usersRepo = inject(UsersRepository);
  private readonly notifications = inject(NotificationService);
  protected readonly databaseService = inject(DatabaseService);
  protected readonly sessionService = inject(SessionService);
  protected readonly platform = inject(PlatformService);
  protected readonly connectivity = inject(ConnectivityService);

  protected readonly appName = environment.appName;
  protected readonly appVersion = environment.appVersion;
  protected readonly busyAction = signal<'create' | 'open' | null>(null);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly registeredUserCount = signal<number>(0);

  async ngOnInit(): Promise<void> {
    await this.databaseService.checkDatabaseExists();
    if (this.databaseService.isReady()) {
      await this.refreshUserCount();
    }
  }

  protected async createDatabase(): Promise<void> {
    this.busyAction.set('create');
    this.errorMessage.set(null);

    try {
      const report = await this.databaseService.createDatabase();
      await this.refreshUserCount();
      this.notifications.success(
        `Local database initialized (schema v${report.schemaVersion}).`,
        'Database Created',
      );
    } catch (error) {
      const msg = error instanceof AppError ? error.userMessage : 'Could not create database.';
      this.errorMessage.set(msg);
      this.notifications.error(msg, 'Database Error');
    } finally {
      this.busyAction.set(null);
    }
  }

  protected async openDatabase(): Promise<void> {
    this.busyAction.set('open');
    this.errorMessage.set(null);

    try {
      const report = await this.databaseService.openDatabase();
      await this.refreshUserCount();
      this.notifications.success(
        `Local database opened (schema v${report.schemaVersion}).`,
        'Database Ready',
      );
    } catch (error) {
      const msg = error instanceof AppError ? error.userMessage : 'Could not open database.';
      this.errorMessage.set(msg);
      this.notifications.error(msg, 'Database Error');
    } finally {
      this.busyAction.set(null);
    }
  }

  protected goTo(path: string): void {
    void this.router.navigateByUrl(path);
  }

  private async refreshUserCount(): Promise<void> {
    try {
      const count = await this.usersRepo.countUsers();
      this.registeredUserCount.set(count);
    } catch {
      this.registeredUserCount.set(0);
    }
  }
}
