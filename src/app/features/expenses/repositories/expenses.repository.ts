import { Injectable } from '@angular/core';
import { BaseRepository } from '@core/database/repositories/base.repository';
import {
  ExpensesRepositoryContract,
  PersistCategoryRecord,
  PersistExpenseRecord,
} from '../interfaces/expenses-repository.interface';
import {
  ExpenseCategory,
  ExpenseRecord,
  PaymentMethod,
  UpdateExpenseInput,
} from '../models/expense.model';

interface CategoryRow extends Record<string, unknown> {
  readonly id: string;
  readonly owner_user_id: string;
  readonly name: string;
  readonly color_hex: string;
  readonly is_default: number;
  readonly created_at: string;
}

interface ExpenseJoinedRow extends Record<string, unknown> {
  readonly id: string;
  readonly owner_user_id: string;
  readonly category_id: string;
  readonly category_name: string;
  readonly category_color_hex: string;
  readonly title: string;
  readonly amount: number;
  readonly expense_date: string;
  readonly payment_method: PaymentMethod;
  readonly vendor: string;
  readonly notes: string;
  readonly receipt_ref: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Parameterized SQLite repository managing `expense_categories` and `expenses`
 * strictly scoped by `owner_user_id`.
 */
@Injectable()
export class ExpensesRepository extends BaseRepository implements ExpensesRepositoryContract {
  async listCategories(ownerUserId: string): Promise<readonly ExpenseCategory[]> {
    const rows = await this.queryAll<CategoryRow>(
      `SELECT id, owner_user_id, name, color_hex, is_default, created_at
       FROM expense_categories
       WHERE owner_user_id = ?
       ORDER BY is_default DESC, name COLLATE NOCASE ASC;`,
      [ownerUserId],
    );
    return rows.map((row) => this.mapCategory(row));
  }

  async seedDefaultCategories(
    ownerUserId: string,
    defaults: readonly { readonly id: string; readonly name: string; readonly colorHex: string }[],
  ): Promise<readonly ExpenseCategory[]> {
    const existing = await this.listCategories(ownerUserId);
    if (existing.length > 0) {
      return existing;
    }

    const now = this.nowIso();
    await this.transaction(async () => {
      for (const item of defaults) {
        await this.execute(
          `INSERT OR IGNORE INTO expense_categories (
            id, owner_user_id, name, color_hex, is_default, created_at
          ) VALUES (?, ?, ?, ?, 1, ?);`,
          [item.id, ownerUserId, item.name, item.colorHex, now],
        );
      }
    });

    return this.listCategories(ownerUserId);
  }

  async createCategory(record: PersistCategoryRecord): Promise<ExpenseCategory> {
    const now = this.nowIso();
    await this.execute(
      `INSERT INTO expense_categories (
        id, owner_user_id, name, color_hex, is_default, created_at
      ) VALUES (?, ?, ?, ?, ?, ?);`,
      [record.id, record.ownerUserId, record.name, record.colorHex, record.isDefault ? 1 : 0, now],
    );

    const created = await this.findCategoryById(record.id, record.ownerUserId);
    if (!created) {
      throw new Error('Failed to load newly created expense category.');
    }
    return created;
  }

  async updateCategory(
    id: string,
    ownerUserId: string,
    patch: { readonly name: string; readonly colorHex: string },
  ): Promise<ExpenseCategory | null> {
    const result = await this.execute(
      `UPDATE expense_categories
       SET name = ?, color_hex = ?
       WHERE id = ? AND owner_user_id = ?;`,
      [patch.name, patch.colorHex, id, ownerUserId],
    );
    if (result.changes === 0) {
      return null;
    }
    return this.findCategoryById(id, ownerUserId);
  }

  async deleteCategory(id: string, ownerUserId: string): Promise<boolean> {
    const result = await this.execute(
      `DELETE FROM expense_categories WHERE id = ? AND owner_user_id = ?;`,
      [id, ownerUserId],
    );
    return result.changes > 0;
  }

  async countExpensesByCategory(categoryId: string, ownerUserId: string): Promise<number> {
    const row = await this.queryOne<{ readonly total: number }>(
      `SELECT COUNT(*) AS total
       FROM expenses
       WHERE category_id = ? AND owner_user_id = ?;`,
      [categoryId, ownerUserId],
    );
    return Number(row?.total ?? 0);
  }

  async findCategoryById(id: string, ownerUserId: string): Promise<ExpenseCategory | null> {
    const row = await this.queryOne<CategoryRow>(
      `SELECT id, owner_user_id, name, color_hex, is_default, created_at
       FROM expense_categories
       WHERE id = ? AND owner_user_id = ?;`,
      [id, ownerUserId],
    );
    return row ? this.mapCategory(row) : null;
  }

  async listByOwner(ownerUserId: string): Promise<readonly ExpenseRecord[]> {
    const rows = await this.queryAll<ExpenseJoinedRow>(
      `SELECT e.id, e.owner_user_id, e.category_id,
              c.name AS category_name, c.color_hex AS category_color_hex,
              e.title, e.amount, e.expense_date, e.payment_method,
              e.vendor, e.notes, e.receipt_ref, e.created_at, e.updated_at
       FROM expenses e
       INNER JOIN expense_categories c ON c.id = e.category_id
       WHERE e.owner_user_id = ?
       ORDER BY e.expense_date DESC, e.created_at DESC;`,
      [ownerUserId],
    );
    return rows.map((row) => this.mapExpense(row));
  }

  async findById(id: string, ownerUserId: string): Promise<ExpenseRecord | null> {
    const row = await this.queryOne<ExpenseJoinedRow>(
      `SELECT e.id, e.owner_user_id, e.category_id,
              c.name AS category_name, c.color_hex AS category_color_hex,
              e.title, e.amount, e.expense_date, e.payment_method,
              e.vendor, e.notes, e.receipt_ref, e.created_at, e.updated_at
       FROM expenses e
       INNER JOIN expense_categories c ON c.id = e.category_id
       WHERE e.id = ? AND e.owner_user_id = ?;`,
      [id, ownerUserId],
    );
    return row ? this.mapExpense(row) : null;
  }

  async create(record: PersistExpenseRecord): Promise<ExpenseRecord> {
    const now = this.nowIso();
    await this.execute(
      `INSERT INTO expenses (
        id, owner_user_id, category_id, title, amount, expense_date,
        payment_method, vendor, notes, receipt_ref, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        record.id,
        record.ownerUserId,
        record.categoryId,
        record.title,
        record.amount,
        record.expenseDate,
        record.paymentMethod,
        record.vendor,
        record.notes,
        record.receiptRef,
        now,
        now,
      ],
    );

    const created = await this.findById(record.id, record.ownerUserId);
    if (!created) {
      throw new Error('Failed to read newly created expense record.');
    }
    return created;
  }

  async update(
    id: string,
    ownerUserId: string,
    patch: UpdateExpenseInput,
  ): Promise<ExpenseRecord | null> {
    const existing = await this.findById(id, ownerUserId);
    if (!existing) {
      return null;
    }

    const now = this.nowIso();
    await this.execute(
      `UPDATE expenses
       SET category_id = ?,
           title = ?,
           amount = ?,
           expense_date = ?,
           payment_method = ?,
           vendor = ?,
           notes = ?,
           receipt_ref = ?,
           updated_at = ?
       WHERE id = ? AND owner_user_id = ?;`,
      [
        patch.categoryId ?? existing.categoryId,
        patch.title ?? existing.title,
        patch.amount ?? existing.amount,
        patch.expenseDate ?? existing.expenseDate,
        patch.paymentMethod ?? existing.paymentMethod,
        patch.vendor ?? existing.vendor,
        patch.notes ?? existing.notes,
        patch.receiptRef !== undefined ? patch.receiptRef : existing.receiptRef,
        now,
        id,
        ownerUserId,
      ],
    );

    return this.findById(id, ownerUserId);
  }

  async delete(id: string, ownerUserId: string): Promise<boolean> {
    const result = await this.execute(`DELETE FROM expenses WHERE id = ? AND owner_user_id = ?;`, [
      id,
      ownerUserId,
    ]);
    return result.changes > 0;
  }

  private mapCategory(row: CategoryRow): ExpenseCategory {
    return {
      id: row.id,
      ownerUserId: row.owner_user_id,
      name: row.name,
      colorHex: row.color_hex,
      isDefault: row.is_default === 1,
      createdAt: row.created_at,
    };
  }

  private mapExpense(row: ExpenseJoinedRow): ExpenseRecord {
    return {
      id: row.id,
      ownerUserId: row.owner_user_id,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryColorHex: row.category_color_hex,
      title: row.title,
      amount: Number(row.amount),
      expenseDate: row.expense_date,
      paymentMethod: row.payment_method,
      vendor: row.vendor,
      notes: row.notes,
      receiptRef: row.receipt_ref,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
