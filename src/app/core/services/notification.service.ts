import { Injectable, OnDestroy, signal } from '@angular/core';

/** Supported visual and semantic toast notification severities. */
export type NotificationTone = 'info' | 'success' | 'warning' | 'error';

/**
 * Active toast notification item rendered by `ToastContainerComponent`.
 */
export interface AppNotification {
  /** Unique numeric notification identifier. */
  readonly id: number;
  /** Semantic severity tone. */
  readonly tone: NotificationTone;
  /** Optional concise heading. */
  readonly title?: string;
  /** Primary user-facing message. */
  readonly message: string;
  /** Auto-dismiss timeout in milliseconds (`0` disables auto-dismiss). */
  readonly durationMs: number;
}

export interface NotifyOptions {
  readonly title?: string;
  readonly durationMs?: number;
}

const DEFAULT_DURATION_MS = 4500;
const ERROR_DURATION_MS = 7000;
const MAX_VISIBLE_TOASTS = 5;

/**
 * Signal-based toast notification service.
 *
 * Manages creation, bounded queue length, auto-dismiss timers, and manual
 * dismissal of transient user feedback messages.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService implements OnDestroy {
  private nextId = 1;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly itemsSignal = signal<readonly AppNotification[]>([]);

  /** Active toast queue in display order. */
  readonly notifications = this.itemsSignal.asReadonly();

  /**
   * Displays an informational notification.
   */
  info(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show('info', message, { title, durationMs });
  }

  /**
   * Displays a success notification.
   */
  success(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show('success', message, { title, durationMs });
  }

  /**
   * Displays a warning notification.
   */
  warning(message: string, title?: string, durationMs = DEFAULT_DURATION_MS): number {
    return this.show('warning', message, { title, durationMs });
  }

  /**
   * Displays an error notification.
   */
  error(message: string, title?: string, durationMs = ERROR_DURATION_MS): number {
    return this.show('error', message, { title, durationMs });
  }

  /**
   * Enqueues a toast notification of any supported severity.
   */
  show(tone: NotificationTone, message: string, options: NotifyOptions = {}): number {
    const id = this.nextId++;
    const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;

    const item: AppNotification = {
      id,
      tone,
      message,
      durationMs,
      ...(options.title ? { title: options.title } : {}),
    };

    this.itemsSignal.update((current) => {
      const next = [...current, item];
      if (next.length > MAX_VISIBLE_TOASTS) {
        const evicted = next.slice(0, next.length - MAX_VISIBLE_TOASTS);
        for (const removed of evicted) {
          this.clearTimer(removed.id);
        }
        return next.slice(next.length - MAX_VISIBLE_TOASTS);
      }
      return next;
    });

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  /**
   * Dismisses a single notification by ID and clears its pending timer.
   */
  dismiss(id: number): void {
    this.clearTimer(id);
    this.itemsSignal.update((current) => current.filter((item) => item.id !== id));
  }

  /**
   * Dismisses all active notifications and clears all timers.
   */
  clearAll(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    this.itemsSignal.set([]);
  }

  ngOnDestroy(): void {
    this.clearAll();
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}
