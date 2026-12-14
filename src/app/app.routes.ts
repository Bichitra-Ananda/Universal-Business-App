import { Routes } from '@angular/router';
import { authGuard, databaseReadyGuard, guestOnlyGuard } from '@core/authentication/auth.guards';

/**
 * Top-level lazy-loaded application route table.
 *
 * Public bootstrap: `/welcome`
 * Guest-only DB-protected routes: `/register`, `/login`
 * Authenticated routes: `/dashboard`, `/profile`, `/settings`,
 * `/database-management`, and `/overview`.
 */
export const routes: Routes = [
  {
    path: '',
    redirectTo: 'welcome',
    pathMatch: 'full',
  },
  {
    path: 'welcome',
    loadComponent: () => import('@features/welcome/welcome.page').then((m) => m.WelcomePage),
  },
  {
    path: 'register',
    canActivate: [databaseReadyGuard, guestOnlyGuard],
    loadComponent: () =>
      import('@features/registration/registration.page').then((m) => m.RegistrationPage),
  },
  {
    path: 'login',
    canActivate: [databaseReadyGuard, guestOnlyGuard],
    loadComponent: () => import('@features/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () => import('@features/dashboard/dashboard.page').then((m) => m.DashboardPage),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () => import('@features/profile/profile.page').then((m) => m.ProfilePage),
  },
  {
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () => import('@features/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    path: 'database-management',
    canActivate: [authGuard],
    loadComponent: () =>
      import('@features/database-management/database-management.page').then(
        (m) => m.DatabaseManagementPage,
      ),
  },
  {
    path: 'overview',
    canActivate: [authGuard],
    loadComponent: () =>
      import('@features/shell-overview/shell-overview.page').then((m) => m.ShellOverviewPage),
  },
  {
    path: 'todos',
    canActivate: [authGuard],
    loadChildren: () => import('@features/todos/todos.routes').then((m) => m.TODOS_ROUTES),
  },
  {
    path: 'expenses',
    canActivate: [authGuard],
    loadChildren: () => import('@features/expenses/expenses.routes').then((m) => m.EXPENSES_ROUTES),
  },
  {
    path: '**',
    redirectTo: 'welcome',
  },
];
