import { Injectable, computed, inject, signal } from '@angular/core';
import { NavigationService } from '../navigation/navigation.service';
import { BUSINESS_MODULES, BusinessModuleDescriptor } from './business-module.model';

/**
 * Central registry tracking installed business modules (`BUSINESS_MODULES`) and
 * exposing module capabilities to the Dashboard and Shell without hardcoding features.
 */
@Injectable({ providedIn: 'root' })
export class BusinessModuleRegistryService {
  private readonly navigationService = inject(NavigationService);
  private readonly injectedModules = inject(BUSINESS_MODULES, { optional: true }) ?? [];
  private readonly modulesSignal = signal<readonly BusinessModuleDescriptor[]>(
    this.injectedModules,
  );

  /** Currently registered pluggable business modules. */
  readonly modules = this.modulesSignal.asReadonly();

  /** Total count of active business modules. */
  readonly moduleCount = computed(() => this.modulesSignal().length);

  constructor() {
    for (const mod of this.injectedModules) {
      for (const navItem of mod.navItems) {
        this.navigationService.registerItem(navItem);
      }
    }
  }

  /**
   * Dynamically registers a business module descriptor and its sidebar items.
   */
  registerModule(descriptor: BusinessModuleDescriptor): void {
    this.modulesSignal.update((current) => [
      ...current.filter((item) => item.id !== descriptor.id),
      descriptor,
    ]);
    for (const navItem of descriptor.navItems) {
      this.navigationService.registerItem(navItem);
    }
  }
}
