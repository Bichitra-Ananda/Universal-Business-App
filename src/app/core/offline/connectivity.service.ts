import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { LoggerService } from '../logging/logger.service';
import { ConnectivityStatus } from './connectivity.model';

/**
 * Tracks live offline/online status across Web, Electron, and Android runtimes.
 *
 * Offline-first note:
 * Connectivity status is informational only; all core database, authentication,
 * and business operations continue working without network access.
 */
@Injectable({ providedIn: 'root' })
export class ConnectivityService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly logger = inject(LoggerService);

  private readonly onlineSignal = signal<boolean>(this.readInitialOnlineState());
  private readonly lastChangedAtSignal = signal<string>(new Date().toISOString());

  /** True when the host OS/browser reports an active network connection. */
  readonly isOnline = this.onlineSignal.asReadonly();

  /** True when operating offline. */
  readonly isOffline = computed(() => !this.onlineSignal());

  /** String status (`'online' | 'offline'`). */
  readonly status = computed<ConnectivityStatus>(() =>
    this.onlineSignal() ? 'online' : 'offline',
  );

  /** ISO-8601 timestamp of the latest connectivity transition. */
  readonly lastChangedAt = this.lastChangedAtSignal.asReadonly();

  constructor() {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    const handleOnline = (): void => this.updateStatus(true);
    const handleOffline = (): void => this.updateStatus(false);

    win.addEventListener('online', handleOnline);
    win.addEventListener('offline', handleOffline);

    this.destroyRef.onDestroy(() => {
      win.removeEventListener('online', handleOnline);
      win.removeEventListener('offline', handleOffline);
    });
  }

  /**
   * Manually re-reads `navigator.onLine` (useful after wake/resume events).
   */
  refresh(): void {
    this.updateStatus(this.readInitialOnlineState());
  }

  private updateStatus(isOnline: boolean): void {
    if (this.onlineSignal() === isOnline) {
      return;
    }
    this.onlineSignal.set(isOnline);
    this.lastChangedAtSignal.set(new Date().toISOString());
    this.logger.info(
      'ConnectivityService',
      `Network status changed to ${isOnline ? 'online' : 'offline'}`,
    );
  }

  private readInitialOnlineState(): boolean {
    const nav = this.document.defaultView?.navigator;
    return nav ? nav.onLine : true;
  }
}
