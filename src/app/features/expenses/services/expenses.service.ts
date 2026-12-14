import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '@core/authentication/session.service';
import { DatabaseService } from '@core/database/database.service';
import { AuditLogRepository } from '@core/database/repositories/audit-log.repository';
import { AppError } from '@core/errors/app-error.model';
import { LoggerService } from '@core/logging/logger.service';
import { FileTransferService } from '@core/services/file-transfer.service';
import { EXPENSES_REPOSITORY } from '../interfaces/expenses-repository.interface';
import {
  CategoryTotal,
  CreateExpenseInput,
  ExpenseCategory,
  ExpenseFilter,
  ExpenseRecord,
  ExpenseSummary,
  UpdateExpenseInput,
} from '../models/expense.model';
import { validateCategoryName, validateExpenseInput } from '../validators/expense.validators';

const DEFAULT_EXPENSE_CATEGORY_SEED: readonly {
  readonly name: string;
  readonly colorHex: string;
}[] = [
  { name: 'Office Supplies', colorHex: '#2563eb' },
  { name: 'Utilities & Internet', colorHex: '#0891b2' },
  { name: 'Travel & Fuel', colorHex: '#d97706' },
  { name: 'Meals & Hospitality', colorHex: '#db2777' },
  { name: 'Software & Tools', colorHex: '#7c3aed' },
  { name: 'Inventory & Stock', colorHex: '#059669' },
  { name: 'Maintenance', colorHex: '#dc2626' },
  { name: 'Other', colorHex: '#475569' },
];

/**
 * Application service managing offline user-scoped Expenses, Categories,
 * reactive monthly KPIs, and safe CSV export.
 */
@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly repo = inject(EXPENSES_REPOSITORY);
  private readonly sessionService = inject(SessionService);
  private readonly databaseService = inject(DatabaseService);
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly fileTransfer = inject(FileTransferService);
  private readonly logger = inject(LoggerService);

  private readonly expensesSignal = signal<readonly ExpenseRecord[]>([]);
  private readonly categoriesSignal = signal<readonly ExpenseCategory[]>([]);
  private readonly loadingSignal = signal(false);
  private readonly filterSignal = signal<ExpenseFilter>({
    search: '',
    categoryId: 'all',
    paymentMethod: 'all',
    month: 'all',
  });

  /** Full list of expenses owned by the active user. */
  readonly expenses = this.expensesSignal.asReadonly();

  /** Categories belonging to the active user (seeded on first load). */
  readonly categories = this.categoriesSignal.asReadonly();

  /** Loading flag for async repository queries. */
  readonly loading = this.loadingSignal.asReadonly();

  /** Active filter controls. */
  readonly filter = this.filterSignal.asReadonly();

  /** Filtered expenses computed from `expenses` and `filter`. */
  readonly filteredExpenses = computed<readonly ExpenseRecord[]>(() => {
    const f = this.filterSignal();
    const search = f.search.trim().toLowerCase();

    return this.expensesSignal().filter((item) => {
      if (f.categoryId !== 'all' && item.categoryId !== f.categoryId) {
        return false;
      }
      if (f.paymentMethod !== 'all' && item.paymentMethod !== f.paymentMethod) {
        return false;
      }
      if (f.month !== 'all' && !item.expenseDate.startsWith(f.month)) {
        return false;
      }
      if (search) {
        const haystacks = [item.title, item.vendor, item.notes, item.categoryName];
        const matched = haystacks.some((val) => val.toLowerCase().includes(search));
        if (!matched) {
          return false;
        }
      }
      return true;
    });
  });

  /** High-level financial summary across all and filtered transactions. */
  readonly summary = computed<ExpenseSummary>(() => {
    const all = this.expensesSignal();
    const filtered = this.filteredExpenses();
    const currentMonth = new Date().toISOString().slice(0, 7);

    let totalAmount = 0;
    let thisMonthAmount = 0;
    const categorySums = new Map<string, number>();

    for (const item of all) {
      totalAmount += item.amount;
      if (item.expenseDate.startsWith(currentMonth)) {
        thisMonthAmount += item.amount;
      }
      categorySums.set(item.categoryName, (categorySums.get(item.categoryName) ?? 0) + item.amount);
    }

    let filteredAmount = 0;
    for (const item of filtered) {
      filteredAmount += item.amount;
    }

    let topCategoryName: string | null = null;
    let maxCatSum = -1;
    for (const [catName, sum] of categorySums.entries()) {
      if (sum > maxCatSum) {
        maxCatSum = sum;
        topCategoryName = catName;
      }
    }

    return {
      totalAmount: roundCurrency(totalAmount),
      thisMonthAmount: roundCurrency(thisMonthAmount),
      filteredAmount: roundCurrency(filteredAmount),
      transactionCount: all.length,
      topCategoryName,
    };
  });

  /** Spending totals grouped by category for the currently filtered view. */
  readonly categoryTotals = computed<readonly CategoryTotal[]>(() => {
    const list = this.filteredExpenses();
    const grandTotal = list.reduce((acc, item) => acc + item.amount, 0);
    const buckets = new Map<
      string,
      { categoryId: string; categoryName: string; colorHex: string; total: number; count: number }
    >();

    for (const item of list) {
      const existing = buckets.get(item.categoryId);
      if (existing) {
        existing.total += item.amount;
        existing.count += 1;
      } else {
        buckets.set(item.categoryId, {
          categoryId: item.categoryId,
          categoryName: item.categoryName,
          colorHex: item.categoryColorHex,
          total: item.amount,
          count: 1,
        });
      }
    }

    return Array.from(buckets.values())
      .sort((a, b) => b.total - a.total)
      .map((entry) => ({
        categoryId: entry.categoryId,
        categoryName: entry.categoryName,
        colorHex: entry.colorHex,
        totalAmount: roundCurrency(entry.total),
        count: entry.count,
        percentage: grandTotal > 0 ? Math.round((entry.total / grandTotal) * 100) : 0,
      }));
  });

  /** Available `YYYY-MM` months present in the user's ledger. */
  readonly availableMonths = computed<readonly string[]>(() => {
    const months = new Set<string>();
    for (const item of this.expensesSignal()) {
      months.add(item.expenseDate.slice(0, 7));
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  });

  /**
   * Loads categories (seeding defaults if none exist) and expense rows for the signed-in user.
   */
  async loadExpenses(): Promise<void> {
    if (!this.databaseService.isReady()) {
      this.expensesSignal.set([]);
      this.categoriesSignal.set([]);
      return;
    }

    const ownerUserId = this.sessionService.session()?.userPkId;
    if (!ownerUserId) {
      this.expensesSignal.set([]);
      this.categoriesSignal.set([]);
      return;
    }

    this.loadingSignal.set(true);
    try {
      const seededDefaults = DEFAULT_EXPENSE_CATEGORY_SEED.map((item) => ({
        id: crypto.randomUUID(),
        name: item.name,
        colorHex: item.colorHex,
      }));
      const categories = await this.repo.seedDefaultCategories(ownerUserId, seededDefaults);
      const records = await this.repo.listByOwner(ownerUserId);
      this.categoriesSignal.set(categories);
      this.expensesSignal.set(records);
    } catch (error) {
      this.logger.error('ExpensesService', 'Failed to load expenses from local database.', {
        message: error instanceof Error ? error.message : String(error),
      });
      throw error;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  /**
   * Updates one or more filter properties.
   */
  setFilter(patch: Partial<ExpenseFilter>): void {
    this.filterSignal.update((current) => ({ ...current, ...patch }));
  }

  /**
   * Clears all search/filter controls back to defaults.
   */
  resetFilter(): void {
    this.filterSignal.set({
      search: '',
      categoryId: 'all',
      paymentMethod: 'all',
      month: 'all',
    });
  }

  /**
   * Validates and persists a new expense owned by the current authenticated user.
   */
  async createExpense(input: CreateExpenseInput): Promise<ExpenseRecord> {
    const ownerUserId = this.requireOwnerId();
    const validation = validateExpenseInput(input);
    if (!validation.valid || !validation.normalized) {
      throw new AppError('VALIDATION_ERROR', validation.error ?? 'Invalid expense details.');
    }

    const category = await this.repo.findCategoryById(
      validation.normalized.categoryId,
      ownerUserId,
    );
    if (!category) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Selected expense category does not belong to your account.',
      );
    }

    const id = generateId('exp');
    const created = await this.repo.create({
      id,
      ownerUserId,
      categoryId: validation.normalized.categoryId,
      title: validation.normalized.title,
      amount: validation.normalized.amount,
      expenseDate: validation.normalized.expenseDate,
      paymentMethod: validation.normalized.paymentMethod,
      vendor: validation.normalized.vendor,
      notes: validation.normalized.notes,
      receiptRef: validation.normalized.receiptRef,
    });

    this.expensesSignal.set(await this.repo.listByOwner(ownerUserId));
    await this.auditRepo.record({
      actorUserId: ownerUserId,
      action: 'EXPENSE_CREATED',
      entityType: 'expense',
      entityId: created.id,
      details: { title: created.title, amount: created.amount, category: created.categoryName },
    });

    return created;
  }

  /**
   * Validates and updates an existing expense owned by the active user.
   */
  async updateExpense(id: string, patch: UpdateExpenseInput): Promise<ExpenseRecord> {
    const ownerUserId = this.requireOwnerId();
    const existing = await this.repo.findById(id, ownerUserId);
    if (!existing) {
      throw new AppError('VALIDATION_ERROR', 'Expense record was not found.');
    }

    const merged: CreateExpenseInput = {
      categoryId: patch.categoryId ?? existing.categoryId,
      title: patch.title ?? existing.title,
      amount: patch.amount ?? existing.amount,
      expenseDate: patch.expenseDate ?? existing.expenseDate,
      paymentMethod: patch.paymentMethod ?? existing.paymentMethod,
      vendor: patch.vendor !== undefined ? patch.vendor : existing.vendor,
      notes: patch.notes !== undefined ? patch.notes : existing.notes,
      receiptRef: patch.receiptRef !== undefined ? patch.receiptRef : existing.receiptRef,
    };

    const validation = validateExpenseInput(merged);
    if (!validation.valid || !validation.normalized) {
      throw new AppError('VALIDATION_ERROR', validation.error ?? 'Invalid expense update.');
    }

    const category = await this.repo.findCategoryById(
      validation.normalized.categoryId,
      ownerUserId,
    );
    if (!category) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Selected expense category does not belong to your account.',
      );
    }

    const updated = await this.repo.update(id, ownerUserId, {
      categoryId: validation.normalized.categoryId,
      title: validation.normalized.title,
      amount: validation.normalized.amount,
      expenseDate: validation.normalized.expenseDate,
      paymentMethod: validation.normalized.paymentMethod,
      vendor: validation.normalized.vendor,
      notes: validation.normalized.notes,
      receiptRef: validation.normalized.receiptRef,
    });
    if (!updated) {
      throw new AppError('DATABASE_ERROR', 'Expense record could not be updated.');
    }

    this.expensesSignal.set(await this.repo.listByOwner(ownerUserId));
    await this.auditRepo.record({
      actorUserId: ownerUserId,
      action: 'EXPENSE_UPDATED',
      entityType: 'expense',
      entityId: updated.id,
      details: { title: updated.title, amount: updated.amount },
    });

    return updated;
  }

  /**
   * Deletes an expense record owned by the current authenticated user.
   */
  async deleteExpense(id: string): Promise<boolean> {
    const ownerUserId = this.requireOwnerId();
    const existing = await this.repo.findById(id, ownerUserId);
    if (!existing) {
      return false;
    }

    const deleted = await this.repo.delete(id, ownerUserId);
    if (deleted) {
      this.expensesSignal.update((list) => list.filter((item) => item.id !== id));
      await this.auditRepo.record({
        actorUserId: ownerUserId,
        action: 'EXPENSE_DELETED',
        entityType: 'expense',
        entityId: id,
        details: { title: existing.title, amount: existing.amount },
      });
    }
    return deleted;
  }

  /**
   * Creates a custom expense category for the signed-in user.
   */
  async createCategory(name: string, colorHex = '#2563eb'): Promise<ExpenseCategory> {
    const ownerUserId = this.requireOwnerId();
    const validation = validateCategoryName(name, colorHex);
    if (!validation.valid || !validation.normalized) {
      throw new AppError('VALIDATION_ERROR', validation.error ?? 'Invalid category details.');
    }

    const duplicate = this.categoriesSignal().some(
      (cat) => cat.name.toLowerCase() === validation.normalized!.name.toLowerCase(),
    );
    if (duplicate) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Category "${validation.normalized.name}" already exists.`,
      );
    }

    const created = await this.repo.createCategory({
      id: generateId('expcat'),
      ownerUserId,
      name: validation.normalized.name,
      colorHex: validation.normalized.colorHex,
      isDefault: false,
    });

    this.categoriesSignal.set(await this.repo.listCategories(ownerUserId));
    await this.auditRepo.record({
      actorUserId: ownerUserId,
      action: 'EXPENSE_CATEGORY_CREATED',
      entityType: 'expense_category',
      entityId: created.id,
      details: { name: created.name },
    });

    return created;
  }

  /**
   * Renames or recolors an existing expense category owned by the active user.
   */
  async updateCategory(id: string, name: string, colorHex: string): Promise<ExpenseCategory> {
    const ownerUserId = this.requireOwnerId();
    const existing = await this.repo.findCategoryById(id, ownerUserId);
    if (!existing) {
      throw new AppError('VALIDATION_ERROR', 'Expense category was not found.');
    }

    const validation = validateCategoryName(name, colorHex);
    if (!validation.valid || !validation.normalized) {
      throw new AppError('VALIDATION_ERROR', validation.error ?? 'Invalid category details.');
    }

    const duplicate = this.categoriesSignal().some(
      (cat) =>
        cat.id !== id && cat.name.toLowerCase() === validation.normalized!.name.toLowerCase(),
    );
    if (duplicate) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Category "${validation.normalized.name}" already exists.`,
      );
    }

    const updated = await this.repo.updateCategory(id, ownerUserId, {
      name: validation.normalized.name,
      colorHex: validation.normalized.colorHex,
    });
    if (!updated) {
      throw new AppError('DATABASE_ERROR', 'Unable to update expense category.');
    }

    const [categories, expenses] = await Promise.all([
      this.repo.listCategories(ownerUserId),
      this.repo.listByOwner(ownerUserId),
    ]);
    this.categoriesSignal.set(categories);
    this.expensesSignal.set(expenses);

    await this.auditRepo.record({
      actorUserId: ownerUserId,
      action: 'EXPENSE_CATEGORY_UPDATED',
      entityType: 'expense_category',
      entityId: updated.id,
      details: { name: updated.name, colorHex: updated.colorHex },
    });

    return updated;
  }

  /**
   * Deletes an unused expense category owned by the signed-in user.
   * Rejects deletion if expenses reference the category or if it is the last remaining category.
   */
  async deleteCategory(id: string): Promise<boolean> {
    const ownerUserId = this.requireOwnerId();
    const existing = await this.repo.findCategoryById(id, ownerUserId);
    if (!existing) {
      return false;
    }

    if (this.categoriesSignal().length <= 1) {
      throw new AppError(
        'VALIDATION_ERROR',
        'At least one expense category must remain available.',
      );
    }

    const usageCount = await this.repo.countExpensesByCategory(id, ownerUserId);
    if (usageCount > 0) {
      throw new AppError(
        'VALIDATION_ERROR',
        `Cannot delete "${existing.name}" because ${usageCount} expense(s) still use it. Reassign or delete those expenses first.`,
      );
    }

    const deleted = await this.repo.deleteCategory(id, ownerUserId);
    if (deleted) {
      this.categoriesSignal.set(await this.repo.listCategories(ownerUserId));
      await this.auditRepo.record({
        actorUserId: ownerUserId,
        action: 'EXPENSE_CATEGORY_DELETED',
        entityType: 'expense_category',
        entityId: id,
        details: { name: existing.name },
      });
    }

    return deleted;
  }

  /**
   * Exports the currently filtered expenses list as an RFC 4180 CSV file
   * (with formula-injection neutralization) using `FileTransferService`.
   */
  async exportCsv(): Promise<boolean> {
    const ownerUserId = this.requireOwnerId();
    const rows = this.filteredExpenses();
    const header = [
      'Date',
      'Title',
      'Category',
      'Amount',
      'Payment Method',
      'Vendor',
      'Receipt Ref',
      'Notes',
    ].join(',');

    const lines = rows.map((item) =>
      [
        item.expenseDate,
        item.title,
        item.categoryName,
        item.amount.toFixed(2),
        item.paymentMethod,
        item.vendor,
        item.receiptRef ?? '',
        item.notes,
      ]
        .map((cell) => sanitizeCsvCell(cell))
        .join(','),
    );

    const csvContent = `${[header, ...lines].join('\r\n')}\r\n`;
    const dateStamp = new Date().toISOString().slice(0, 10);
    const saved = await this.fileTransfer.downloadFile(
      `uba-expenses-${dateStamp}.csv`,
      csvContent,
      'text/csv;charset=utf-8',
    );

    if (saved) {
      await this.auditRepo.record({
        actorUserId: ownerUserId,
        action: 'EXPENSES_EXPORTED_CSV',
        entityType: 'expense',
        entityId: null,
        details: { rowCount: rows.length },
      });
    }

    return saved;
  }

  /** Clears in-memory reactive state (called on logout or DB switch). */
  clearState(): void {
    this.expensesSignal.set([]);
    this.categoriesSignal.set([]);
    this.resetFilter();
  }

  private requireOwnerId(): string {
    if (!this.databaseService.isReady()) {
      throw new AppError('DATABASE_ERROR', 'Local database is not open.');
    }
    const ownerUserId = this.sessionService.session()?.userPkId;
    if (!ownerUserId) {
      throw new AppError('AUTH_ERROR', 'Please sign in to manage expenses.');
    }
    return ownerUserId;
  }
}

function generateId(prefix: string): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `${prefix}_${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Escapes CSV values per RFC 4180 and neutralizes spreadsheet formula prefixes.
 */
function sanitizeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}
