import { Component, inject, output } from '@angular/core';
import { LoadingService } from '@core/services/loading.service';
import { ThemeService } from '@core/services/theme.service';
import { environment } from '@env/environment';
import { ButtonComponent } from '@shared/components/button/button.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { LoadingIndicatorComponent } from '@shared/components/loading-indicator/loading-indicator.component';

/**
 * Persistent top application bar containing mobile menu toggle, workspace status,
 * global loading indicator, and theme switcher.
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
        <span class="uba-badge uba-badge--neutral">Foundation</span>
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
  protected readonly appName = environment.appName;

  readonly menuClicked = output<void>();
}
