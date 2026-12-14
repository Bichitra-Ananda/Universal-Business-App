import { DatabaseMigration } from '@core/database/migrations/migration.model';

/**
 * Additive schema migration (v3) introducing `expense_categories` and `expenses` tables.
 *
 * Security & Integrity:
 * - Both tables reference `users(id)` with `ON DELETE CASCADE`.
 * - Enforces positive amounts (`amount > 0`) at the SQLite constraint level.
 * - Preserves all existing tables and data cleanly (`IF NOT EXISTS`).
 */
export const EXPENSES_MIGRATIONS: readonly DatabaseMigration[] = [
  {
    version: 3,
    name: '003_expenses_module_schema',
    description: 'Create expense_categories and expenses tables with relational indexes.',
    upSql: [
      `CREATE TABLE IF NOT EXISTS expense_categories (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        name TEXT NOT NULL,
        color_hex TEXT NOT NULL DEFAULT '#2563eb',
        is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
        created_at TEXT NOT NULL,
        FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE,
        UNIQUE (owner_user_id, name)
      );`,
      `CREATE TABLE IF NOT EXISTS expenses (
        id TEXT PRIMARY KEY,
        owner_user_id TEXT NOT NULL,
        category_id TEXT NOT NULL,
        title TEXT NOT NULL,
        amount REAL NOT NULL CHECK (amount > 0),
        expense_date TEXT NOT NULL,
        payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'card', 'bank_transfer', 'upi', 'other')),
        vendor TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        receipt_ref TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE CASCADE,
        FOREIGN KEY (category_id) REFERENCES expense_categories (id) ON DELETE RESTRICT
      );`,
      `CREATE INDEX IF NOT EXISTS idx_expense_categories_owner ON expense_categories (owner_user_id, name);`,
      `CREATE INDEX IF NOT EXISTS idx_expenses_owner_date ON expenses (owner_user_id, expense_date DESC);`,
      `CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses (category_id);`,
    ],
  },
];
