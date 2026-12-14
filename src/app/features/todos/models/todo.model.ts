export type TodoStatus = 'pending' | 'in_progress' | 'completed';
export type TodoPriority = 'low' | 'medium' | 'high';

/**
 * Domain model representing a local user-scoped To-Do item.
 */
export interface TodoItem {
  readonly id: string;
  readonly ownerUserId: string;
  readonly title: string;
  readonly description: string;
  readonly status: TodoStatus;
  readonly priority: TodoPriority;
  readonly dueDate: string | null;
  readonly completedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CreateTodoInput {
  readonly title: string;
  readonly description?: string;
  readonly status?: TodoStatus;
  readonly priority?: TodoPriority;
  readonly dueDate?: string | null;
}

export interface UpdateTodoInput {
  readonly title: string;
  readonly description: string;
  readonly status: TodoStatus;
  readonly priority: TodoPriority;
  readonly dueDate: string | null;
}

export interface TodoFilter {
  readonly search: string;
  readonly status: TodoStatus | 'all';
  readonly priority: TodoPriority | 'all';
}

export interface TodoSummary {
  readonly total: number;
  readonly pending: number;
  readonly inProgress: number;
  readonly completed: number;
  readonly overdue: number;
}
