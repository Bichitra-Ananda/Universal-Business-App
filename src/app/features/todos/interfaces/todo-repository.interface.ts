import { InjectionToken } from '@angular/core';
import { TodoItem, TodoPriority, TodoStatus } from '../models/todo.model';

export interface PersistTodoRecord {
  readonly id: string;
  readonly ownerUserId: string;
  readonly title: string;
  readonly description: string;
  readonly status: TodoStatus;
  readonly priority: TodoPriority;
  readonly dueDate: string | null;
  readonly completedAt: string | null;
}

/**
 * Persistence contract for To-Do items.
 */
export interface TodoRepositoryContract {
  listByOwner(ownerUserId: string): Promise<readonly TodoItem[]>;
  findById(id: string, ownerUserId: string): Promise<TodoItem | null>;
  create(record: PersistTodoRecord): Promise<TodoItem>;
  update(record: PersistTodoRecord): Promise<TodoItem | null>;
  delete(id: string, ownerUserId: string): Promise<boolean>;
}

export const TODO_REPOSITORY = new InjectionToken<TodoRepositoryContract>('TODO_REPOSITORY');
