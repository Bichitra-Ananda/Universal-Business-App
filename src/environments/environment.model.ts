/**
 * Compile-time environment configuration contract.
 *
 * Kept strictly free of secrets or hardcoded credentials; runtime secrets
 * and local keys are never embedded in frontend bundles.
 */
export interface AppEnvironment {
  /** True when built with the production configuration. */
  readonly production: boolean;
  /** Human-readable application display name. */
  readonly appName: string;
  /** Semantic application version displayed in UI and diagnostics. */
  readonly appVersion: string;
}
