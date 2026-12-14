import { DatabaseMigration } from '@core/database/migrations/migration.model';

/**
 * Additive schema migration (v2) introducing the `todos` table with owner FK and indexes.
 */
export const TODO_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 2,
    name: '002_todo_module_schema',
    description: 'Create user-scoped todos table with status, priority, due date, and indexes.',
    upSql: [
      `CREATE TABLE IF NOT EXISTS todos (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
        priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
        due_date TEXT NULL,
        completed_at TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE
      );`,
      `CREATE INDEX IF NOT EXISTS idx_todos_owner_status ON todos (owner_user_id, status);`,
      `CREATE INDEX IF NOT EXISTS idx_todos_due_date ON todos (due_date);`,
    ],
  },
];
