import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';
import { CreateTodoInput, TodoPriority, TodoStatus } from '../models/todo.model';

const VALID_STATUSES = new Set<TodoStatus>(['pending', 'in_progress', 'completed']);
const VALID_PRIORITIES = new Set<TodoPriority>(['low', 'medium', 'high']);
const ISO_DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export interface ValidatedTodoPayload {
  readonly valid: boolean;
  readonly error?: string;
  readonly normalized?: {
    readonly title: string;
    readonly description: string;
    readonly status: TodoStatus;
    readonly priority: TodoPriority;
    readonly dueDate: string | null;
  };
}

/**
 * Dual-layer validator enforcing To-Do title, description, status, priority, and due date rules.
 */
export function validateTodoInput(input: CreateTodoInput): ValidatedTodoPayload {
  const title = input.title.trim();
  const description = (input.description ?? '').trim();
  const status: TodoStatus = input.status ?? 'pending';
  const priority: TodoPriority = input.priority ?? 'medium';
  const rawDueDate = input.dueDate?.trim() || null;

  if (title.length < 2 || title.length > 120) {
    return { valid: false, error: 'Task title must be between 2 and 120 characters.' };
  }
  if (description.length > 1000) {
    return { valid: false, error: 'Description must not exceed 1000 characters.' };
  }
  if (!VALID_STATUSES.has(status)) {
    return { valid: false, error: 'Invalid task status.' };
  }
  if (!VALID_PRIORITIES.has(priority)) {
    return { valid: false, error: 'Invalid task priority.' };
  }
  if (rawDueDate !== null) {
    if (!ISO_DATE_ONLY.test(rawDueDate) || Number.isNaN(Date.parse(`${rawDueDate}T00:00:00Z`))) {
      return { valid: false, error: 'Due date must be a valid YYYY-MM-DD date.' };
    }
  }

  return {
    valid: true,
    normalized: {
      title,
      description,
      status,
      priority,
      dueDate: rawDueDate,
    },
  };
}

export function isoDateValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = typeof control.value === 'string' ? control.value.trim() : '';
    if (!raw) {
      return null;
    }
    if (!ISO_DATE_ONLY.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`))) {
      return { invalidDate: 'Enter a valid date (YYYY-MM-DD).' };
    }
    return null;
  };
}
