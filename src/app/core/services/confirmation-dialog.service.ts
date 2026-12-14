import { Injectable, signal } from '@angular/core';

/**
 * Configuration options for opening a confirmation prompt.
 */
export interface ConfirmationDialogOptions {
  /** Dialog heading. */
  readonly title: string;
  /** Detailed prompt explaining the consequence of the action. */
  readonly message: string;
  /** Confirm button label (defaults to `'Confirm'`). */
  readonly confirmLabel?: string;
  /** Cancel button label (defaults to `'Cancel'`). */
  readonly cancelLabel?: string;
  /** Visual emphasis for destructive confirmations. */
  readonly tone?: 'default' | 'danger';
}

export interface ActiveConfirmationRequest {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly tone: 'default' | 'danger';
}

/**
 * Promise-based confirmation dialog service.
 *
 * Allows application services and components to request explicit user
 * confirmation before destructive or irreversible actions without embedding
 * modal boilerplate inside every feature component.
 */
@Injectable({ providedIn: 'root' })
export class ConfirmationDialogService {
  private pendingResolver: ((confirmed: boolean) => void) | null = null;
  private readonly activeRequestSignal = signal<ActiveConfirmationRequest | null>(null);

  /** Currently open confirmation prompt, or `null` when closed. */
  readonly activeRequest = this.activeRequestSignal.asReadonly();

  /**
   * Opens a confirmation modal and resolves to `true` when confirmed or `false` when cancelled.
   *
   * If a previous prompt is still open, it is cancelled cleanly before displaying the new prompt.
   */
  confirm(options: ConfirmationDialogOptions): Promise<boolean> {
    if (this.pendingResolver) {
      this.pendingResolver(false);
      this.pendingResolver = null;
    }

    this.activeRequestSignal.set({
      title: options.title,
      message: options.message,
      confirmLabel: options.confirmLabel ?? 'Confirm',
      cancelLabel: options.cancelLabel ?? 'Cancel',
      tone: options.tone ?? 'default',
    });

    return new Promise<boolean>((resolve) => {
      this.pendingResolver = resolve;
    });
  }

  /**
   * Resolves the currently active confirmation prompt with the user's decision.
   */
  resolve(confirmed: boolean): void {
    const resolver = this.pendingResolver;
    this.pendingResolver = null;
    this.activeRequestSignal.set(null);
    if (resolver) {
      resolver(confirmed);
    }
  }
}
