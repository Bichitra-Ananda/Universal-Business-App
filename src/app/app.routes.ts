import { Routes } from '@angular/router';

/**
 * Top-level lazy-loaded application route table.
 *
 * Phase 2 mounts the foundation shell overview on `/`.
 * Phases 3–5 will introduce Welcome, Registration, Login, Dashboard, Profile,
 * Settings, and Database Management feature routes.
 */
export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('@features/shell-overview/shell-overview.page').then((m) => m.ShellOverviewPage),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
