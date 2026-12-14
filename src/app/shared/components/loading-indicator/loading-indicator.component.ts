import { Component, input } from '@angular/core';

export type LoadingMode = 'inline' | 'block' | 'overlay';
export type LoadingSize = 'sm' | 'md' | 'lg';

/**
 * Reusable accessible loading indicator supporting inline, block, and overlay modes.
 */
@Component({
  selector: 'uba-loading-indicator',
  standalone: true,
  template: `
    <div
      class="uba-loader"
      [class]="'uba-loader uba-loader--' + mode() + ' uba-loader--' + size()"
      role="status"
      aria-live="polite"
    >
      <span class="uba-loader__spinner" aria-hidden="true"></span>
      @if (label()) {
        <span class="uba-loader__label">{{ label() }}</span>
      }
    </div>
  `,
  styleUrl: './loading-indicator.component.scss',
})
export class LoadingIndicatorComponent {
  readonly mode = input<LoadingMode>('inline');
  readonly size = input<LoadingSize>('md');
  readonly label = input<string>('Loading...');
}
