import { inject } from '@angular/core';
import { SqlExecuteResult, SqlParams } from '../database.model';
import { DATABASE_ADAPTER, DatabaseAdapter } from '../database-adapter.interface';

/**
 * Shared base class for all data-access repositories.
 *
 * Ensures every repository communicates solely through parameterized queries
 * on the injected platform `DatabaseAdapter`.
 */
export abstract class BaseRepository {
  protected readonly adapter: DatabaseAdapter = inject(DATABASE_ADAPTER);

  protected queryAll<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<readonly T[]> {
    return this.adapter.query<T>(sql, params);
  }

  protected queryOne<T extends Record<string, unknown>>(
    sql: string,
    params?: SqlParams,
  ): Promise<T | null> {
    return this.adapter.queryOne<T>(sql, params);
  }

  protected execute(sql: string, params?: SqlParams): Promise<SqlExecuteResult> {
    return this.adapter.execute(sql, params);
  }

  protected transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.adapter.transaction(work);
  }

  protected nowIso(): string {
    return new Date().toISOString();
  }
}
