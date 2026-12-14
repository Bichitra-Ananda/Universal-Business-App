/**
 * Payment instruments tracked for local business and personal expenses.
 */
export type PaymentMethod = 'cash' | 'card' | 'bank_transfer' | 'upi' | 'other';

/**
 * Expense category persisted in SQLite and scoped per user.
 */
export interface ExpenseCategory {
  readonly id: string;
  readonly ownerUserId: string;
  readonly name: string;
  readonly colorHex: string;
  readonly isDefault: boolean;
  readonly createdAt: string;
}

/**
 * Expense entry stored locally in SQLite and scoped by authenticated user.
 */
export interface ExpenseRecord {
  readonly id: string;
  readonly ownerUserId: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly categoryColorHex: string;
  readonly title: string;
  readonly amount: number;
  readonly expenseDate: string;
  readonly paymentMethod: PaymentMethod;
  readonly vendor: string;
  readonly notes: string;
  readonly receiptRef: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/**
 * Payload used when recording a new expense.
 */
export interface CreateExpenseInput {
  readonly categoryId: string;
  readonly title: string;
  readonly amount: number;
  readonly expenseDate: string;
  readonly paymentMethod: PaymentMethod;
  readonly vendor?: string;
  readonly notes?: string;
  readonly receiptRef?: string | null;
}

/**
 * Payload used when updating an existing expense.
 */
export interface UpdateExpenseInput {
  readonly categoryId?: string;
  readonly title?: string;
  readonly amount?: number;
  readonly expenseDate?: string;
  readonly paymentMethod?: PaymentMethod;
  readonly vendor?: string;
  readonly notes?: string;
  readonly receiptRef?: string | null;
}

/**
 * Client-side filter controls for the Expenses page.
 */
export interface ExpenseFilter {
  readonly search: string;
  readonly categoryId: string | 'all';
  readonly paymentMethod: PaymentMethod | 'all';
  readonly month: string | 'all';
}

/**
 * Aggregated spend summary computed from an owner's expense list.
 */
export interface ExpenseSummary {
  readonly totalAmount: number;
  readonly thisMonthAmount: number;
  readonly filteredAmount: number;
  readonly transactionCount: number;
  readonly topCategoryName: string | null;
}

/**
 * Per-category spending breakdown for reporting cards.
 */
export interface CategoryTotal {
  readonly categoryId: string;
  readonly categoryName: string;
  readonly colorHex: string;
  readonly totalAmount: number;
  readonly count: number;
  readonly percentage: number;
}
