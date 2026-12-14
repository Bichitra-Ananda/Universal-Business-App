import { Injectable } from '@angular/core';
import { BaseRepository } from './base.repository';

export interface AuditLogRecord extends Record<string, unknown> {
  readonly id: number;
  readonly actor_user_id: string | null;
  readonly action: string;
  readonly entity_type: string;
  readonly entity_id: string | null;
  readonly details_json: string | null;
  readonly created_at: string;
}

export interface CreateAuditLogInput {
  readonly actorUserId?: string | null;
  readonly action: string;
  readonly entityType: string;
  readonly entityId?: string | null;
  readonly details?: Record<string, unknown>;
}

/**
 * Repository appending and querying security and lifecycle audit trail entries in `audit_logs`.
 */
@Injectable({ providedIn: 'root' })
export class AuditLogRepository extends BaseRepository {
  async record(input: CreateAuditLogInput): Promise<void> {
    const now = this.nowIso();
    const detailsJson = input.details ? JSON.stringify(input.details) : null;

    await this.execute(
      `INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, details_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?);`,
      [
        input.actorUserId ?? null,
        input.action,
        input.entityType,
        input.entityId ?? null,
        detailsJson,
        now,
      ],
    );
  }

  async listRecent(limit = 50): Promise<readonly AuditLogRecord[]> {
    return this.queryAll<AuditLogRecord>(
      `SELECT id, actor_user_id, action, entity_type, entity_id, details_json, created_at
       FROM audit_logs
       ORDER BY id DESC
       LIMIT ?;`,
      [limit],
    );
  }
}
