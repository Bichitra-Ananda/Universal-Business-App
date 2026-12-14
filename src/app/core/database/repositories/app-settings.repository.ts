import { Injectable } from '@angular/core';
import { BaseRepository } from './base.repository';

export interface AppSettingRecord extends Record<string, unknown> {
  readonly key: string;
  readonly value: string;
  readonly value_type: string;
  readonly updated_by_user_id: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Repository managing persistent key-value entries in `app_settings`.
 */
@Injectable({ providedIn: 'root' })
export class AppSettingsRepository extends BaseRepository {
  async getValue(key: string): Promise<string | null> {
    const row = await this.queryOne<{ readonly value: string }>(
      'SELECT value FROM app_settings WHERE key = ?;',
      [key],
    );
    return row?.value ?? null;
  }

  async getAll(): Promise<readonly AppSettingRecord[]> {
    return this.queryAll<AppSettingRecord>(
      'SELECT key, value, value_type, updated_by_user_id, created_at, updated_at FROM app_settings ORDER BY key ASC;',
    );
  }

  async setValue(
    key: string,
    value: string,
    valueType: 'string' | 'number' | 'boolean' | 'json' = 'string',
    updatedByUserId: string | null = null,
  ): Promise<void> {
    const now = this.nowIso();
    await this.execute(
      `INSERT INTO app_settings (key, value, value_type, updated_by_user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         value_type = excluded.value_type,
         updated_by_user_id = excluded.updated_by_user_id,
         updated_at = excluded.updated_at;`,
      [key, value, valueType, updatedByUserId, now, now],
    );
  }

  async seedDefault(
    key: string,
    value: string,
    valueType: 'string' | 'number' | 'boolean' | 'json' = 'string',
  ): Promise<void> {
    const now = this.nowIso();
    await this.execute(
      `INSERT OR IGNORE INTO app_settings (key, value, value_type, updated_by_user_id, created_at, updated_at)
       VALUES (?, ?, ?, NULL, ?, ?);`,
      [key, value, valueType, now, now],
    );
  }

  async delete(key: string): Promise<void> {
    await this.execute('DELETE FROM app_settings WHERE key = ?;', [key]);
  }
}
