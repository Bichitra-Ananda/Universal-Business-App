import { Routes } from '@angular/router';
import { authGuard, databaseReadyGuard, guestOnlyGuard } from '@core/authentication/auth.guards';

/**
 * Top-level lazy-loaded application route table.
 *
 * Public bootstrap: `/welcome`
 * Guest-only DB-protected routes: `/register`, `/login`
 * Authenticated routes: `/overview` (Phase 5 expands with `/dashboard`, `/profile`,
 * `/settings`, `/database-management`).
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
    path: 'overview',
    canActivate: [authGuard],
    loadComponent: () =>
      import('@features/shell-overview/shell-overview.page').then((m) => m.ShellOverviewPage),
  },
  {
    path: '**',
    redirectTo: 'welcome',
  },
];
