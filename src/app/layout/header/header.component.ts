import { Component, computed, inject, output } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { SessionService } from '@core/authentication/session.service';
import { DatabaseService } from '@core/database/database.service';
import { ConnectivityService } from '@core/offline/connectivity.service';
import { PwaInstallService } from '@core/offline/pwa-install.service';
import { WebCacheService } from '@core/offline/web-cache.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { LoadingService } from '@core/services/loading.service';
import { NotificationService } from '@core/services/notification.service';
import { ThemeService } from '@core/services/theme.service';
import { environment } from '@env/environment';
import { ButtonComponent } from '@shared/components/button/button.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingIndicatorComponent } from '@shared/components/loading-indicator/loading-indicator.component';

/**
 * Persistent top application bar displaying navigation toggle, live offline/online
 * indicator, database status badge, active user badge, logout action, and theme switcher.
 */
@Component({
  selector: 'uba-header',
  standalone: true,
  imports: [ButtonComponent, IconComponent, LoadingIndicatorComponent],
  template: `
    <header class="uba-header">
      <div class="uba-header__left">
        <button
          type="button"
          class="uba-header__menu-btn"
          aria-label="Open navigation menu"
          (click)="menuClicked.emit()"
        >
          <uba-icon name="menu" [size]="20" />
        </button>

        <span class="uba-header__title">{{ appName }}</span>

        <span
          class="uba-badge"
          [class.uba-badge--success]="connectivity.isOnline()"
          [class.uba-badge--warning]="connectivity.isOffline()"
          title="Host network status (core functionality works offline)"
        >
          {{ connectivity.isOnline() ? 'Online' : 'Offline Mode' }}
        </span>

        <span class="uba-badge" [class]="dbBadgeClass()"> DB: {{ databaseService.status() }} </span>
      </div>

      <div class="uba-header__right">
        @if (loadingService.isLoading()) {
          <uba-loading-indicator mode="inline" size="sm" label="Working..." />
        }

        @if (webCache.updateAvailable()) {
          <uba-button variant="primary" size="sm" (clicked)="webCache.reloadToApplyUpdate()">
            Update Ready
          </uba-button>
        }

        @if (pwaInstall.canInstall()) {
          <uba-button variant="secondary" size="sm" (clicked)="installApp()">
            Install App
          </uba-button>
        }

        @if (sessionService.session(); as activeSession) {
          <span class="uba-badge uba-badge--primary">
            {{ activeSession.displayName }}
          </span>
          <uba-button variant="outline" size="sm" (clicked)="logout()"> Logout </uba-button>
        }

        <uba-button
          variant="outline"
          size="sm"
          [ariaLabel]="themeService.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
          (clicked)="toggleTheme()"
        >
          <uba-icon [name]="themeService.isDark() ? 'sun' : 'moon'" [size]="15" />
          <span>{{ themeService.isDark() ? 'Light' : 'Dark' }}</span>
        </uba-button>
      </div>
    </header>
  `,
  styleUrl: './header.component.scss',
})
export class HeaderComponent {
  private readonly authService = inject(AuthService);
  private readonly preferences = inject(AppPreferencesService);
  private readonly notifications = inject(NotificationService);
  private readonly router = inject(Router);

  protected readonly themeService = inject(ThemeService);
  protected readonly loadingService = inject(LoadingService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly webCache = inject(WebCacheService);
  protected readonly pwaInstall = inject(PwaInstallService);
  protected readonly databaseService = inject(DatabaseService);
  protected readonly sessionService = inject(SessionService);
  protected readonly appName = environment.appName;

  protected readonly dbBadgeClass = computed(() => {
    switch (this.databaseService.status()) {
      case 'ready':
        return 'uba-badge uba-badge--success';
      case 'error':
        return 'uba-badge uba-badge--danger';
      case 'opening':
        return 'uba-badge uba-badge--primary';
      default:
        return 'uba-badge uba-badge--neutral';
    }
  });

  readonly menuClicked = output<void>();

  protected async installApp(): Promise<void> {
    const outcome = await this.pwaInstall.promptInstall();
    if (outcome === 'accepted') {
      this.notifications.success('Application installation started.', 'PWA Install');
    }
  }

  protected async toggleTheme(): Promise<void> {
    const nextTheme = this.themeService.isDark() ? 'light' : 'dark';
    await this.preferences.savePreferences({ theme: nextTheme });
  }

  protected async logout(): Promise<void> {
    await this.authService.logout();
    this.notifications.info('You have been signed out.');
    await this.router.navigate(['/login']);
  }
}
