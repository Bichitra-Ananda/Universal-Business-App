import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { DATABASE_MIGRATIONS } from '@core/database/migrations/migration.model';
import { BUSINESS_MODULES, BusinessModuleDescriptor } from '@core/modules/business-module.model';
import { EXPENSES_REPOSITORY } from './interfaces/expenses-repository.interface';
import { EXPENSES_MIGRATIONS } from './migrations/expenses.migrations';
import { ExpensesRepository } from './repositories/expenses.repository';

export const EXPENSES_MODULE_DESCRIPTOR: BusinessModuleDescriptor = {
  id: 'expenses',
  name: 'Expenses Manager',
  description: 'Offline expense tracking, custom categories, monthly summaries, and CSV export.',
  version: '1.0.0',
  baseRoute: '/expenses',
  navItems: [
    {
      id: 'mod-expenses',
      label: 'Expenses Manager',
      route: '/expenses',
      icon: 'wallet',
      section: 'modules',
      order: 30,
    },
  ],
};

/**
 * Registers the Expenses module's migration, repository, and navigation descriptor.
 */
export function provideExpensesModule(): EnvironmentProviders {
  return makeEnvironmentProviders([
    ExpensesRepository,
    { provide: EXPENSES_REPOSITORY, useExisting: ExpensesRepository },
    { provide: DATABASE_MIGRATIONS, useValue: EXPENSES_MIGRATIONS, multi: true },
    { provide: BUSINESS_MODULES, useValue: EXPENSES_MODULE_DESCRIPTOR, multi: true },
  ]);
}
