import { Injectable, signal } from '@angular/core';
import { NormalizedAppError } from './app-error.model';

/**
 * Holds the latest unhandled or global recoverable error state for shell banners
 * and diagnostic displays.
 */
@Injectable({ providedIn: 'root' })
export class ErrorStateService {
  private readonly activeErrorSignal = signal<NormalizedAppError | null>(null);

  /** Latest active error banner payload, or `null` when clear. */
  readonly activeError = this.activeErrorSignal.asReadonly();

  /**
   * Records a normalized error so UI error boundaries can display recovery options.
   */
  report(error: NormalizedAppError): void {
    this.activeErrorSignal.set(error);
  }

  /**
   * Dismisses the currently displayed global error state.
   */
  dismiss(): void {
    this.activeErrorSignal.set(null);
  }
}
