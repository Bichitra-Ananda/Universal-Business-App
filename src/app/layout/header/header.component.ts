import { Component, computed, inject, output } from '@angular/core';
import { DatabaseService } from '@core/database/database.service';
import { ConnectivityService } from '@core/offline/connectivity.service';
import { LoadingService } from '@core/services/loading.service';
import { ThemeService } from '@core/services/theme.service';
import { environment } from '@env/environment';
import { ButtonComponent } from '@shared/components/button/button.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingIndicatorComponent } from '@shared/components/loading-indicator/loading-indicator.component';

/**
 * Persistent top application bar displaying navigation toggle, live offline/online
 * indicator, database status badge, global loading indicator, and theme switcher.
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

        <uba-button
          variant="outline"
          size="sm"
          [ariaLabel]="themeService.isDark() ? 'Switch to light theme' : 'Switch to dark theme'"
          (clicked)="themeService.toggleTheme()"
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
  protected readonly themeService = inject(ThemeService);
  protected readonly loadingService = inject(LoadingService);
  protected readonly connectivity = inject(ConnectivityService);
  protected readonly databaseService = inject(DatabaseService);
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
}
