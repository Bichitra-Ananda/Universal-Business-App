import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ErrorStateService } from '@core/errors/error-state.service';
import { BusinessModuleRegistryService } from '@core/modules/business-module-registry.service';
import { AppPreferencesService } from '@core/services/app-preferences.service';
import { ButtonComponent } from '@shared/components/button/button.component';
import { ConfirmationDialogComponent } from '@shared/components/confirmation-dialog/confirmation-dialog.component';
import { IconComponent } from '@shared/components/icon/icon.component';
import { ToastContainerComponent } from '@shared/components/toast-container/toast-container.component';
import { HeaderComponent } from '../header/header.component';
import { SidebarComponent } from '../sidebar/sidebar.component';

/**
 * Top-level responsive application shell composing navigation sidebar, header,
 * global error boundary banner, router outlet, toast queue, and confirmation dialogs.
 */
@Component({
  selector: 'uba-app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    SidebarComponent,
    HeaderComponent,
    ToastContainerComponent,
    ConfirmationDialogComponent,
    ButtonComponent,
    IconComponent,
  ],
  template: `
    <a class="uba-skip-link" href="#main-content">Skip to main content</a>

    <div class="uba-shell">
      <uba-sidebar
        [collapsed]="sidebarCollapsed()"
        [mobileOpen]="mobileMenuOpen()"
        (collapseToggled)="toggleSidebarCollapse()"
        (mobileClosed)="mobileMenuOpen.set(false)"
      />

      <div class="uba-shell__workspace">
        <uba-header (menuClicked)="mobileMenuOpen.set(true)" />

        @if (errorState.activeError(); as activeErr) {
          <div class="uba-shell__error-banner" role="alert">
            <div class="uba-shell__error-text">
              <uba-icon name="alert" [size]="18" />
              <span>
                <strong>{{ activeErr.code }}:</strong> {{ activeErr.userMessage }}
              </span>
            </div>
            <uba-button variant="outline" size="sm" (clicked)="errorState.dismiss()">
              Dismiss
            </uba-button>
          </div>
        }

        <main id="main-content" class="uba-shell__main" tabindex="-1">
          <router-outlet />
        </main>
      </div>
    </div>

    <uba-toast-container />
    <uba-confirmation-dialog />
  `,
  styleUrl: './app-shell.component.scss',
})
export class AppShellComponent {
  protected readonly errorState = inject(ErrorStateService);
  // Eagerly initialized so persisted preferences and registered modules activate with the shell.
  protected readonly preferences = inject(AppPreferencesService);
  protected readonly moduleRegistry = inject(BusinessModuleRegistryService);
  protected readonly sidebarCollapsed = signal(false);
  protected readonly mobileMenuOpen = signal(false);

  protected toggleSidebarCollapse(): void {
    this.sidebarCollapsed.update((collapsed) => !collapsed);
  }
}
