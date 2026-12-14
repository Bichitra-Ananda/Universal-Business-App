import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { DatabaseService } from '../database/database.service';
import { NotificationService } from '../services/notification.service';
import { SessionService } from './session.service';

/**
 * Ensures the local database is open and validated before accessing DB-dependent routes
 * such as Registration or Login.
 */
export const databaseReadyGuard: CanActivateFn = () => {
  const databaseService = inject(DatabaseService);
  const notifications = inject(NotificationService);
  const router = inject(Router);

  if (databaseService.isReady()) {
    return true;
  }

  notifications.info('Create or open your local database before continuing.');
  return router.createUrlTree(['/welcome']);
};

/**
 * Protects authenticated routes.
 *
 * Verifies both local database readiness and an active non-expired session.
 * Unauthenticated navigation is redirected to `/login` with a validated safe `returnUrl`.
 */
export const authGuard: CanActivateFn = (_route, state) => {
  const databaseService = inject(DatabaseService);
  const sessionService = inject(SessionService);
  const notifications = inject(NotificationService);
  const router = inject(Router);

  if (!databaseService.isReady()) {
    notifications.info('Open your local database first.');
    return router.createUrlTree(['/welcome']);
  }

  if (sessionService.checkExpiration() && sessionService.touchActivity()) {
    return true;
  }

  const expiredReason = sessionService.lastExpiredReason();
  if (expiredReason) {
    notifications.warning(expiredReason, 'Session Expired');
    sessionService.clearExpiredReason();
  }

  const safeReturnUrl = isSafeInternalPath(state.url) ? state.url : undefined;
  return router.createUrlTree(['/login'], {
    queryParams:
      safeReturnUrl && safeReturnUrl !== '/login' ? { returnUrl: safeReturnUrl } : undefined,
  });
};

/**
 * Prevents signed-in users from landing back on guest-only Login/Registration pages.
 */
export const guestOnlyGuard: CanActivateFn = () => {
  const sessionService = inject(SessionService);
  const router = inject(Router);

  if (sessionService.checkExpiration()) {
    return router.createUrlTree(['/dashboard']);
  }

  return true;
};

/**
 * Validates that a post-login redirect URL is a strictly local relative route
 * (prevents open-redirect URLs like `//evil.com` or `https://...`).
 */
export function isSafeInternalPath(url: string | null | undefined): url is string {
  return Boolean(url && url.startsWith('/') && !url.startsWith('//'));
}
