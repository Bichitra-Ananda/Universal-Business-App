import { Component, input, output } from '@angular/core';
import { LoadingIndicatorComponent } from '@shared/components/loading-indicator/loading-indicator.component';
import { StateMessageComponent } from '@shared/components/state-message/state-message.component';

/**
 * Standardized feature page layout providing consistent title header, action slot,
 * max-width containment, and built-in loading/error state rendering.
 */
@Component({
  selector: 'uba-page-layout',
  standalone: true,
  imports: [LoadingIndicatorComponent, StateMessageComponent],
  template: `
    <section class="uba-page">
      <header class="uba-page__header">
        <div class="uba-page__heading">
          <h1 class="uba-page__title">{{ title() }}</h1>
          @if (subtitle()) {
            <p class="uba-page__subtitle">{{ subtitle() }}</p>
          }
        </div>
        <div class="uba-page__actions">
          <ng-content select="[page-actions]" />
        </div>
      </header>

      @if (loading()) {
        <uba-loading-indicator mode="block" [label]="loadingLabel()" />
      } @else if (errorMessage()) {
        <uba-state-message
          tone="error"
          title="Unable to load page"
          [description]="errorMessage() ?? ''"
          actionLabel="Retry"
          (actionClicked)="retry.emit()"
        />
      } @else {
        <div class="uba-page__body">
          <ng-content />
        </div>
      }
    </section>
  `,
  styleUrl: './page-layout.component.scss',
})
export class PageLayoutComponent {
  readonly title = input.required<string>();
  readonly subtitle = input<string>('');
  readonly loading = input(false);
  readonly loadingLabel = input<string>('Loading...');
  readonly errorMessage = input<string | null>(null);

  readonly retry = output<void>();
}
