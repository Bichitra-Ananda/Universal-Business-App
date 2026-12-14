import { Injectable, computed, signal } from '@angular/core';
import { NavItem, NavSectionGroup, NavSectionId } from './navigation.model';

const SECTION_LABELS: Record<NavSectionId, string> = {
  workspace: 'Workspace',
  modules: 'Business Modules',
  system: 'System',
};

const SECTION_ORDER: readonly NavSectionId[] = ['workspace', 'modules', 'system'];

const INITIAL_NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'foundation-overview',
    label: 'Shell Overview',
    route: '/',
    icon: 'home',
    section: 'workspace',
    order: 10,
  },
];

/**
 * Registry of application navigation routes displayed in the sidebar.
 *
 * Future phases and business modules (Dashboard, Profile, Settings, Database
 * Management, Billing, Inventory, etc.) register their navigation items here
 * without coupling sidebar templates to specific feature modules.
 */
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private readonly itemsSignal = signal<readonly NavItem[]>(INITIAL_NAV_ITEMS);

  /** Flat sorted list of registered navigation items. */
  readonly items = computed(() => [...this.itemsSignal()].sort((a, b) => a.order - b.order));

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
   * Registers or updates a navigation item by its unique `id`.
   */
  registerItem(item: NavItem): void {
    this.itemsSignal.update((current) => {
      const filtered = current.filter((existing) => existing.id !== item.id);
      return [...filtered, item];
    });
  }

  /**
   * Removes a registered navigation item by `id`.
   */
  unregisterItem(id: string): void {
    this.itemsSignal.update((current) => current.filter((item) => item.id !== id));
  }
}
