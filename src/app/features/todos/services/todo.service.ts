import { Injectable, computed, inject, signal } from '@angular/core';
import { SessionService } from '@core/authentication/session.service';
import { DatabaseService } from '@core/database/database.service';
import { AuditLogRepository } from '@core/database/repositories/audit-log.repository';
import { AppError } from '@core/errors/app-error.model';
import { LoggerService } from '@core/logging/logger.service';
import { TODO_REPOSITORY } from '../interfaces/todo-repository.interface';
import {
  CreateTodoInput,
  TodoFilter,
  TodoItem,
  TodoStatus,
  TodoSummary,
  UpdateTodoInput,
} from '../models/todo.model';
import { validateTodoInput } from '../validators/todo.validators';

/**
 * Application service managing offline user-scoped To-Do tasks.
 */
@Injectable({ providedIn: 'root' })
export class TodoService {
  private readonly repo = inject(TODO_REPOSITORY);
  private readonly sessionService = inject(SessionService);
  private readonly databaseService = inject(DatabaseService);
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly logger = inject(LoggerService);

  private readonly itemsSignal = signal<readonly TodoItem[]>([]);
  private readonly loadingSignal = signal(false);
  private readonly filterSignal = signal<TodoFilter>({
    search: '',
    status: 'all',
    priority: 'all',
  });

  /** Full list of To-Do items owned by the active user. */
  readonly items = this.itemsSignal.asReadonly();

  /** Loading flag for async repository operations. */
  readonly loading = this.loadingSignal.asReadonly();

  /** Active search/status/priority filter state. */
  readonly filter = this.filterSignal.asReadonly();

  /** Filtered To-Do list derived reactively from `items` and `filter`. */
  readonly filteredItems = computed<readonly TodoItem[]>(() => {
    const f = this.filterSignal();
    const search = f.search.trim().toLowerCase();

    return this.itemsSignal().filter((item) => {
      if (f.status !== 'all' && item.status !== f.status) {
        return false;
      }
      if (f.priority !== 'all' && item.priority !== f.priority) {
        return false;
      }
      if (search) {
        const matchTitle = item.title.toLowerCase().includes(search);
        const matchDesc = item.description.toLowerCase().includes(search);
        if (!matchTitle && !matchDesc) {
          return false;
        }
      }
      return true;
    });
  });

  /** Aggregate KPI summary computed across all owned tasks. */
  readonly summary = computed<TodoSummary>(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    const list = this.itemsSignal();
    let pending = 0;
    let inProgress = 0;
    let completed = 0;
    let overdue = 0;

    for (const item of list) {
      if (item.status === 'pending') pending++;
      else if (item.status === 'in_progress') inProgress++;
      else completed++;

      if (item.status !== 'completed' && item.dueDate && item.dueDate < todayIso) {
        overdue++;
      }
    }

    return {
      total: list.length,
      pending,
      inProgress,
      completed,
      overdue,
    };
  });

  setFilter(updates: Partial<TodoFilter>): void {
    this.filterSignal.update((current) => ({ ...current, ...updates }));
  }

  async loadTodos(): Promise<readonly TodoItem[]> {
    const ownerId = this.requireOwnerId();
    this.loadingSignal.set(true);
    try {
      const list = await this.repo.listByOwner(ownerId);
      this.itemsSignal.set(list);
      return list;
    } finally {
      this.loadingSignal.set(false);
    }
  }

  async createTodo(input: CreateTodoInput): Promise<TodoItem> {
    const ownerId = this.requireOwnerId();
    const checked = validateTodoInput(input);
    if (!checked.valid || !checked.normalized) {
      throw new AppError('VALIDATION_ERROR', checked.error ?? 'Invalid To-Do task input.');
    }

    const { title, description, status, priority, dueDate } = checked.normalized;
    const id = this.generateId();
    const completedAt = status === 'completed' ? new Date().toISOString() : null;

    const created = await this.repo.create({
      id,
      ownerUserId: ownerId,
      title,
      description,
      status,
      priority,
      dueDate,
      completedAt,
    });

    await this.auditRepo.record({
      actorUserId: ownerId,
      action: 'TODO_CREATED',
      entityType: 'todo',
      entityId: created.id,
      details: { title: created.title, priority: created.priority },
    });

    await this.loadTodos();
    this.logger.info('TodoService', 'Created To-Do item', { id: created.id });
    return created;
  }

  async updateTodo(id: string, input: UpdateTodoInput): Promise<TodoItem> {
    const ownerId = this.requireOwnerId();
    const existing = await this.repo.findById(id, ownerId);
    if (!existing) {
      throw new AppError('VALIDATION_ERROR', 'To-Do item could not be found.');
    }

    const checked = validateTodoInput(input);
    if (!checked.valid || !checked.normalized) {
      throw new AppError('VALIDATION_ERROR', checked.error ?? 'Invalid To-Do task input.');
    }

    const { title, description, status, priority, dueDate } = checked.normalized;
    const completedAt =
      status === 'completed' ? (existing.completedAt ?? new Date().toISOString()) : null;

    const updated = await this.repo.update({
      id,
      ownerUserId: ownerId,
      title,
      description,
      status,
      priority,
      dueDate,
      completedAt,
    });

    if (!updated) {
      throw new AppError('DATABASE_ERROR', 'Failed to update To-Do item.');
    }

    await this.auditRepo.record({
      actorUserId: ownerId,
      action: 'TODO_UPDATED',
      entityType: 'todo',
      entityId: id,
      details: { status: updated.status, priority: updated.priority },
    });

    await this.loadTodos();
    return updated;
  }

  async toggleStatus(item: TodoItem, nextStatus?: TodoStatus): Promise<TodoItem> {
    const targetStatus: TodoStatus =
      nextStatus ?? (item.status === 'completed' ? 'pending' : 'completed');
    return this.updateTodo(item.id, {
      title: item.title,
      description: item.description,
      status: targetStatus,
      priority: item.priority,
      dueDate: item.dueDate,
    });
  }

  async deleteTodo(id: string): Promise<void> {
    const ownerId = this.requireOwnerId();
    const removed = await this.repo.delete(id, ownerId);
    if (!removed) {
      throw new AppError('VALIDATION_ERROR', 'To-Do item was already removed or not found.');
    }

    await this.auditRepo.record({
      actorUserId: ownerId,
      action: 'TODO_DELETED',
      entityType: 'todo',
      entityId: id,
    });

    await this.loadTodos();
    this.logger.info('TodoService', 'Deleted To-Do item', { id });
  }

  private requireOwnerId(): string {
    if (!this.databaseService.isReady()) {
      throw new AppError('DATABASE_ERROR', 'Local database is not open.');
    }
    const session = this.sessionService.session();
    if (!session) {
      throw new AppError('AUTH_ERROR', 'Sign in to manage tasks.');
    }
    return session.userPkId;
  }

  private generateId(): string {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return `todo_${globalThis.crypto.randomUUID()}`;
    }
    return `todo_${Date.now()}_${Math.random().toString(16).slice(2)}`;
  }
}
