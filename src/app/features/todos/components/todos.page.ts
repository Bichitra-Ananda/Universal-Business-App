import { Component, OnInit, inject, signal } from '@angular/core';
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
import { AppDatePipe } from '@shared/pipes/app-date.pipe';
import { TodoItem, TodoPriority, TodoStatus } from '../models/todo.model';
import { TodoService } from '../services/todo.service';
import { isoDateValidator } from '../validators/todo.validators';

/**
 * Offline To-Do Management screen.
 */
@Component({
  selector: 'uba-todos-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    PageLayoutComponent,
    ButtonComponent,
    InputComponent,
    SelectComponent,
    DialogComponent,
    StateMessageComponent,
    AppDatePipe,
  ],
  template: `
    <uba-page-layout
      title="To-Do Manager"
      subtitle="Plan, prioritize, and track tasks offline in your local SQLite database."
      [loading]="todoService.loading() && todoService.items().length === 0"
      [errorMessage]="loadError()"
      (retry)="refresh()"
    >
      <div page-actions>
        <uba-button variant="primary" size="sm" (clicked)="openCreateDialog()">
          New Task
        </uba-button>
      </div>

      <div class="uba-todos__kpis">
        <article class="uba-card uba-todos__kpi">
          <span class="uba-todos__kpi-label">Total Tasks</span>
          <strong class="uba-todos__kpi-value">{{ todoService.summary().total }}</strong>
        </article>
        <article class="uba-card uba-todos__kpi">
          <span class="uba-todos__kpi-label">Pending</span>
          <strong class="uba-todos__kpi-value">{{ todoService.summary().pending }}</strong>
        </article>
        <article class="uba-card uba-todos__kpi">
          <span class="uba-todos__kpi-label">In Progress</span>
          <strong class="uba-todos__kpi-value">{{ todoService.summary().inProgress }}</strong>
        </article>
        <article class="uba-card uba-todos__kpi">
          <span class="uba-todos__kpi-label">Completed</span>
          <strong class="uba-todos__kpi-value">{{ todoService.summary().completed }}</strong>
        </article>
        <article class="uba-card uba-todos__kpi">
          <span class="uba-todos__kpi-label">Overdue</span>
          <strong class="uba-todos__kpi-value uba-todos__kpi-value--warn">
            {{ todoService.summary().overdue }}
          </strong>
        </article>
      </div>

      <section class="uba-card">
        <form [formGroup]="filterForm" class="uba-todos__filters">
          <uba-input
            formControlName="search"
            type="search"
            label="Search Tasks"
            placeholder="Filter by title or notes..."
          />
          <uba-select formControlName="status" label="Status" [options]="statusFilterOptions" />
          <uba-select
            formControlName="priority"
            label="Priority"
            [options]="priorityFilterOptions"
          />
        </form>
      </section>

      @if (todoService.filteredItems().length === 0) {
        <uba-state-message
          tone="empty"
          title="No tasks match your view"
          description="Create a new To-Do item or adjust your active filters."
          actionLabel="Create Task"
          (actionClicked)="openCreateDialog()"
        />
      } @else {
        <div class="uba-todos__list">
          @for (item of todoService.filteredItems(); track item.id) {
            <article
              class="uba-card uba-todos__item"
              [class.uba-todos__item--done]="item.status === 'completed'"
            >
              <div class="uba-todos__item-main">
                <div class="uba-todos__item-top">
                  <h2 class="uba-todos__item-title">{{ item.title }}</h2>
                  <div class="uba-todos__badges">
                    <span class="uba-badge" [class]="priorityBadgeClass(item.priority)">
                      {{ item.priority }}
                    </span>
                    <span class="uba-badge" [class]="statusBadgeClass(item.status)">
                      {{ formatStatusLabel(item.status) }}
                    </span>
                  </div>
                </div>

                @if (item.description) {
                  <p class="uba-todos__item-desc">{{ item.description }}</p>
                }

                <div class="uba-todos__item-meta">
                  @if (item.dueDate) {
                    <span>Due: {{ item.dueDate | ubaDate }}</span>
                  } @else {
                    <span>No due date</span>
                  }
                  <span>Updated: {{ item.updatedAt | ubaDate }}</span>
                </div>
              </div>

              <div class="uba-todos__item-actions">
                <uba-button
                  [variant]="item.status === 'completed' ? 'outline' : 'secondary'"
                  size="sm"
                  (clicked)="toggleComplete(item)"
                >
                  {{ item.status === 'completed' ? 'Reopen' : 'Complete' }}
                </uba-button>
                <uba-button variant="outline" size="sm" (clicked)="openEditDialog(item)">
                  Edit
                </uba-button>
                <uba-button variant="danger" size="sm" (clicked)="deleteItem(item)">
                  Delete
                </uba-button>
              </div>
            </article>
          }
        </div>
      }
    </uba-page-layout>

    <uba-dialog
      [open]="editorOpen()"
      [title]="editingId() ? 'Edit Task' : 'New Task'"
      (closed)="closeEditor()"
    >
      <form [formGroup]="editorForm" (ngSubmit)="saveTask()" class="uba-todos__editor">
        <uba-input
          formControlName="title"
          label="Task Title"
          placeholder="e.g. Review monthly supplier invoices"
          [required]="true"
          [errorMessage]="titleError()"
        />

        <uba-input
          formControlName="description"
          label="Description / Notes"
          placeholder="Optional details"
          [errorMessage]="descriptionError()"
        />

        <div class="uba-todos__editor-row">
          <uba-select formControlName="status" label="Status" [options]="statusOptions" />
          <uba-select formControlName="priority" label="Priority" [options]="priorityOptions" />
        </div>

        <uba-input
          formControlName="dueDate"
          type="date"
          label="Due Date"
          [errorMessage]="dueDateError()"
        />

        <div dialog-footer class="uba-todos__dialog-footer">
          <uba-button variant="outline" (clicked)="closeEditor()">Cancel</uba-button>
          <uba-button type="submit" variant="primary" [loading]="saving()">
            {{ editingId() ? 'Save Changes' : 'Create Task' }}
          </uba-button>
        </div>
      </form>
    </uba-dialog>
  `,
  styleUrl: './todos.page.scss',
})
export class TodosPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly confirmDialog = inject(ConfirmationDialogService);
  private readonly notifications = inject(NotificationService);

  protected readonly todoService = inject(TodoService);

  protected readonly loadError = signal<string | null>(null);
  protected readonly editorOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly saving = signal(false);

  protected readonly statusFilterOptions: readonly SelectOption[] = [
    { label: 'All Statuses', value: 'all' },
    { label: 'Pending', value: 'pending' },
    { label: 'In Progress', value: 'in_progress' },
    { label: 'Completed', value: 'completed' },
  ];

  protected readonly priorityFilterOptions: readonly SelectOption[] = [
    { label: 'All Priorities', value: 'all' },
    { label: 'High', value: 'high' },
    { label: 'Medium', value: 'medium' },
    { label: 'Low', value: 'low' },
  ];

  protected readonly statusOptions: readonly SelectOption[] = [
    { label: 'Pending', value: 'pending' },
    { label: 'In Progress', value: 'in_progress' },
    { label: 'Completed', value: 'completed' },
  ];

  protected readonly priorityOptions: readonly SelectOption[] = [
    { label: 'High', value: 'high' },
    { label: 'Medium', value: 'medium' },
    { label: 'Low', value: 'low' },
  ];

  protected readonly filterForm = this.fb.nonNullable.group({
    search: [''],
    status: ['all' as TodoStatus | 'all'],
    priority: ['all' as TodoPriority | 'all'],
  });

  protected readonly editorForm = this.fb.nonNullable.group({
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    description: ['', [Validators.maxLength(1000)]],
    status: ['pending' as TodoStatus],
    priority: ['medium' as TodoPriority],
    dueDate: ['', [isoDateValidator()]],
  });

  constructor() {
    this.filterForm.valueChanges.subscribe((value) => {
      this.todoService.setFilter({
        search: value.search ?? '',
        status: value.status ?? 'all',
        priority: value.priority ?? 'all',
      });
    });
  }

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  async refresh(): Promise<void> {
    this.loadError.set(null);
    try {
      await this.todoService.loadTodos();
    } catch (error) {
      this.loadError.set(error instanceof AppError ? error.userMessage : 'Unable to load tasks.');
    }
  }

  openCreateDialog(): void {
    this.editingId.set(null);
    this.editorForm.reset({
      title: '',
      description: '',
      status: 'pending',
      priority: 'medium',
      dueDate: '',
    });
    this.editorOpen.set(true);
  }

  openEditDialog(item: TodoItem): void {
    this.editingId.set(item.id);
    this.editorForm.reset({
      title: item.title,
      description: item.description,
      status: item.status,
      priority: item.priority,
      dueDate: item.dueDate ?? '',
    });
    this.editorOpen.set(true);
  }

  closeEditor(): void {
    this.editorOpen.set(false);
    this.editingId.set(null);
  }

  async saveTask(): Promise<void> {
    this.editorForm.markAllAsTouched();
    if (this.editorForm.invalid) {
      return;
    }

    this.saving.set(true);
    try {
      const raw = this.editorForm.getRawValue();
      const targetId = this.editingId();
      if (targetId) {
        await this.todoService.updateTodo(targetId, {
          title: raw.title,
          description: raw.description,
          status: raw.status,
          priority: raw.priority,
          dueDate: raw.dueDate.trim() || null,
        });
        this.notifications.success('Task updated.', 'To-Do');
      } else {
        await this.todoService.createTodo({
          title: raw.title,
          description: raw.description,
          status: raw.status,
          priority: raw.priority,
          dueDate: raw.dueDate.trim() || null,
        });
        this.notifications.success('Task created.', 'To-Do');
      }
      this.closeEditor();
    } catch (error) {
      const msg = error instanceof AppError ? error.userMessage : 'Failed to save task.';
      this.notifications.error(msg, 'To-Do Error');
    } finally {
      this.saving.set(false);
    }
  }

  async toggleComplete(item: TodoItem): Promise<void> {
    try {
      const updated = await this.todoService.toggleStatus(item);
      this.notifications.info(
        updated.status === 'completed'
          ? `Completed "${updated.title}".`
          : `Reopened "${updated.title}".`,
      );
    } catch (error) {
      const msg = error instanceof AppError ? error.userMessage : 'Unable to update task status.';
      this.notifications.error(msg);
    }
  }

  async deleteItem(item: TodoItem): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      title: 'Delete Task?',
      message: `Permanently delete "${item.title}"?`,
      confirmLabel: 'Delete Task',
      cancelLabel: 'Keep',
      tone: 'danger',
    });
    if (!confirmed) {
      return;
    }

    try {
      await this.todoService.deleteTodo(item.id);
      this.notifications.info(`Deleted "${item.title}".`);
    } catch (error) {
      const msg = error instanceof AppError ? error.userMessage : 'Failed to delete task.';
      this.notifications.error(msg);
    }
  }

  protected formatStatusLabel(status: TodoStatus): string {
    switch (status) {
      case 'in_progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      default:
        return 'Pending';
    }
  }

  protected priorityBadgeClass(priority: TodoPriority): string {
    switch (priority) {
      case 'high':
        return 'uba-badge--danger';
      case 'medium':
        return 'uba-badge--warning';
      default:
        return 'uba-badge--neutral';
    }
  }

  protected statusBadgeClass(status: TodoStatus): string {
    switch (status) {
      case 'completed':
        return 'uba-badge--success';
      case 'in_progress':
        return 'uba-badge--primary';
      default:
        return 'uba-badge--neutral';
    }
  }

  protected titleError(): string | null {
    const ctrl = this.editorForm.controls.title;
    if (!ctrl.touched || ctrl.valid) return null;
    if (ctrl.hasError('required')) return 'Task title is required.';
    return 'Task title must be between 2 and 120 characters.';
  }

  protected descriptionError(): string | null {
    const ctrl = this.editorForm.controls.description;
    if (!ctrl.touched || ctrl.valid) return null;
    return 'Description must not exceed 1000 characters.';
  }

  protected dueDateError(): string | null {
    const ctrl = this.editorForm.controls.dueDate;
    if (!ctrl.touched || ctrl.valid) return null;
    return (ctrl.getError('invalidDate') as string | undefined) ?? 'Invalid date.';
  }
}
