import { DatabaseMigration } from './migration.model';

/**
 * Core foundational schema migrations creating the 7 required initial tables:
 * `users`, `user_profiles`, `app_settings`, `app_metadata`,
 * `database_migrations`, `login_attempts`, and `audit_logs`.
 */
export const INITIAL_CORE_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 1,
    name: '001_initial_core_schema',
    description:
      'Create core authentication, profile, settings, metadata, migration tracking, login attempt, and audit log tables.',
    upSql: [
      `CREATE TABLE IF NOT EXISTS database_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        checksum TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        password_algo TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'owner',
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        failed_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts >= 0),
        locked_until TEXT NULL,
        last_login_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_user_id ON users (user_id);`,

      `CREATE TABLE IF NOT EXISTS user_profiles (
        id TEXT PRIMARY KEY,
        user_pk_id TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        business_name TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        phone TEXT NOT NULL DEFAULT '',
        job_title TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_pk_id) REFERENCES users (id) ON DELETE CASCADE
      );`,

      `CREATE TABLE IF NOT EXISTS app_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        value_type TEXT NOT NULL DEFAULT 'string',
        updated_by_user_id TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (updated_by_user_id) REFERENCES users (id) ON DELETE SET NULL
      );`,

      `CREATE TABLE IF NOT EXISTS app_metadata (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,

      `CREATE TABLE IF NOT EXISTS login_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_identifier TEXT NOT NULL,
        success INTEGER NOT NULL CHECK (success IN (0, 1)),
        failure_reason TEXT NULL,
        platform TEXT NOT NULL,
        attempted_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );`,

      `CREATE INDEX IF NOT EXISTS idx_login_attempts_user_time
        ON login_attempts (user_identifier, attempted_at DESC);`,

      `CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_user_id TEXT NULL,
        action TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NULL,
        details_json TEXT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (actor_user_id) REFERENCES users (id) ON DELETE SET NULL
      );`,

      `CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_time
        ON audit_logs (actor_user_id, created_at DESC);`,

      `CREATE INDEX IF NOT EXISTS idx_audit_logs_action
        ON audit_logs (action, created_at DESC);`,
    ],
  },
];
