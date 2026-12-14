import { Component, inject } from '@angular/core';
import { NotificationService } from '@core/services/notification.service';
import { IconComponent, UiIconName } from '../icon/icon.component';

/**
 * Global toast notification container mounted inside the application shell.
 * Subscribes reactively to `NotificationService`.
 */
@Component({
  selector: 'uba-toast-container',
  standalone: true,
  imports: [IconComponent],
  template: `
    <section class="uba-toasts" aria-label="Notifications" aria-live="polite">
      @for (item of notificationService.notifications(); track item.id) {
        <div
          class="uba-toast"
          [class]="'uba-toast uba-toast--' + item.tone"
          [attr.role]="item.tone === 'error' || item.tone === 'warning' ? 'alert' : 'status'"
        >
          <div class="uba-toast__icon">
            <uba-icon [name]="iconForTone(item.tone)" [size]="18" />
          </div>
          <div class="uba-toast__body">
            @if (item.title) {
              <div class="uba-toast__title">{{ item.title }}</div>
            }
            <div class="uba-toast__message">{{ item.message }}</div>
          </div>
          <button
            type="button"
            class="uba-toast__close"
            aria-label="Dismiss notification"
            (click)="notificationService.dismiss(item.id)"
          >
            <uba-icon name="close" [size]="15" />
          </button>
        </div>
      }
    </section>
  `,
  styleUrl: './toast-container.component.scss',
})
export class ToastContainerComponent {
  protected readonly notificationService = inject(NotificationService);

  protected iconForTone(tone: 'info' | 'success' | 'warning' | 'error'): UiIconName {
    switch (tone) {
      case 'success':
        return 'check';
      case 'warning':
      case 'error':
        return 'alert';
      case 'info':
        return 'info';
    }
  }
}
