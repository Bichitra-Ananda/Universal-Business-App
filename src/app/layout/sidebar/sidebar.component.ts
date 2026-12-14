import { Component, inject, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NavigationService } from '@core/navigation/navigation.service';
import { environment } from '@env/environment';
import { IconComponent } from '@shared/components/icon/icon.component';

/**
 * Responsive navigation sidebar.
 *
 * - Desktop (>= 960px): persistent collapsible navigation rail.
 * - Mobile/tablet (< 960px): slide-over drawer with backdrop and Escape dismissal.
 */
@Component({
  selector: 'uba-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, IconComponent],
  host: {
    '(document:keydown.escape)': 'onEscape()',
  },
  template: `
    @if (mobileOpen()) {
      <div class="sb-backdrop" (click)="mobileClosed.emit()" aria-hidden="true"></div>
    }

    <aside
      class="sb"
      [class.sb--collapsed]="collapsed()"
      [class.sb--mobile-open]="mobileOpen()"
      aria-label="Primary navigation"
    >
      <div class="sb__brand">
        <div class="sb__logo" aria-hidden="true">UB</div>
        @if (!collapsed()) {
          <div class="sb__brand-text">
            <span class="sb__name">{{ appName }}</span>
            <span class="sb__sub">Business Suite</span>
          </div>
        }

        <button
          type="button"
          class="sb__btn sb__btn--collapse"
          [attr.aria-label]="collapsed() ? 'Expand sidebar' : 'Collapse sidebar'"
          (click)="collapseToggled.emit()"
        >
          <uba-icon [name]="collapsed() ? 'chevron-right' : 'chevron-left'" [size]="16" />
        </button>

        <button
          type="button"
          class="sb__btn sb__btn--close"
          aria-label="Close navigation menu"
          (click)="mobileClosed.emit()"
        >
          <uba-icon name="close" [size]="18" />
        </button>
      </div>

      <nav class="sb__nav">
        @for (section of navigation.sections(); track section.id) {
          <div class="sb__section">
            @if (!collapsed()) {
              <div class="sb__section-title">{{ section.title }}</div>
            }
            <ul class="sb__list">
              @for (item of section.items; track item.id) {
                <li>
                  @if (item.disabled) {
                    <span
                      class="sb__link sb__link--disabled"
                      aria-disabled="true"
                      [attr.title]="collapsed() ? item.label : null"
                    >
                      <uba-icon [name]="item.icon" [size]="18" />
                      @if (!collapsed()) {
                        <span class="sb__label">{{ item.label }}</span>
                      }
                    </span>
                  } @else {
                    <a
                      class="sb__link"
                      [routerLink]="item.route"
                      routerLinkActive="sb__link--active"
                      [routerLinkActiveOptions]="{ exact: item.route === '/' }"
                      [attr.title]="collapsed() ? item.label : null"
                      (click)="mobileClosed.emit()"
                    >
                      <uba-icon [name]="item.icon" [size]="18" />
                      @if (!collapsed()) {
                        <span class="sb__label">{{ item.label }}</span>
                        @if (item.badge) {
                          <span class="sb__badge">{{ item.badge }}</span>
                        }
                      }
                    </a>
                  }
                </li>
              }
            </ul>
          </div>
        }
      </nav>

      <div class="sb__footer">
        <span>v{{ appVersion }}</span>
      </div>
    </aside>
  `,
  styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
  protected readonly navigation = inject(NavigationService);
  protected readonly appName = environment.appName;
  protected readonly appVersion = environment.appVersion;

  readonly collapsed = input(false);
  readonly mobileOpen = input(false);

  readonly collapseToggled = output<void>();
  readonly mobileClosed = output<void>();

  protected onEscape(): void {
    if (this.mobileOpen()) {
      this.mobileClosed.emit();
    }
  }
}
