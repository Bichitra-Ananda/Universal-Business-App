import { Injectable } from '@angular/core';
import { BaseRepository } from './base.repository';

export interface AppMetadataRecord extends Record<string, unknown> {
  readonly key: string;
  readonly value: string;
  readonly created_at: string;
  readonly updated_at: string;
}

/**
 * Repository managing application & database identity metadata in `app_metadata`.
 */
@Injectable({ providedIn: 'root' })
export class AppMetadataRepository extends BaseRepository {
  async getValue(key: string): Promise<string | null> {
    const row = await this.queryOne<{ readonly value: string }>(
      'SELECT value FROM app_metadata WHERE key = ?;',
      [key],
    );
    return row?.value ?? null;
  }

  async getAll(): Promise<readonly AppMetadataRecord[]> {
    return this.queryAll<AppMetadataRecord>(
      'SELECT key, value, created_at, updated_at FROM app_metadata ORDER BY key ASC;',
    );
  }

  async setValue(key: string, value: string): Promise<void> {
    const now = this.nowIso();
    await this.execute(
      `INSERT INTO app_metadata (key, value, created_at, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value = excluded.value,
         updated_at = excluded.updated_at;`,
      [key, value, now, now],
    );
  }

  async seedDefault(key: string, value: string): Promise<void> {
    const now = this.nowIso();
    await this.execute(
      `INSERT OR IGNORE INTO app_metadata (key, value, created_at, updated_at)
       VALUES (?, ?, ?, ?);`,
      [key, value, now, now],
    );
  }
}
