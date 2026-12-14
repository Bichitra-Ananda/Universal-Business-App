import { TestBed } from '@angular/core/testing';
import { ConnectivityService } from '../offline/connectivity.service';
import { PwaInstallService } from '../offline/pwa-install.service';
import { WebCacheService } from '../offline/web-cache.service';
import { PlatformService } from './platform.service';

describe('Platform & Offline services', () => {
  it('PlatformService detects web runtime in browser/jsdom test context', () => {
    TestBed.configureTestingModule({});
    const platform = TestBed.inject(PlatformService);

    expect(platform.platform()).toBe('web');
    expect(platform.isWeb()).toBe(true);
    expect(platform.isDesktop()).toBe(false);
    expect(platform.isMobile()).toBe(false);
  });

  it('ConnectivityService updates status reactively on window offline/online events', () => {
    TestBed.configureTestingModule({});
    const connectivity = TestBed.inject(ConnectivityService);

    window.dispatchEvent(new Event('offline'));
    expect(connectivity.isOffline()).toBe(true);
    expect(connectivity.status()).toBe('offline');

    window.dispatchEvent(new Event('online'));
    expect(connectivity.isOnline()).toBe(true);
    expect(connectivity.status()).toBe('online');
  });

  it('WebCacheService reports disabled-in-dev or unsupported cleanly when SwUpdate is absent', async () => {
    TestBed.configureTestingModule({});
    const webCache = TestBed.inject(WebCacheService);

    expect(['unsupported', 'disabled-in-dev']).toContain(webCache.status());
    await expect(webCache.checkForUpdate()).resolves.toBe(false);
    await expect(webCache.activateUpdate()).resolves.toBe(false);
  });

  it('PwaInstallService captures beforeinstallprompt and tracks installation state', async () => {
    TestBed.configureTestingModule({});
    const pwaInstall = TestBed.inject(PwaInstallService);
    expect(pwaInstall.canInstall()).toBe(false);

    let prompted = false;
    const fakeEvent = new Event('beforeinstallprompt') as Event & {
      prompt: () => Promise<void>;
      userChoice: Promise<{ outcome: 'accepted'; platform: string }>;
    };
    fakeEvent.prompt = async () => {
      prompted = true;
    };
    fakeEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    window.dispatchEvent(fakeEvent);
    expect(pwaInstall.canInstall()).toBe(true);

    await expect(pwaInstall.promptInstall()).resolves.toBe('accepted');
    expect(prompted).toBe(true);
    expect(pwaInstall.isInstalled()).toBe(true);
    expect(pwaInstall.canInstall()).toBe(false);
  });
});
