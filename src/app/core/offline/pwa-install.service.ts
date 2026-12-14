import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { LoggerService } from '../logging/logger.service';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Manages browser PWA installation prompt capture (`beforeinstallprompt`) and
 * standalone installed display-mode detection.
 */
@Injectable({ providedIn: 'root' })
export class PwaInstallService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly logger = inject(LoggerService);

  private readonly deferredPromptSignal = signal<BeforeInstallPromptEvent | null>(null);
  private readonly installedSignal = signal<boolean>(this.detectStandaloneMode());

  /** True when the browser has offered an install prompt that can be triggered by user click. */
  readonly canInstall = computed(
    () => this.deferredPromptSignal() !== null && !this.installedSignal(),
  );

  /** True when running as an installed standalone PWA or after `appinstalled` fires. */
  readonly isInstalled = this.installedSignal.asReadonly();

  constructor() {
    const win = this.document.defaultView;
    if (!win) {
      return;
    }

    const onBeforeInstall = (event: Event): void => {
      event.preventDefault();
      this.deferredPromptSignal.set(event as BeforeInstallPromptEvent);
      this.logger.info('PwaInstallService', 'Browser PWA install prompt ready');
    };

    const onAppInstalled = (): void => {
      this.deferredPromptSignal.set(null);
      this.installedSignal.set(true);
      this.logger.info('PwaInstallService', 'Application installed as PWA');
    };

    win.addEventListener('beforeinstallprompt', onBeforeInstall);
    win.addEventListener('appinstalled', onAppInstalled);

    this.destroyRef.onDestroy(() => {
      win.removeEventListener('beforeinstallprompt', onBeforeInstall);
      win.removeEventListener('appinstalled', onAppInstalled);
    });
  }

  /**
   * Triggers the browser's native PWA install prompt if available.
   */
  async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const promptEvent = this.deferredPromptSignal();
    if (!promptEvent) {
      return 'unavailable';
    }

    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    this.deferredPromptSignal.set(null);

    if (choice.outcome === 'accepted') {
      this.installedSignal.set(true);
    }

    this.logger.info('PwaInstallService', `Install prompt ${choice.outcome}`);
    return choice.outcome;
  }

  private detectStandaloneMode(): boolean {
    const win = this.document.defaultView;
    if (!win || typeof win.matchMedia !== 'function') {
      return false;
    }
    return win.matchMedia('(display-mode: standalone)').matches;
  }
}
