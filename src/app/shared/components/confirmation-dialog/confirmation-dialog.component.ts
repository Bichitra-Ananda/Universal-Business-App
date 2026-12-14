import { Component, inject } from '@angular/core';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { ButtonComponent } from '../button/button.component';
import { DialogComponent } from '../dialog/dialog.component';

/**
 * Global host rendering modal prompts requested via `ConfirmationDialogService`.
 * Mounted once inside the application shell.
 */
@Component({
  selector: 'uba-confirmation-dialog',
  standalone: true,
  imports: [DialogComponent, ButtonComponent],
  template: `
    @if (dialogService.activeRequest(); as req) {
      <uba-dialog
        [open]="true"
        [title]="req.title"
        size="sm"
        (closed)="dialogService.resolve(false)"
      >
        <p class="uba-confirm__message">{{ req.message }}</p>

        <div dialog-footer class="uba-confirm__actions">
          <uba-button variant="outline" (clicked)="dialogService.resolve(false)">
            {{ req.cancelLabel }}
          </uba-button>
          <uba-button
            [variant]="req.tone === 'danger' ? 'danger' : 'primary'"
            (clicked)="dialogService.resolve(true)"
          >
            {{ req.confirmLabel }}
          </uba-button>
        </div>
      </uba-dialog>
    }
  `,
  styles: [
    `
      .uba-confirm__message {
        margin: 0;
        line-height: 1.55;
      }

      .uba-confirm__actions {
        display: flex;
        gap: var(--uba-space-2);
      }
    `,
  ],
})
export class ConfirmationDialogComponent {
  protected readonly dialogService = inject(ConfirmationDialogService);
}
