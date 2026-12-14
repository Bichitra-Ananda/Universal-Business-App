import { Routes } from '@angular/router';

export const TODOS_ROUTES: Routes = [
  {
    path: '',
    loadComponent: () => import('./components/todos.page').then((m) => m.TodosPage),
  },
];
