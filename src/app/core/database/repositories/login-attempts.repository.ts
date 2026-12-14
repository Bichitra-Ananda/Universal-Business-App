import { Injectable } from '@angular/core';
import { BaseRepository } from './base.repository';

export interface LoginAttemptRecord extends Record<string, unknown> {
  readonly id: number;
  readonly user_identifier: string;
  readonly success: number;
  readonly failure_reason: string | null;
  readonly platform: string;
  readonly attempted_at: string;
  readonly created_at: string;
}

/**
 * Repository recording and querying authentication attempts in `login_attempts`.
 */
@Injectable({ providedIn: 'root' })
export class LoginAttemptsRepository extends BaseRepository {
  async recordAttempt(input: {
    readonly userIdentifier: string;
    readonly success: boolean;
    readonly failureReason?: string | null;
    readonly platform: string;
  }): Promise<void> {
    const now = this.nowIso();
    await this.execute(
      `INSERT INTO login_attempts (user_identifier, success, failure_reason, platform, attempted_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?);`,
      [
        input.userIdentifier,
        input.success ? 1 : 0,
        input.failureReason ?? null,
        input.platform,
        now,
        now,
      ],
    );
  }

  async listRecentForUser(
    userIdentifier: string,
    limit = 20,
  ): Promise<readonly LoginAttemptRecord[]> {
    return this.queryAll<LoginAttemptRecord>(
      `SELECT id, user_identifier, success, failure_reason, platform, attempted_at, created_at
       FROM login_attempts
       WHERE user_identifier = ?
       ORDER BY id DESC
       LIMIT ?;`,
      [userIdentifier, limit],
    );
  }
}
