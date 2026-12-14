import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideDatabaseLayer } from '../database/database.providers';
import { NavigationService } from '../navigation/navigation.service';
import { ConfirmationDialogService } from './confirmation-dialog.service';
import { LoadingService } from './loading.service';
import { NotificationService } from './notification.service';
import { ThemeService } from './theme.service';

describe('Core services', () => {
  it('NotificationService enforces max queue length and dismisses cleanly', () => {
    const service = TestBed.inject(NotificationService);
    service.clearAll();

    for (let i = 1; i <= 7; i++) {
      service.info(`Msg ${i}`, undefined, 0);
    }

    expect(service.notifications().length).toBe(5);
    expect(service.notifications()[0]?.message).toBe('Msg 3');

    const firstId = service.notifications()[0]!.id;
    service.dismiss(firstId);
    expect(service.notifications().length).toBe(4);
  });

  it('ConfirmationDialogService resolves true/false and cancels superseded prompts', async () => {
    const service = TestBed.inject(ConfirmationDialogService);

    const firstPromise = service.confirm({ title: 'First', message: 'Confirm first?' });
    const secondPromise = service.confirm({ title: 'Second', message: 'Confirm second?' });

    await expect(firstPromise).resolves.toBe(false);
    expect(service.activeRequest()?.title).toBe('Second');

    service.resolve(true);
    await expect(secondPromise).resolves.toBe(true);
    expect(service.activeRequest()).toBeNull();
  });

  it('LoadingService reference-counts concurrent scopes accurately', async () => {
    const service = TestBed.inject(LoadingService);
    expect(service.isLoading()).toBe(false);

    service.start('db');
    service.start('db');
    expect(service.isScopeLoading('db')).toBe(true);

    service.stop('db');
    expect(service.isScopeLoading('db')).toBe(true);

    service.stop('db');
    expect(service.isScopeLoading('db')).toBe(false);
    expect(service.isLoading()).toBe(false);

    const result = await service.track(async () => 42, 'task');
    expect(result).toBe(42);
    expect(service.isScopeLoading('task')).toBe(false);
  });

  it('ThemeService toggles light/dark and updates root data-theme attribute', () => {
    const doc = TestBed.inject(DOCUMENT);
    const themeService = TestBed.inject(ThemeService);

    themeService.setTheme('light');
    TestBed.flushEffects();
    expect(doc.documentElement.getAttribute('data-theme')).toBe('light');

    themeService.toggleTheme();
    TestBed.flushEffects();
    expect(themeService.isDark()).toBe(true);
    expect(doc.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('NavigationService registers, sorts, and unregisters items by section', () => {
    TestBed.configureTestingModule({
      providers: [provideDatabaseLayer()],
    });
    const nav = TestBed.inject(NavigationService);
    nav.registerItem({
      id: 'settings-test',
      label: 'Settings',
      route: '/settings',
      icon: 'settings',
      section: 'system',
      order: 50,
    });

    const systemSection = nav.sections().find((s) => s.id === 'system');
    expect(systemSection?.items.some((item) => item.id === 'settings-test')).toBe(true);

    nav.unregisterItem('settings-test');
    expect(nav.items().some((item) => item.id === 'settings-test')).toBe(false);
  });
});
