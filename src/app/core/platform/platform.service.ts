import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { PlatformCapabilities, RuntimePlatform } from './platform.model';

interface ElectronMarkerWindow {
  readonly ubaElectron?: unknown;
  readonly Capacitor?: {
    isNativePlatform?: () => boolean;
    getPlatform?: () => string;
  };
}

/**
 * Detects the active runtime platform (`web`, `electron`, or `android`) and
 * browser/device capabilities without exposing global objects to components.
 */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly document = inject(DOCUMENT);
  private readonly capabilitiesSignal = signal<PlatformCapabilities>(this.detectCapabilities());

  /** Snapshot of detected runtime platform and API capabilities. */
  readonly capabilities = this.capabilitiesSignal.asReadonly();

  /** Active platform identifier (`'web' | 'electron' | 'android'`). */
  readonly platform = computed<RuntimePlatform>(() => this.capabilitiesSignal().platform);

  readonly isWeb = computed(() => this.capabilitiesSignal().isWeb);
  readonly isDesktop = computed(() => this.capabilitiesSignal().isDesktop);
  readonly isMobile = computed(() => this.capabilitiesSignal().isMobile);

  private detectCapabilities(): PlatformCapabilities {
    const win = this.document.defaultView as (Window & ElectronMarkerWindow) | null;
    const nav = win?.navigator;

    let platform: RuntimePlatform = 'web';
    if (win?.ubaElectron !== undefined) {
      platform = 'electron';
    } else if (win?.Capacitor?.isNativePlatform?.() === true) {
      platform = 'android';
    }

    return {
      platform,
      isWeb: platform === 'web',
      isDesktop: platform === 'electron',
      isMobile: platform === 'android',
      supportsIndexedDb: typeof win?.indexedDB !== 'undefined',
      supportsServiceWorker: Boolean(nav && 'serviceWorker' in nav),
      supportsWebCrypto: Boolean(win?.crypto?.subtle),
    };
  }
}
