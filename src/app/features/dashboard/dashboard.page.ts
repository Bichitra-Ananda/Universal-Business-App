import { Component, OnInit, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SessionService } from '@core/authentication/session.service';
import { DatabaseService } from '@core/database/database.service';
import {
  AuditLogRecord,
  AuditLogRepository,
} from '@core/database/repositories/audit-log.repository';
import { BusinessModuleRegistryService } from '@core/modules/business-module-registry.service';
import { ConnectivityService } from '@core/offline/connectivity.service';
import { WebCacheService } from '@core/offline/web-cache.service';
import { PlatformService } from '@core/platform/platform.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { NotificationService } from '@core/services/notification.service';
import { UserProfileService, UserProfileView } from '@core/services/user-profile.service';
import { environment } from '@env/environment';
import { ExpensesService } from '@features/expenses/services/expenses.service';
import { TodoService } from '@features/todos/services/todo.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { TableColumn, TableComponent } from '@shared/components/table/table.component';
import { AppCurrencyPipe } from '@shared/pipes/app-currency.pipe';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { FileSizePipe } from '@shared/pipes/file-size.pipe';

/**
 * Primary authenticated Dashboard screen (Section 9D).
 *
 * Displays live user profile summary, application and platform status,
 * local database health, offline/online status, formatted current date,
 * quick access to Settings/Profile/Database Management, and recent audit activity.
 */
@Component({
  selector: 'uba-dashboard-page',
  standalone: true,
  imports: [
    PageLayoutComponent,
    ButtonComponent,
    TableComponent,
    AppDatePipe,
    AppCurrencyPipe,
    FileSizePipe,
  ],
  template: `
    <uba-page-layout
      title="Dashboard"
      subtitle="Offline-first workspace status, account overview, and recent local activity."
      [loading]="loading()"
      [errorMessage]="loadError()"
      (retry)="loadDashboardData()"
    >
      <div page-actions class="uba-dash__actions">
        <uba-button variant="outline" size="sm" (clicked)="goTo('/todos')">
          To-Do Manager
        </uba-button>
        <uba-button variant="outline" size="sm" (clicked)="goTo('/expenses')">
          Expenses
        </uba-button>
        <uba-button variant="outline" size="sm" (clicked)="goTo('/settings')">
          Settings
        </uba-button>
        <uba-button variant="outline" size="sm" (clicked)="goTo('/database-management')">
          Database
        </uba-button>
        <uba-button variant="primary" size="sm" (clicked)="goTo('/profile')">
          User Profile
        </uba-button>
      </div>

      <div class="uba-dash__kpi-grid">
        <article class="uba-card uba-dash__kpi">
          <span class="uba-dash__kpi-label">Signed-In User</span>
          <strong class="uba-dash__kpi-value">
            {{ profile()?.displayName || sessionService.session()?.displayName || '—' }}
          </strong>
          <span class="uba-dash__kpi-meta">
            ID: {{ sessionService.currentUserId() }} · Role:
            {{ sessionService.session()?.role }}
          </span>
        </article>

        <article class="uba-card uba-dash__kpi">
          <span class="uba-dash__kpi-label">Local Database</span>
          <strong class="uba-dash__kpi-value">
            {{ databaseService.status() }}
          </strong>
          <span class="uba-dash__kpi-meta">
            @if (databaseService.healthReport(); as health) {
              Schema v{{ health.schemaVersion }} · {{ health.sizeBytes | ubaFileSize }}
            } @else {
              Not validated
            }
          </span>
        </article>

        <article class="uba-card uba-dash__kpi">
          <span class="uba-dash__kpi-label">Connectivity &amp; Cache</span>
          <strong class="uba-dash__kpi-value">
            {{ connectivity.isOnline() ? 'Online' : 'Offline Mode' }}
          </strong>
          <span class="uba-dash__kpi-meta">
            Runtime: {{ platform.platform() }} · Cache: {{ webCache.status() }}
          </span>
        </article>

        <article class="uba-card uba-dash__kpi">
          <span class="uba-dash__kpi-label">Current Date &amp; Format</span>
          <strong class="uba-dash__kpi-value">{{ today | ubaDate }}</strong>
          <span class="uba-dash__kpi-meta">
            Currency sample: {{ 1250.5 | ubaCurrency }} · v{{ appVersion }}
          </span>
        </article>

        <article class="uba-card uba-dash__kpi">
          <span class="uba-dash__kpi-label">Open To-Dos</span>
          <strong class="uba-dash__kpi-value">
            {{ todoService.summary().pending + todoService.summary().inProgress }}
          </strong>
          <span class="uba-dash__kpi-meta">
            {{ todoService.summary().completed }} completed ·
            {{ todoService.summary().overdue }} overdue
          </span>
        </article>

        <article class="uba-card uba-dash__kpi">
          <span class="uba-dash__kpi-label">This Month Expenses</span>
          <strong class="uba-dash__kpi-value">
            {{ expensesService.summary().thisMonthAmount | ubaCurrency }}
          </strong>
          <span class="uba-dash__kpi-meta">
            {{ expensesService.summary().transactionCount }} transactions · All-time
            {{ expensesService.summary().totalAmount | ubaCurrency }}
          </span>
        </article>
      </div>

      <div class="uba-dash__split">
        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Application &amp; Preferences Summary</h2>
              <p class="uba-card__subtitle">
                {{ appName }} v{{ appVersion }} running with local SQLite persistence.
              </p>
            </div>
            <uba-button variant="outline" size="sm" (clicked)="goTo('/settings')">
              Configure
            </uba-button>
          </div>

          <dl class="uba-dash__dl">
            <div>
              <dt>Theme</dt>
              <dd>{{ preferences.preferences().theme }}</dd>
            </div>
            <div>
              <dt>Date Format</dt>
              <dd>{{ preferences.preferences().dateFormat }}</dd>
            </div>
            <div>
              <dt>Currency</dt>
              <dd>{{ preferences.preferences().currencyCode }}</dd>
            </div>
            <div>
              <dt>Active Notifications</dt>
              <dd>{{ notifications.notifications().length }}</dd>
            </div>
          </dl>
        </section>

        <section class="uba-card">
          <div class="uba-card__header">
            <div>
              <h2 class="uba-card__title">Extensible Business Modules</h2>
              <p class="uba-card__subtitle">
                Modular architecture ready for Billing, Sales, Inventory, Customers, and Reports.
              </p>
            </div>
            <span class="uba-badge uba-badge--neutral">
              {{ moduleRegistry.moduleCount() }} active
            </span>
          </div>

          @if (moduleRegistry.modules().length === 0) {
            <p class="uba-dash__empty-modules">
              Core foundation active. Future business modules will register their routes,
              migrations, repositories, and navigation entries cleanly via
              <code>BUSINESS_MODULES</code> and <code>DATABASE_MIGRATIONS</code>.
            </p>
          } @else {
            <ul class="uba-dash__module-list">
              @for (mod of moduleRegistry.modules(); track mod.id) {
                <li>
                  <strong>{{ mod.name }}</strong> (v{{ mod.version }}) — {{ mod.description }}
                </li>
              }
            </ul>
          }
        </section>
      </div>

      <section class="uba-card">
        <div class="uba-card__header">
          <div>
            <h2 class="uba-card__title">Recent Local Audit Activity</h2>
            <p class="uba-card__subtitle">
              Security and system lifecycle events recorded in <code>audit_logs</code>.
            </p>
          </div>
          <uba-button variant="outline" size="sm" (clicked)="loadDashboardData()">
            Refresh
          </uba-button>
        </div>

        <uba-table
          [columns]="auditColumns"
          [rows]="recentAuditLogs()"
          [trackByFn]="trackAuditRow"
          emptyTitle="No audit events recorded yet"
          emptyDescription="Account and database operations will appear here."
        />
      </section>
    </uba-page-layout>
  `,
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage implements OnInit {
  private readonly router = inject(Router);
  private readonly profileService = inject(UserProfileService);
  private readonly auditRepo = inject(AuditLogRepository);

  protected readonly sessionService = inject(SessionService);
  protected readonly databaseService = inject(DatabaseService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly webCache = inject(WebCacheService);
  protected readonly platform = inject(PlatformService);
  protected readonly preferences = inject(AppPreferencesService);
  protected readonly notifications = inject(NotificationService);
  protected readonly moduleRegistry = inject(BusinessModuleRegistryService);
  protected readonly todoService = inject(TodoService);
  protected readonly expensesService = inject(ExpensesService);

  protected readonly appName = environment.appName;
  protected readonly appVersion = environment.appVersion;
  protected readonly today = new Date();

  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly profile = signal<UserProfileView | null>(null);
  protected readonly recentAuditLogs = signal<readonly AuditLogRecord[]>([]);

  protected readonly auditColumns: readonly TableColumn<AuditLogRecord>[] = [
    { key: 'id', header: '#', width: '64px', sortable: true },
    { key: 'action', header: 'Action', sortable: true },
    { key: 'entity_type', header: 'Entity', width: '140px', sortable: true },
    {
      key: 'created_at',
      header: 'Date',
      width: '140px',
      sortable: true,
      valueGetter: (row) => this.preferences.formatDate(row.created_at),
    },
    {
      key: 'created_at_raw',
      header: 'Timestamp (UTC)',
      width: '210px',
      valueGetter: (r) => r.created_at,
    },
  ];

  protected readonly trackAuditRow = (row: AuditLogRecord): number => row.id;

  async ngOnInit(): Promise<void> {
    await this.loadDashboardData();
  }

  async loadDashboardData(): Promise<void> {
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const [profile, logs] = await Promise.all([
        this.profileService.loadCurrentProfile(),
        this.auditRepo.listRecent(15),
        this.todoService.loadTodos(),
        this.expensesService.loadExpenses(),
      ]);
      this.profile.set(profile);
      this.recentAuditLogs.set(logs);
    } catch (error) {
      this.loadError.set(error instanceof Error ? error.message : 'Failed to load dashboard data.');
    } finally {
      this.loading.set(false);
    }
  }

  protected goTo(path: string): void {
    void this.router.navigateByUrl(path);
  }
}
