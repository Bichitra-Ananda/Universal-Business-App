import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { LoggerService } from '../logging/logger.service';

/** Supported UI color themes. */
export type ThemeMode = 'light' | 'dark';

/**
 * Manages the active application color theme (`light` or `dark`).
 *
 * Applies the selected theme to the root HTML `data-theme` attribute so CSS
 * custom properties update immediately across the entire interface.
 *
 * Persistence note:
 * In Phase 2, theme preference lives in memory during the session.
 * Phase 3/5 will persist the selected theme in the local `app_settings` table.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly logger = inject(LoggerService);
  private readonly themeSignal = signal<ThemeMode>('light');

  /** Current active theme mode. */
  readonly theme = this.themeSignal.asReadonly();

  /** Convenience signal indicating whether dark mode is currently active. */
  readonly isDark = computed(() => this.themeSignal() === 'dark');

  constructor() {
    effect(() => {
      const mode = this.themeSignal();
      this.document.documentElement.setAttribute('data-theme', mode);
    });
  }

  /**
   * Explicitly activates a theme mode.
   *
   * @param mode Target theme (`'light'` or `'dark'`).
   */
  setTheme(mode: ThemeMode): void {
    if (this.themeSignal() === mode) {
      return;
    }
    this.themeSignal.set(mode);
    this.logger.info('ThemeService', `Theme switched to ${mode}`);
  }

  /**
   * Toggles between light and dark themes.
   */
  toggleTheme(): void {
    this.setTheme(this.themeSignal() === 'light' ? 'dark' : 'light');
  }
}
