import { Injectable } from '@angular/core';
import { BaseRepository } from '@core/database/repositories/base.repository';
import { PersistTodoRecord, TodoRepositoryContract } from '../interfaces/todo-repository.interface';
import { TodoItem, TodoPriority, TodoStatus } from '../models/todo.model';

interface TodoRow extends Record<string, unknown> {
  readonly id: string;
  readonly owner_user_id: string;
  readonly title: string;
  readonly description: string;
  readonly status: TodoStatus;
  readonly priority: TodoPriority;
  readonly due_date: string | null;
  readonly completed_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Parameterized SQLite repository managing `todos` scoped by `owner_user_id`.
 */
@Injectable()
export class TodoRepository extends BaseRepository implements TodoRepositoryContract {
  async listByOwner(ownerUserId: string): Promise<readonly TodoItem[]> {
    const rows = await this.queryAll<TodoRow>(
      `SELECT id, owner_user_id, title, description, status, priority,
              due_date, completed_at, created_at, updated_at
       FROM todos
       WHERE owner_user_id = ?
       ORDER BY
         CASE status WHEN 'completed' THEN 1 ELSE 0 END ASC,
         CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END ASC,
         COALESCE(due_date, '9999-12-31') ASC,
         created_at DESC;`,
      [ownerUserId],
    );
    return rows.map((row) => this.mapRow(row));
  }

  async findById(id: string, ownerUserId: string): Promise<TodoItem | null> {
    const row = await this.queryOne<TodoRow>(
      `SELECT id, owner_user_id, title, description, status, priority,
              due_date, completed_at, created_at, updated_at
       FROM todos
       WHERE id = ? AND owner_user_id = ?;`,
      [id, ownerUserId],
    );
    return row ? this.mapRow(row) : null;
  }

  async create(record: PersistTodoRecord): Promise<TodoItem> {
    const now = this.nowIso();
    await this.execute(
      `INSERT INTO todos (
        id, owner_user_id, title, description, status, priority,
        due_date, completed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        record.id,
        record.ownerUserId,
        record.title,
        record.description,
        record.status,
        record.priority,
        record.dueDate,
        record.completedAt,
        now,
        now,
      ],
    );

    const created = await this.findById(record.id, record.ownerUserId);
    if (!created) {
      throw new Error('Failed to read newly created To-Do item.');
    }
    return created;
  }

  async update(record: PersistTodoRecord): Promise<TodoItem | null> {
    const now = this.nowIso();
    await this.execute(
      `UPDATE todos
       SET title = ?, description = ?, status = ?, priority = ?,
           due_date = ?, completed_at = ?, updated_at = ?
       WHERE id = ? AND owner_user_id = ?;`,
      [
        record.title,
        record.description,
        record.status,
        record.priority,
        record.dueDate,
        record.completedAt,
        now,
        record.id,
        record.ownerUserId,
      ],
    );
    return this.findById(record.id, record.ownerUserId);
  }

  async delete(id: string, ownerUserId: string): Promise<boolean> {
    const res = await this.execute('DELETE FROM todos WHERE id = ? AND owner_user_id = ?;', [
      id,
      ownerUserId,
    ]);
    return res.changes > 0;
  }

  private mapRow(row: TodoRow): TodoItem {
    return {
      id: row.id,
      ownerUserId: row.owner_user_id,
      title: row.title,
      description: row.description,
      status: row.status,
      priority: row.priority,
      dueDate: row.due_date,
      completedAt: row.completed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}
