import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AppError } from '@core/errors/app-error.model';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { NotificationService } from '@core/services/notification.service';
import { PageLayoutComponent } from '@layout/page-layout/page-layout.component';
import { ButtonComponent } from '@shared/components/button/button.component';
import { DialogComponent } from '@shared/components/dialog/dialog.component';
import { InputComponent } from '@shared/components/input/input.component';
import { SelectComponent, SelectOption } from '@shared/components/select/select.component';
import { StateMessageComponent } from '@shared/components/state-message/state-message.component';
import { AppCurrencyPipe } from '@shared/pipes/app-currency.pipe';
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { ExpenseCategory, ExpenseRecord, PaymentMethod } from '../models/expense.model';
import { ExpensesService } from '../services/expenses.service';
import { expenseIsoDateValidator, positiveAmountValidator } from '../validators/expense.validators';

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
  upi: 'UPI / Instant',
  other: 'Other',
};

/**
 * Offline Expenses Manager screen supporting CRUD, custom categories,
 * monthly filtering, category breakdown, and CSV export.
 */
@Component({
  selector: 'uba-expenses-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageLayoutComponent,
    ButtonComponent,
    InputComponent,
    SelectComponent,
    DialogComponent,
    StateMessageComponent,
    AppCurrencyPipe,
    AppDatePipe,
  ],
  template: `
    <uba-page-layout
      title="Expenses Manager"
      subtitle="Track business expenses, categorize spending, and export reports offline."
      [loading]="expensesService.loading() && expensesService.expenses().length === 0"
      [errorMessage]="loadError()"
      (retry)="refresh()"
    >
      <div page-actions class="uba-expenses__row-actions">
        <uba-button
          variant="secondary"
          size="sm"
          [disabled]="expensesService.filteredExpenses().length === 0 || exporting()"
          (clicked)="onExportCsv()"
        >
          {{ exporting() ? 'Exporting...' : 'Export CSV' }}
        </uba-button>
        <uba-button variant="secondary" size="sm" (clicked)="openCategoryDialog()">
          Manage Categories
        </uba-button>
        <uba-button variant="primary" size="sm" (clicked)="openCreateDialog()">
          Add Expense
        </uba-button>
      </div>

      <div class="uba-expenses__kpis">
        <article class="uba-card uba-expenses__kpi">
          <span class="uba-expenses__kpi-label">All-Time Spend</span>
          <strong class="uba-expenses__kpi-value">
            {{ expensesService.summary().totalAmount | ubaCurrency }}
          </strong>
        </article>
        <article class="uba-card uba-expenses__kpi">
          <span class="uba-expenses__kpi-label">This Month</span>
          <strong class="uba-expenses__kpi-value">
            {{ expensesService.summary().thisMonthAmount | ubaCurrency }}
          </strong>
        </article>
        <article class="uba-card uba-expenses__kpi">
          <span class="uba-expenses__kpi-label">Filtered Total</span>
          <strong class="uba-expenses__kpi-value">
            {{ expensesService.summary().filteredAmount | ubaCurrency }}
          </strong>
        </article>
        <article class="uba-card uba-expenses__kpi">
          <span class="uba-expenses__kpi-label">Transactions</span>
          <strong class="uba-expenses__kpi-value">
            {{ expensesService.summary().transactionCount }}
          </strong>
        </article>
      </div>

      <section class="uba-card">
        <form [formGroup]="filterForm" class="uba-expenses__filters">
          <uba-input
            formControlName="search"
            type="search"
            label="Search Expenses"
            placeholder="Title, vendor, or category..."
          />
          <uba-select
            formControlName="categoryId"
            label="Category"
            [options]="categoryFilterOptions()"
          />
          <uba-select
            formControlName="paymentMethod"
            label="Payment Method"
            [options]="paymentFilterOptions"
          />
          <uba-select formControlName="month" label="Month" [options]="monthFilterOptions()" />
        </form>
      </section>

      @if (expensesService.filteredExpenses().length === 0) {
        <section class="uba-card">
          <uba-state-message
            tone="empty"
            title="No matching expenses"
            [description]="
              expensesService.expenses().length === 0
                ? 'Record your first offline business expense to build your local ledger.'
                : 'No expenses match your active filters.'
            "
            [actionLabel]="
              expensesService.expenses().length === 0 ? 'Add Expense' : 'Clear Filters'
            "
            (actionClicked)="
              expensesService.expenses().length === 0 ? openCreateDialog() : resetFilters()
            "
          />
        </section>
      } @else {
        <div class="uba-expenses__content-grid">
          <section class="uba-card uba-expenses__table-wrap" aria-label="Expenses ledger">
            <table class="uba-expenses__table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Expense</th>
                  <th>Category</th>
                  <th>Payment</th>
                  <th class="uba-expenses__amount-col">Amount</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (item of expensesService.filteredExpenses(); track item.id) {
                  <tr>
                    <td>{{ item.expenseDate | ubaDate }}</td>
                    <td>
                      <div class="uba-expenses__title-cell">
                        <strong>{{ item.title }}</strong>
                        @if (item.vendor || item.receiptRef) {
                          <span class="uba-expenses__sub">
                            {{ item.vendor || 'No vendor' }}
                            @if (item.receiptRef) {
                              • Ref: {{ item.receiptRef }}
                            }
                          </span>
                        }
                      </div>
                    </td>
                    <td>
                      <span class="uba-expenses__cat-pill">
                        <span
                          class="uba-expenses__dot"
                          [style.background-color]="item.categoryColorHex"
                        ></span>
                        {{ item.categoryName }}
                      </span>
                    </td>
                    <td>{{ paymentLabel(item.paymentMethod) }}</td>
                    <td class="uba-expenses__amount-col">{{ item.amount | ubaCurrency }}</td>
                    <td>
                      <div class="uba-expenses__row-actions">
                        <uba-button variant="ghost" size="sm" (clicked)="openEditDialog(item)">
                          Edit
                        </uba-button>
                        <uba-button variant="danger" size="sm" (clicked)="confirmDelete(item)">
                          Delete
                        </uba-button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </section>

          <aside class="uba-card uba-expenses__breakdown">
            <h3 class="uba-expenses__section-title">Category Breakdown</h3>
            @for (cat of expensesService.categoryTotals(); track cat.categoryId) {
              <div class="uba-expenses__cat-row">
                <div class="uba-expenses__cat-meta">
                  <span>{{ cat.categoryName }} ({{ cat.count }})</span>
                  <strong>{{ cat.totalAmount | ubaCurrency }} • {{ cat.percentage }}%</strong>
                </div>
                <div class="uba-expenses__bar-track">
                  <div
                    class="uba-expenses__bar-fill"
                    [style.width.%]="cat.percentage"
                    [style.background-color]="cat.colorHex"
                  ></div>
                </div>
              </div>
            }
          </aside>
        </div>
      }

      <uba-dialog
        [open]="dialogOpen()"
        [title]="editingId() ? 'Edit Expense' : 'Record Expense'"
        (closed)="closeDialog()"
      >
        <form [formGroup]="expenseForm" (ngSubmit)="saveExpense()" class="uba-expenses__form">
          <uba-input
            formControlName="title"
            label="Expense Title"
            placeholder="e.g., Printer toner cartridge"
            [required]="true"
            [errorMessage]="titleError()"
          />

          <div class="uba-expenses__form-row">
            <uba-input
              formControlName="amount"
              type="number"
              label="Amount"
              placeholder="0.00"
              [required]="true"
              [errorMessage]="amountError()"
            />
            <uba-input
              formControlName="expenseDate"
              type="date"
              label="Expense Date"
              [required]="true"
              [errorMessage]="dateError()"
            />
          </div>

          <div class="uba-expenses__form-row">
            <uba-select
              formControlName="categoryId"
              label="Category"
              [required]="true"
              [options]="categoryFormOptions()"
            />
            <uba-select
              formControlName="paymentMethod"
              label="Payment Method"
              [required]="true"
              [options]="paymentFormOptions"
            />
          </div>

          <div class="uba-expenses__form-row">
            <uba-input
              formControlName="vendor"
              label="Vendor / Payee"
              placeholder="Optional vendor name"
            />
            <uba-input
              formControlName="receiptRef"
              label="Receipt / Invoice Ref"
              placeholder="Optional receipt #"
            />
          </div>

          <uba-input formControlName="notes" label="Notes" placeholder="Optional details or memo" />

          <div class="uba-expenses__dialog-actions">
            <uba-button variant="secondary" type="button" (clicked)="closeDialog()">
              Cancel
            </uba-button>
            <uba-button variant="primary" type="submit" [disabled]="saving()">
              {{ saving() ? 'Saving...' : editingId() ? 'Save Changes' : 'Add Expense' }}
            </uba-button>
          </div>
        </form>
      </uba-dialog>

      <uba-dialog
        [open]="categoryDialogOpen()"
        [title]="editingCategoryId() ? 'Edit Expense Category' : 'Manage Expense Categories'"
        (closed)="closeCategoryDialog()"
      >
        <form [formGroup]="categoryForm" (ngSubmit)="saveCategory()" class="uba-expenses__form">
          <div class="uba-expenses__form-row">
            <uba-input
              formControlName="name"
              label="Category Name"
              placeholder="e.g., Marketing & Ads"
              [required]="true"
              [errorMessage]="categoryNameError()"
            />
            <uba-select formControlName="colorHex" label="Badge Color" [options]="colorOptions" />
          </div>
          <div class="uba-expenses__dialog-actions">
            @if (editingCategoryId()) {
              <uba-button variant="ghost" type="button" (clicked)="cancelCategoryEdit()">
                Cancel Edit
              </uba-button>
            }
            <uba-button variant="secondary" type="button" (clicked)="closeCategoryDialog()">
              Close
            </uba-button>
            <uba-button variant="primary" type="submit" [disabled]="savingCategory()">
              {{
                savingCategory()
                  ? 'Saving...'
                  : editingCategoryId()
                    ? 'Update Category'
                    : 'Add Category'
              }}
            </uba-button>
          </div>
        </form>

        <div class="uba-expenses__cat-manage-list" aria-label="Existing expense categories">
          @for (cat of expensesService.categories(); track cat.id) {
            <div class="uba-expenses__cat-manage-row">
              <span class="uba-expenses__cat-pill">
                <span class="uba-expenses__dot" [style.background-color]="cat.colorHex"></span>
                {{ cat.name }}
              </span>
              <div class="uba-expenses__row-actions">
                <uba-button variant="ghost" size="sm" (clicked)="startEditCategory(cat)">
                  Edit
                </uba-button>
                <uba-button
                  variant="danger"
                  size="sm"
                  [disabled]="expensesService.categories().length <= 1"
                  (clicked)="confirmDeleteCategory(cat)"
                >
                  Delete
                </uba-button>
              </div>
            </div>
          }
        </div>
      </uba-dialog>
    </uba-page-layout>
  `,
  styleUrl: './expenses.page.scss',
})
export class ExpensesPage implements OnInit {
  readonly expensesService = inject(ExpensesService);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(NotificationService);
  private readonly confirmDialog = inject(ConfirmationDialogService);

  readonly loadError = signal<string | null>(null);
  readonly dialogOpen = signal(false);
  readonly categoryDialogOpen = signal(false);
  readonly editingId = signal<string | null>(null);
  readonly editingCategoryId = signal<string | null>(null);
  readonly saving = signal(false);
  readonly savingCategory = signal(false);
  readonly exporting = signal(false);

  readonly categoryFormOptions = computed<readonly SelectOption[]>(() =>
    this.expensesService.categories().map((cat) => ({
      value: cat.id,
      label: cat.name,
    })),
  );

  readonly categoryFilterOptions = computed<readonly SelectOption[]>(() => [
    { value: 'all', label: 'All Categories' },
    ...this.categoryFormOptions(),
  ]);

  readonly monthFilterOptions = computed<readonly SelectOption[]>(() => [
    { value: 'all', label: 'All Months' },
    ...this.expensesService.availableMonths().map((m) => ({ value: m, label: m })),
  ]);

  readonly paymentFilterOptions: readonly SelectOption[] = [
    { value: 'all', label: 'All Methods' },
    { value: 'cash', label: 'Cash' },
    { value: 'card', label: 'Card' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
    { value: 'upi', label: 'UPI / Instant' },
    { value: 'other', label: 'Other' },
  ];

  readonly paymentFormOptions: readonly SelectOption[] = this.paymentFilterOptions.slice(1);

  readonly colorOptions: readonly SelectOption[] = [
    { value: '#2563eb', label: 'Royal Blue' },
    { value: '#059669', label: 'Emerald Green' },
    { value: '#d97706', label: 'Amber Gold' },
    { value: '#7c3aed', label: 'Violet' },
    { value: '#db2777', label: 'Rose Pink' },
    { value: '#0891b2', label: 'Cyan Teal' },
    { value: '#dc2626', label: 'Crimson Red' },
    { value: '#475569', label: 'Slate Gray' },
  ];

  readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    categoryId: ['all'],
    paymentMethod: ['all' as PaymentMethod | 'all'],
    month: ['all'],
  });

  readonly expenseForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    amount: ['', [Validators.required, positiveAmountValidator()]],
    expenseDate: [todayIso(), [Validators.required, expenseIsoDateValidator()]],
    categoryId: ['', [Validators.required]],
    paymentMethod: ['cash' as PaymentMethod, [Validators.required]],
    vendor: ['', [Validators.maxLength(120)]],
    receiptRef: ['', [Validators.maxLength(200)]],
    notes: ['', [Validators.maxLength(1000)]],
  });

  readonly categoryForm = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(48)]],
    colorHex: ['#2563eb', [Validators.required]],
  });

  constructor() {
    this.filterForm.valueChanges.subscribe((values) => {
      this.expensesService.setFilter({
        search: values.search ?? '',
        categoryId: values.categoryId ?? 'all',
        paymentMethod: values.paymentMethod ?? 'all',
        month: values.month ?? 'all',
      });
    });
  }

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  async refresh(): Promise<void> {
    this.loadError.set(null);
    try {
      await this.expensesService.loadExpenses();
    } catch (error) {
      this.loadError.set(
        error instanceof Error ? error.message : 'Unable to load expense records.',
      );
    }
  }

  resetFilters(): void {
    this.filterForm.reset({
      search: '',
      categoryId: 'all',
      paymentMethod: 'all',
      month: 'all',
    });
  }

  paymentLabel(method: PaymentMethod): string {
    return PAYMENT_LABELS[method] ?? method;
  }

  openCreateDialog(): void {
    const defaultCategoryId = this.expensesService.categories()[0]?.id ?? '';
    this.editingId.set(null);
    this.expenseForm.reset({
      title: '',
      amount: '',
      expenseDate: todayIso(),
      categoryId: defaultCategoryId,
      paymentMethod: 'cash',
      vendor: '',
      receiptRef: '',
      notes: '',
    });
    this.dialogOpen.set(true);
  }

  openEditDialog(item: ExpenseRecord): void {
    this.editingId.set(item.id);
    this.expenseForm.reset({
      title: item.title,
      amount: item.amount.toString(),
      expenseDate: item.expenseDate,
      categoryId: item.categoryId,
      paymentMethod: item.paymentMethod,
      vendor: item.vendor,
      receiptRef: item.receiptRef ?? '',
      notes: item.notes,
    });
    this.dialogOpen.set(true);
  }

  closeDialog(): void {
    this.dialogOpen.set(false);
  }

  openCategoryDialog(): void {
    this.cancelCategoryEdit();
    this.categoryDialogOpen.set(true);
  }

  closeCategoryDialog(): void {
    this.cancelCategoryEdit();
    this.categoryDialogOpen.set(false);
  }

  startEditCategory(category: ExpenseCategory): void {
    this.editingCategoryId.set(category.id);
    this.categoryForm.reset({
      name: category.name,
      colorHex: category.colorHex,
    });
  }

  cancelCategoryEdit(): void {
    this.editingCategoryId.set(null);
    this.categoryForm.reset({
      name: '',
      colorHex: '#2563eb',
    });
  }

  async saveExpense(): Promise<void> {
    if (this.expenseForm.invalid) {
      this.expenseForm.markAllAsTouched();
      return;
    }

    this.saving.set(true);
    try {
      const val = this.expenseForm.getRawValue();
      const payload = {
        categoryId: val.categoryId,
        title: val.title,
        amount: Number(val.amount),
        expenseDate: val.expenseDate,
        paymentMethod: val.paymentMethod,
        vendor: val.vendor,
        receiptRef: val.receiptRef.trim() || null,
        notes: val.notes,
      };

      const targetId = this.editingId();
      if (targetId) {
        await this.expensesService.updateExpense(targetId, payload);
        this.notifications.success('Expense updated.');
      } else {
        await this.expensesService.createExpense(payload);
        this.notifications.success('Expense recorded.');
      }
      this.dialogOpen.set(false);
    } catch (error) {
      const msg = error instanceof AppError ? error.message : 'Unable to save expense.';
      this.notifications.error(msg);
    } finally {
      this.saving.set(false);
    }
  }

  async saveCategory(): Promise<void> {
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      return;
    }

    this.savingCategory.set(true);
    try {
      const { name, colorHex } = this.categoryForm.getRawValue();
      const targetId = this.editingCategoryId();
      if (targetId) {
        await this.expensesService.updateCategory(targetId, name, colorHex);
        this.notifications.success(`Category "${name.trim()}" updated.`);
        this.cancelCategoryEdit();
      } else {
        await this.expensesService.createCategory(name, colorHex);
        this.notifications.success(`Category "${name.trim()}" created.`);
        this.cancelCategoryEdit();
      }
    } catch (error) {
      const msg = error instanceof AppError ? error.message : 'Unable to save category.';
      this.notifications.error(msg);
    } finally {
      this.savingCategory.set(false);
    }
  }

  async confirmDeleteCategory(category: ExpenseCategory): Promise<void> {
    const accepted = await this.confirmDialog.confirm({
      title: 'Delete category?',
      message: `Remove category "${category.name}" permanently?`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!accepted) {
      return;
    }

    try {
      await this.expensesService.deleteCategory(category.id);
      if (this.editingCategoryId() === category.id) {
        this.cancelCategoryEdit();
      }
      this.notifications.info(`Deleted category "${category.name}".`);
    } catch (error) {
      const msg = error instanceof AppError ? error.message : 'Unable to delete category.';
      this.notifications.error(msg);
    }
  }

  async confirmDelete(item: ExpenseRecord): Promise<void> {
    const accepted = await this.confirmDialog.confirm({
      title: 'Delete expense?',
      message: `Remove "${item.title}" permanently from your local ledger?`,
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!accepted) {
      return;
    }

    try {
      await this.expensesService.deleteExpense(item.id);
      this.notifications.info(`Deleted "${item.title}".`);
    } catch (error) {
      const msg = error instanceof AppError ? error.message : 'Unable to delete expense.';
      this.notifications.error(msg);
    }
  }

  async onExportCsv(): Promise<void> {
    this.exporting.set(true);
    try {
      const saved = await this.expensesService.exportCsv();
      if (saved) {
        this.notifications.success('Expenses exported to CSV.');
      }
    } catch (error) {
      const msg = error instanceof AppError ? error.message : 'CSV export failed.';
      this.notifications.error(msg);
    } finally {
      this.exporting.set(false);
    }
  }

  titleError(): string | null {
    const ctrl = this.expenseForm.controls.title;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'Enter an expense title between 2 and 120 characters.';
  }

  amountError(): string | null {
    const ctrl = this.expenseForm.controls.amount;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'Enter an amount greater than 0.';
  }

  dateError(): string | null {
    const ctrl = this.expenseForm.controls.expenseDate;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'Provide a valid YYYY-MM-DD date.';
  }

  categoryNameError(): string | null {
    const ctrl = this.categoryForm.controls.name;
    if (!ctrl.touched || ctrl.valid) {
      return null;
    }
    return 'Category name must be between 2 and 48 characters.';
  }
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
