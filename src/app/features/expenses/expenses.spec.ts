import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { WebSqliteAdapter } from '@core/database/adapters/web-sqlite.adapter';
import { DATABASE_ADAPTER } from '@core/database/database-adapter.interface';
import { DatabaseService } from '@core/database/database.service';
import { AuditLogRepository } from '@core/database/repositories/audit-log.repository';
import {
  BINARY_PERSISTENCE_STORE,
  MemoryBinaryStore,
} from '@core/database/storage/binary-persistence-store';
import { ARGON2_COST_CONFIG } from '@core/security/password-hasher.service';
import { ConfirmationDialogService } from '@core/services/confirmation-dialog.service';
import { FileTransferService } from '@core/services/file-transfer.service';
import { routes } from '../../app.routes';
import { ExpensesPage } from './components/expenses.page';
import { provideExpensesModule } from './expenses.module';
import { ExpensesService } from './services/expenses.service';
import { validateCategoryName, validateExpenseInput } from './validators/expense.validators';

describe('Expenses Manager Module', () => {
  let dbService: DatabaseService;
  let authService: AuthService;
  let expensesService: ExpensesService;
  let auditRepo: AuditLogRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExpensesPage],
      providers: [
        provideRouter(routes),
        provideExpensesModule(),
        { provide: BINARY_PERSISTENCE_STORE, useValue: new MemoryBinaryStore() },
        { provide: DATABASE_ADAPTER, useClass: WebSqliteAdapter },
        {
          provide: ARGON2_COST_CONFIG,
          useValue: {
            memorySize: 1024,
            iterations: 1,
            parallelism: 1,
            hashLength: 32,
            saltLength: 16,
          },
        },
      ],
    }).compileComponents();

    dbService = TestBed.inject(DatabaseService);
    authService = TestBed.inject(AuthService);
    expensesService = TestBed.inject(ExpensesService);
    auditRepo = TestBed.inject(AuditLogRepository);

    await dbService.createDatabase('expenses_module_test');
    await authService.register({
      userId: 'finance',
      password: 'FinancePass#2026',
      confirmPassword: 'FinancePass#2026',
    });
    await authService.login({ userId: 'finance', password: 'FinancePass#2026' });
  });

  it('validates expense and category payloads strictly', () => {
    expect(
      validateExpenseInput({
        categoryId: '',
        title: 'Paper',
        amount: 20,
        expenseDate: '2026-12-10',
        paymentMethod: 'cash',
      }).valid,
    ).toBe(false);

    expect(
      validateExpenseInput({
        categoryId: 'cat-1',
        title: 'Paper',
        amount: -10,
        expenseDate: '2026-12-10',
        paymentMethod: 'cash',
      }).valid,
    ).toBe(false);

    expect(validateCategoryName('X').valid).toBe(false);
    expect(validateCategoryName('Marketing', 'blue').valid).toBe(false);
    expect(validateCategoryName('Marketing', '#2563EB').normalized?.colorHex).toBe('#2563eb');
  });

  it('seeds default categories, supports CRUD, computes summaries, exports CSV, and logs audits', async () => {
    await expensesService.loadExpenses();
    expect(expensesService.categories().length).toBeGreaterThanOrEqual(8);

    const customCat = await expensesService.createCategory('Logistics', '#059669');
    expect(customCat.name).toBe('Logistics');

    const currentMonthDate = `${new Date().toISOString().slice(0, 7)}-05`;
    const itemA = await expensesService.createExpense({
      categoryId: customCat.id,
      title: 'Freight delivery',
      amount: 145.5,
      expenseDate: currentMonthDate,
      paymentMethod: 'bank_transfer',
      vendor: 'DHL Freight',
      receiptRef: 'INV-881',
    });
    const itemB = await expensesService.createExpense({
      categoryId: expensesService.categories()[0].id,
      title: 'Printer paper box',
      amount: 34.25,
      expenseDate: '2025-05-12',
      paymentMethod: 'card',
      vendor: '=SUM(A1:A2)',
    });

    expect(expensesService.summary().totalAmount).toBe(179.75);
    expect(expensesService.summary().thisMonthAmount).toBe(145.5);
    expect(expensesService.summary().transactionCount).toBe(2);
    expect(expensesService.categoryTotals()[0].categoryId).toBe(customCat.id);

    const updated = await expensesService.updateExpense(itemA.id, { amount: 150 });
    expect(updated.amount).toBe(150);

    const transferService = TestBed.inject(FileTransferService);
    const downloadSpy = vi.spyOn(transferService, 'downloadFile').mockResolvedValue(true);

    const exported = await expensesService.exportCsv();
    expect(exported).toBe(true);
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    const [, csvPayload] = downloadSpy.mock.calls[0];
    expect(typeof csvPayload).toBe('string');
    // Formula-injection safety: '=SUM(A1:A2)' should be prefixed with single quote inside quotes.
    expect(csvPayload as string).toContain('"\'=SUM(A1:A2)"');

    await expensesService.deleteExpense(itemB.id);
    expect(expensesService.expenses().length).toBe(1);

    // Category Full CRUD: Update name/color, block delete while used, delete after expenses cleared
    const renamedCat = await expensesService.updateCategory(
      customCat.id,
      'Shipping & Freight',
      '#7c3aed',
    );
    expect(renamedCat.name).toBe('Shipping & Freight');
    expect(expensesService.expenses()[0].categoryName).toBe('Shipping & Freight');

    await expect(expensesService.deleteCategory(customCat.id)).rejects.toThrow(/still use it/);

    await expensesService.deleteExpense(itemA.id);
    expect(await expensesService.deleteCategory(customCat.id)).toBe(true);
    expect(expensesService.categories().some((c) => c.id === customCat.id)).toBe(false);

    const logs = await auditRepo.listRecent(20);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('EXPENSE_CATEGORY_CREATED');
    expect(actions).toContain('EXPENSE_CATEGORY_UPDATED');
    expect(actions).toContain('EXPENSE_CATEGORY_DELETED');
    expect(actions).toContain('EXPENSE_CREATED');
    expect(actions).toContain('EXPENSE_UPDATED');
    expect(actions).toContain('EXPENSES_EXPORTED_CSV');
    expect(actions).toContain('EXPENSE_DELETED');
  });

  it('isolates categories and expenses between users', async () => {
    await expensesService.loadExpenses();
    const cat = expensesService.categories()[0];
    await expensesService.createExpense({
      categoryId: cat.id,
      title: 'Confidential invoice',
      amount: 500,
      expenseDate: '2026-12-01',
      paymentMethod: 'cash',
    });
    expect(expensesService.expenses().length).toBe(1);

    await authService.logout();
    await authService.register({
      userId: 'auditor',
      password: 'AuditorPass#2026',
      confirmPassword: 'AuditorPass#2026',
    });
    await authService.login({ userId: 'auditor', password: 'AuditorPass#2026' });
    await expensesService.loadExpenses();

    expect(expensesService.expenses().length).toBe(0);
  });

  it('renders ExpensesPage and handles delete confirmation cleanly', async () => {
    const confirmSpy = TestBed.inject(ConfirmationDialogService);
    const spy = vi.spyOn(confirmSpy, 'confirm').mockResolvedValue(true);

    await expensesService.loadExpenses();
    const cat = expensesService.categories()[0];
    await expensesService.createExpense({
      categoryId: cat.id,
      title: 'Desk lamp',
      amount: 42,
      expenseDate: '2026-12-03',
      paymentMethod: 'upi',
    });

    const fixture = TestBed.createComponent(ExpensesPage);
    fixture.detectChanges();
    await fixture.componentInstance.refresh();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Expenses Manager');
    expect(text).toContain('Desk lamp');

    const row = expensesService.expenses()[0];
    await fixture.componentInstance.confirmDelete(row);
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(expensesService.expenses().length).toBe(0);
  });
});
