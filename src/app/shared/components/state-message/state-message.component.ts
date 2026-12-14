import { Component, input, output } from '@angular/core';
import { ButtonComponent } from '../button/button.component';
import { IconComponent } from '../icon/icon.component';

export type StateMessageTone = 'empty' | 'error' | 'info';

/**
 * Reusable empty, informational, or error state panel with optional recovery action.
 */
@Component({
  selector: 'uba-state-message',
  standalone: true,
  imports: [ButtonComponent, IconComponent],
  template: `
    <div
      class="uba-state"
      [class]="'uba-state uba-state--' + tone()"
      [attr.role]="tone() === 'error' ? 'alert' : 'status'"
    >
      <div class="uba-state__icon">
        <uba-icon [name]="tone() === 'error' ? 'alert' : 'info'" [size]="22" />
      </div>
      <h3 class="uba-state__title">{{ title() }}</h3>
      @if (description()) {
        <p class="uba-state__description">{{ description() }}</p>
      }
      @if (actionLabel()) {
        <uba-button
          [variant]="tone() === 'error' ? 'secondary' : 'outline'"
          size="sm"
          (clicked)="actionClicked.emit()"
        >
          {{ actionLabel() }}
        </uba-button>
      }
    </div>
  `,
  styleUrl: './state-message.component.scss',
})
export class StateMessageComponent {
  readonly tone = input<StateMessageTone>('empty');
  readonly title = input.required<string>();
  readonly description = input<string>('');
  readonly actionLabel = input<string>('');

  readonly actionClicked = output<void>();
}
