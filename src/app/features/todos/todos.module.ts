import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';
import { DATABASE_MIGRATIONS } from '@core/database/migrations/migration.model';
import { BUSINESS_MODULES, BusinessModuleDescriptor } from '@core/modules/business-module.model';
import { TODO_REPOSITORY } from './interfaces/todo-repository.interface';
import { TODO_MIGRATIONS } from './migrations/todo.migrations';
import { TodoRepository } from './repositories/todo.repository';

export const TODOS_MODULE_DESCRIPTOR: BusinessModuleDescriptor = {
  id: 'todos',
  name: 'To-Do Manager',
  description: 'Offline task tracking with priorities, due dates, and completion metrics.',
  version: '1.0.0',
  baseRoute: '/todos',
  navItems: [
    {
      id: 'mod-todos',
      label: 'To-Do Manager',
      route: '/todos',
      icon: 'list-checks',
      section: 'modules',
      order: 20,
    },
  ],
};

/**
 * Registers the To-Do module's migration, repository, and navigation descriptor.
 */
export function provideTodosModule(): EnvironmentProviders {
  return makeEnvironmentProviders([
    TodoRepository,
    { provide: TODO_REPOSITORY, useExisting: TodoRepository },
    { provide: DATABASE_MIGRATIONS, useValue: TODO_MIGRATIONS, multi: true },
    { provide: BUSINESS_MODULES, useValue: TODOS_MODULE_DESCRIPTOR, multi: true },
  ]);
}
