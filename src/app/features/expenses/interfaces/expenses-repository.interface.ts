import { InjectionToken } from '@angular/core';
import {
  ExpenseCategory,
  ExpenseRecord,
  PaymentMethod,
  UpdateExpenseInput,
} from '../models/expense.model';

/**
 * Persistence payload used to insert a category record.
 */
export interface PersistCategoryRecord {
  readonly id: string;
  readonly ownerUserId: string;
  readonly name: string;
  readonly colorHex: string;
  readonly isDefault: boolean;
}

/**
 * Persistence payload used to insert an expense record.
 */
export interface PersistExpenseRecord {
  readonly id: string;
  readonly ownerUserId: string;
  readonly categoryId: string;
  readonly title: string;
  readonly amount: number;
  readonly expenseDate: string;
  readonly paymentMethod: PaymentMethod;
  readonly vendor: string;
  readonly notes: string;
  readonly receiptRef: string | null;
}

/**
 * Abstract repository contract for the Expenses Manager data layer.
 */
export interface ExpensesRepositoryContract {
  listCategories(ownerUserId: string): Promise<readonly ExpenseCategory[]>;
  seedDefaultCategories(
    ownerUserId: string,
    defaults: readonly { readonly id: string; readonly name: string; readonly colorHex: string }[],
  ): Promise<readonly ExpenseCategory[]>;
  createCategory(record: PersistCategoryRecord): Promise<ExpenseCategory>;
  updateCategory(
    id: string,
    ownerUserId: string,
    patch: { readonly name: string; readonly colorHex: string },
  ): Promise<ExpenseCategory | null>;
  deleteCategory(id: string, ownerUserId: string): Promise<boolean>;
  countExpensesByCategory(categoryId: string, ownerUserId: string): Promise<number>;
  findCategoryById(id: string, ownerUserId: string): Promise<ExpenseCategory | null>;
  listByOwner(ownerUserId: string): Promise<readonly ExpenseRecord[]>;
  findById(id: string, ownerUserId: string): Promise<ExpenseRecord | null>;
  create(record: PersistExpenseRecord): Promise<ExpenseRecord>;
  update(id: string, ownerUserId: string, patch: UpdateExpenseInput): Promise<ExpenseRecord | null>;
  delete(id: string, ownerUserId: string): Promise<boolean>;
}

/**
 * DI token decoupling `ExpensesService` from the concrete SQLite repository.
 */
export const EXPENSES_REPOSITORY = new InjectionToken<ExpensesRepositoryContract>(
  'EXPENSES_REPOSITORY',
);
