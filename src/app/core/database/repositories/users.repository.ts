import { Injectable } from '@angular/core';
import { BaseRepository } from './base.repository';

export interface UserEntity extends Record<string, unknown> {
  readonly id: string;
  readonly user_id: string;
  readonly password_hash: string;
  readonly password_algo: string;
  readonly role: string;
  readonly is_active: number;
  readonly failed_attempts: number;
  readonly locked_until: string | null;
  readonly last_login_at: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface UserProfileEntity extends Record<string, unknown> {
  readonly id: string;
  readonly user_pk_id: string;
  readonly display_name: string;
  readonly business_name: string;
  readonly email: string;
  readonly phone: string;
  readonly job_title: string;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface CreateUserWithProfileInput {
  readonly id: string;
  readonly profileId: string;
  readonly userId: string;
  readonly passwordHash: string;
  readonly passwordAlgo: string;
  readonly role?: string;
  readonly displayName?: string;
}

/**
 * Repository managing local accounts (`users`) and profile records (`user_profiles`).
 */
@Injectable({ providedIn: 'root' })
export class UsersRepository extends BaseRepository {
  async findByUserId(userId: string): Promise<UserEntity | null> {
    return this.queryOne<UserEntity>(
      `SELECT id, user_id, password_hash, password_algo, role, is_active,
              failed_attempts, locked_until, last_login_at, created_at, updated_at
       FROM users
       WHERE user_id = ?;`,
      [userId],
    );
  }

  async findById(id: string): Promise<UserEntity | null> {
    return this.queryOne<UserEntity>(
      `SELECT id, user_id, password_hash, password_algo, role, is_active,
              failed_attempts, locked_until, last_login_at, created_at, updated_at
       FROM users
       WHERE id = ?;`,
      [id],
    );
  }

  async countUsers(): Promise<number> {
    const row = await this.queryOne<{ readonly total: number }>(
      'SELECT COUNT(*) AS total FROM users;',
    );
    return Number(row?.total ?? 0);
  }

  /**
   * Atomically inserts a user account and its linked default `user_profiles` row.
   */
  async createUserWithProfile(input: CreateUserWithProfileInput): Promise<void> {
    const now = this.nowIso();
    await this.transaction(async () => {
      await this.execute(
        `INSERT INTO users (
          id, user_id, password_hash, password_algo, role, is_active,
          failed_attempts, locked_until, last_login_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, 0, NULL, NULL, ?, ?);`,
        [
          input.id,
          input.userId,
          input.passwordHash,
          input.passwordAlgo,
          input.role ?? 'owner',
          now,
          now,
        ],
      );

      await this.execute(
        `INSERT INTO user_profiles (
          id, user_pk_id, display_name, business_name, email, phone, job_title, created_at, updated_at
        ) VALUES (?, ?, ?, '', '', '', '', ?, ?);`,
        [input.profileId, input.id, input.displayName ?? input.userId, now, now],
      );
    });
  }

  async getProfileByUserPk(userPkId: string): Promise<UserProfileEntity | null> {
    return this.queryOne<UserProfileEntity>(
      `SELECT id, user_pk_id, display_name, business_name, email, phone, job_title, created_at, updated_at
       FROM user_profiles
       WHERE user_pk_id = ?;`,
      [userPkId],
    );
  }

  async updateProfile(
    userPkId: string,
    updates: {
      readonly displayName: string;
      readonly businessName: string;
      readonly email: string;
      readonly phone: string;
      readonly jobTitle: string;
    },
  ): Promise<void> {
    await this.execute(
      `UPDATE user_profiles
       SET display_name = ?, business_name = ?, email = ?, phone = ?, job_title = ?, updated_at = ?
       WHERE user_pk_id = ?;`,
      [
        updates.displayName,
        updates.businessName,
        updates.email,
        updates.phone,
        updates.jobTitle,
        this.nowIso(),
        userPkId,
      ],
    );
  }

  async updateLoginSecurityState(
    userPkId: string,
    failedAttempts: number,
    lockedUntil: string | null,
    lastLoginAt?: string,
  ): Promise<void> {
    const now = this.nowIso();
    if (lastLoginAt !== undefined) {
      await this.execute(
        `UPDATE users
         SET failed_attempts = ?, locked_until = ?, last_login_at = ?, updated_at = ?
         WHERE id = ?;`,
        [failedAttempts, lockedUntil, lastLoginAt, now, userPkId],
      );
    } else {
      await this.execute(
        `UPDATE users
         SET failed_attempts = ?, locked_until = ?, updated_at = ?
         WHERE id = ?;`,
        [failedAttempts, lockedUntil, now, userPkId],
      );
    }
  }

  async updatePasswordHash(
    userPkId: string,
    passwordHash: string,
    passwordAlgo: string,
  ): Promise<void> {
    await this.execute(
      `UPDATE users SET password_hash = ?, password_algo = ?, updated_at = ? WHERE id = ?;`,
      [passwordHash, passwordAlgo, this.nowIso(), userPkId],
    );
  }
}
