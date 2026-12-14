import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '../authentication/session.service';
import { DatabaseService } from '../database/database.service';
import { NavItem, NavSectionGroup, NavSectionId } from './navigation.model';

const SECTION_LABELS: Record<NavSectionId, string> = {
  workspace: 'Workspace',
  modules: 'Business Modules',
  system: 'System',
};

const SECTION_ORDER: readonly NavSectionId[] = ['workspace', 'modules', 'system'];

/**
 * Registry of application navigation routes displayed in the sidebar.
 *
 * Combines auth-aware core workspace routes with extensible items registered
 * by future feature modules.
 */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly sessionService = inject(SessionService);
  private readonly databaseService = inject(DatabaseService);
  private readonly customItemsSignal = signal<readonly NavItem[]>([]);

  private readonly coreItems = computed<readonly NavItem[]>(() => {
    const authenticated = this.sessionService.isAuthenticated();
    const dbReady = this.databaseService.isReady();

    if (!authenticated) {
      return [
        {
          id: 'welcome',
          label: 'Welcome & DB',
          route: '/welcome',
          icon: 'database',
          section: 'workspace',
          order: 10,
        },
        {
          id: 'login',
          label: 'Sign In',
          route: '/login',
          icon: 'users',
          section: 'workspace',
          order: 20,
          disabled: !dbReady,
        },
        {
          id: 'register',
          label: 'Register',
          route: '/register',
          icon: 'layers',
          section: 'workspace',
          order: 30,
          disabled: !dbReady,
        },
      ];
    }

    return [
      {
        id: 'dashboard',
        label: 'Dashboard',
        route: '/dashboard',
        icon: 'dashboard',
        section: 'workspace',
        order: 10,
      },
      {
        id: 'profile',
        label: 'User Profile',
        route: '/profile',
        icon: 'users',
        section: 'system',
        order: 50,
      },
      {
        id: 'settings',
        label: 'Settings',
        route: '/settings',
        icon: 'settings',
        section: 'system',
        order: 60,
      },
      {
        id: 'database-management',
        label: 'Database',
        route: '/database-management',
        icon: 'database',
        section: 'system',
        order: 70,
      },
      {
        id: 'foundation-overview',
        label: 'Diagnostics',
        route: '/overview',
        icon: 'layers',
        section: 'system',
        order: 80,
      },
    ];
  });

  /** Flat sorted list of active core + registered module navigation items. */
  readonly items = computed(() => {
    const merged = new Map<string, NavItem>();
    for (const item of this.coreItems()) {
      merged.set(item.id, item);
    }
    for (const item of this.customItemsSignal()) {
      merged.set(item.id, item);
    }
    return [...merged.values()].sort((a, b) => a.order - b.order);
  });

  /** Grouped navigation sections in deterministic display order. */
  readonly sections = computed<readonly NavSectionGroup[]>(() => {
    const allItems = this.items();
    return SECTION_ORDER.map((sectionId) => ({
      id: sectionId,
      title: SECTION_LABELS[sectionId],
      items: allItems.filter((item) => item.section === sectionId),
    })).filter((group) => group.items.length > 0);
  });

  /**
   * Registers or updates a module navigation item by its unique `id`.
   */
  registerItem(item: NavItem): void {
    this.customItemsSignal.update((current) => {
      const filtered = current.filter((existing) => existing.id !== item.id);
      return [...filtered, item];
    });
  }

  /**
   * Removes a registered custom navigation item by `id`.
   */
  unregisterItem(id: string): void {
    this.customItemsSignal.update((current) => current.filter((item) => item.id !== id));
  }
}
