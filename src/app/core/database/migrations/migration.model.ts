import { InjectionToken } from '@angular/core';

/**
 * Forward-only, non-destructive database schema migration definition.
 *
 * Rules:
 * - Versions must be strictly positive unique integers across all core and module migrations.
 * - Never drop tables or delete existing user data during schema upgrades.
 */
export interface DatabaseMigration {
  /** Monotonic positive schema version number. */
  readonly version: number;
  /** Unique human-readable migration identifier (e.g., `'001_initial_core_schema'`). */
  readonly name: string;
  /** Concise summary of schema additions or alterations. */
  readonly description: string;
  /** Ordered list of SQL DDL statements executed atomically inside a transaction. */
  readonly upSql: readonly string[];
}

/**
 * Multi-provider DI token allowing future business modules to register
 * their own additive migrations alongside the core schema.
 */
export const DATABASE_MIGRATIONS = new InjectionToken<readonly DatabaseMigration[]>(
  'DATABASE_MIGRATIONS',
);
