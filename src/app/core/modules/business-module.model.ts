import { InjectionToken } from '@angular/core';
import { NavItem } from '../navigation/navigation.model';

/**
 * Contract describing an independently structured future business module
 * (e.g., Billing, Sales, Inventory, Customers, Reports).
 *
 * Modules declare their metadata, navigation entries, and additive schema
 * migrations without modifying core shell or database internals.
 */
export interface BusinessModuleDescriptor {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly version: string;
  readonly baseRoute: string;
  readonly navItems: readonly NavItem[];
}

export const BUSINESS_MODULES = new InjectionToken<readonly BusinessModuleDescriptor[]>(
  'BUSINESS_MODULES',
);
