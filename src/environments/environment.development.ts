import { AppEnvironment } from './environment.model';

/**
 * Development environment configuration.
 * Replaces `environment.ts` during `development` builds via `angular.json`.
 */
export const environment: AppEnvironment = {
  production: false,
  appName: 'Universal Business App',
  appVersion: '0.1.0-dev',
};
