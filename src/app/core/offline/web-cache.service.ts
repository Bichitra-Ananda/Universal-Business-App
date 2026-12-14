import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { SwUpdate } from '@angular/service-worker';
import { Subscription } from 'rxjs';
import { LoggerService } from '../logging/logger.service';
import { PlatformService } from '../platform/platform.service';
import { OfflineCacheStatus } from './connectivity.model';

/**
 * Monitors and controls Web Service Worker offline asset caching (`ngsw-worker.js`).
 *
 * Clearly distinguishes offline **application assets** (HTML/JS/CSS/WASM cached by
 * the Angular Service Worker) from offline **application data** (stored in SQLite/IndexedDB).
 */
@Injectable({ providedIn: 'root' })
export class WebCacheService {
  private readonly document = inject(DOCUMENT);
  private readonly swUpdate = inject(SwUpdate, { optional: true });
  private readonly platformService = inject(PlatformService);
  private readonly logger = inject(LoggerService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly statusSignal = signal<OfflineCacheStatus>(this.determineInitialStatus());
  private readonly lastCheckedAtSignal = signal<string | null>(null);

  /** Current offline asset cache status. */
  readonly status = this.statusSignal.asReadonly();

  /** True when a newer Service Worker bundle has been downloaded and awaits reload. */
  readonly updateAvailable = computed(() => this.statusSignal() === 'update-available');

  /** ISO-8601 timestamp of the most recent update check, if performed. */
  readonly lastCheckedAt = this.lastCheckedAtSignal.asReadonly();

  constructor() {
    if (!this.swUpdate?.isEnabled) {
      return;
    }

    const sub: Subscription = this.swUpdate.versionUpdates.subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        this.statusSignal.set('update-available');
        this.logger.info('WebCacheService', 'Updated offline application assets are ready');
      } else if (event.type === 'VERSION_INSTALLATION_FAILED') {
        this.statusSignal.set('error');
        this.logger.warn('WebCacheService', 'Service Worker asset update failed', {
          error: event.error,
        });
      }
    });

    this.destroyRef.onDestroy(() => sub.unsubscribe());
  }

  /**
   * Checks whether a newer Service Worker asset bundle is available.
   */
  async checkForUpdate(): Promise<boolean> {
    if (!this.swUpdate?.isEnabled) {
      return false;
    }
    try {
      const hasUpdate = await this.swUpdate.checkForUpdate();
      this.lastCheckedAtSignal.set(new Date().toISOString());
      if (hasUpdate) {
        this.statusSignal.set('update-available');
      }
      return hasUpdate;
    } catch (error) {
      this.logger.warn('WebCacheService', 'Update check skipped (likely offline)', { error });
      return false;
    }
  }

  /**
   * Activates a newly cached Service Worker version without discarding local database state.
   */
  async activateUpdate(): Promise<boolean> {
    if (!this.swUpdate?.isEnabled) {
      return false;
    }
    return this.swUpdate.activateUpdate();
  }

  /**
   * Activates the pending Service Worker update and reloads the page to run the new version.
   */
  async reloadToApplyUpdate(): Promise<void> {
    const activated = await this.activateUpdate();
    if (activated) {
      this.document.defaultView?.location.reload();
    }
  }

  /**
   * Checks whether `ngsw-worker.js` is actively controlling or registered in the browser.
   */
  async hasActiveRegistration(): Promise<boolean> {
    const nav = this.document.defaultView?.navigator;
    if (!nav || !('serviceWorker' in nav)) {
      return false;
    }
    const reg = await nav.serviceWorker.getRegistration();
    return Boolean(reg?.active);
  }

  private determineInitialStatus(): OfflineCacheStatus {
    if (
      !this.platformService.isWeb() ||
      !this.platformService.capabilities().supportsServiceWorker
    ) {
      return 'unsupported';
    }
    if (!this.swUpdate?.isEnabled) {
      return 'disabled-in-dev';
    }
    return 'ready';
  }
}
