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
import { routes } from '../../app.routes';
import { TodosPage } from './components/todos.page';
import { TODO_REPOSITORY } from './interfaces/todo-repository.interface';
import { TodoService } from './services/todo.service';
import { provideTodosModule } from './todos.module';
import { validateTodoInput } from './validators/todo.validators';

describe('To-Do Manager Module', () => {
  let dbService: DatabaseService;
  let authService: AuthService;
  let todoService: TodoService;
  let auditRepo: AuditLogRepository;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TodosPage],
      providers: [
        provideRouter(routes),
        provideTodosModule(),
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
    todoService = TestBed.inject(TodoService);
    auditRepo = TestBed.inject(AuditLogRepository);

    await dbService.createDatabase('todos_module_test');
    await authService.register({
      userId: 'alice',
      password: 'AlicePass#2026',
      confirmPassword: 'AlicePass#2026',
    });
    await authService.login({ userId: 'alice', password: 'AlicePass#2026' });
  });

  it('validates task inputs before repository persistence', () => {
    expect(validateTodoInput({ title: 'A' }).valid).toBe(false);
    expect(validateTodoInput({ title: 'Valid task', dueDate: 'not-a-date' }).valid).toBe(false);

    const ok = validateTodoInput({
      title: '  Prepare monthly ledger  ',
      description: 'Export CSV and archive',
      status: 'in_progress',
      priority: 'high',
      dueDate: '2026-12-31',
    });
    expect(ok.valid).toBe(true);
    expect(ok.normalized?.title).toBe('Prepare monthly ledger');
  });

  it('creates, updates, toggles, filters, summarizes, and deletes tasks with audit logs', async () => {
    const overdueDate = '2020-01-15';
    const created = await todoService.createTodo({
      title: 'Reconcile supplier invoices',
      description: 'Check Q4 bills',
      priority: 'high',
      dueDate: overdueDate,
    });

    expect(created.status).toBe('pending');
    expect(todoService.summary()).toEqual({
      total: 1,
      pending: 1,
      inProgress: 0,
      completed: 0,
      overdue: 1,
    });

    const completed = await todoService.toggleStatus(created);
    expect(completed.status).toBe('completed');
    expect(completed.completedAt).toBeTruthy();
    expect(todoService.summary().overdue).toBe(0);

    const edited = await todoService.updateTodo(created.id, {
      title: 'Reconciled supplier invoices',
      description: created.description,
      status: 'in_progress',
      priority: created.priority,
      dueDate: created.dueDate,
    });
    expect(edited.title).toBe('Reconciled supplier invoices');
    expect(edited.status).toBe('in_progress');
    expect(edited.completedAt).toBeNull();

    todoService.setFilter({ search: 'Reconciled', status: 'in_progress' });
    expect(todoService.filteredItems().length).toBe(1);

    todoService.setFilter({ priority: 'low' });
    expect(todoService.filteredItems().length).toBe(0);
    todoService.setFilter({ search: '', status: 'all', priority: 'all' });

    await todoService.deleteTodo(created.id);
    expect(todoService.items().length).toBe(0);

    const logs = await auditRepo.listRecent(10);
    const actions = logs.map((l) => l.action);
    expect(actions).toContain('TODO_CREATED');
    expect(actions).toContain('TODO_UPDATED');
    expect(actions).toContain('TODO_DELETED');
  });

  it('isolates todos cleanly between registered users', async () => {
    await todoService.createTodo({ title: 'Alice private task', priority: 'medium' });
    expect(todoService.items().length).toBe(1);

    await authService.logout();
    await authService.register({
      userId: 'bob',
      password: 'BobPass#2026!',
      confirmPassword: 'BobPass#2026!',
    });
    await authService.login({ userId: 'bob', password: 'BobPass#2026!' });
    await todoService.loadTodos();

    expect(todoService.items().length).toBe(0);

    const repo = TestBed.inject(TODO_REPOSITORY);
    const aliceItems = await repo.listByOwner('alice_nonexistent');
    expect(aliceItems.length).toBe(0);
  });

  it('renders TodosPage and updates view via component actions', async () => {
    const confirmSpy = TestBed.inject(ConfirmationDialogService);
    const spy = vi.spyOn(confirmSpy, 'confirm').mockResolvedValue(true);

    await todoService.createTodo({ title: 'Verify backup checksum', priority: 'high' });

    const fixture = TestBed.createComponent(TodosPage);
    fixture.detectChanges();
    await fixture.componentInstance.refresh();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('To-Do Manager');
    expect(text).toContain('Verify backup checksum');

    const item = todoService.items()[0];
    await fixture.componentInstance.deleteItem(item);
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(todoService.items().length).toBe(0);
  });
});
