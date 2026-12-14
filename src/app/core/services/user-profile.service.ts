import { Injectable, inject } from '@angular/core';
import { SessionService } from '../authentication/session.service';
import { DatabaseService } from '../database/database.service';
import { AuditLogRepository } from '../database/repositories/audit-log.repository';
import { UsersRepository } from '../database/repositories/users.repository';
import { AppError } from '../errors/app-error.model';
import { LoggerService } from '../logging/logger.service';

export interface UserProfileView {
  readonly userPkId: string;
  readonly userId: string;
  readonly role: string;
  readonly displayName: string;
  readonly businessName: string;
  readonly email: string;
  readonly phone: string;
  readonly jobTitle: string;
  readonly lastLoginAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface UpdateUserProfileInput {
  readonly displayName: string;
  readonly businessName: string;
  readonly email: string;
  readonly phone: string;
  readonly jobTitle: string;
}

const SIMPLE_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Application service reading and updating the signed-in user's profile (`user_profiles`).
 */
@Injectable({ providedIn: 'root' })
export class UserProfileService {
  private readonly databaseService = inject(DatabaseService);
  private readonly sessionService = inject(SessionService);
  private readonly usersRepo = inject(UsersRepository);
  private readonly auditRepo = inject(AuditLogRepository);
  private readonly logger = inject(LoggerService);

  /**
   * Loads the active authenticated user's account and profile metadata.
   */
  async loadCurrentProfile(): Promise<UserProfileView> {
    if (!this.databaseService.isReady()) {
      throw new AppError('DATABASE_ERROR', 'Database is not ready.');
    }

    const session = this.sessionService.session();
    if (!session) {
      throw new AppError('AUTH_ERROR', 'Sign in to view your profile.');
    }

    const user = await this.usersRepo.findById(session.userPkId);
    const profile = await this.usersRepo.getProfileByUserPk(session.userPkId);
    if (!user || !profile) {
      throw new AppError('DATABASE_ERROR', 'User profile record could not be found.');
    }

    return {
      userPkId: user.id,
      userId: user.user_id,
      role: user.role,
      displayName: profile.display_name,
      businessName: profile.business_name,
      email: profile.email,
      phone: profile.phone,
      jobTitle: profile.job_title,
      lastLoginAt: user.last_login_at,
      createdAt: profile.created_at,
      updatedAt: profile.updated_at,
    };
  }

  /**
   * Validates and persists profile changes for the active user, updating session display name.
   */
  async updateCurrentProfile(input: UpdateUserProfileInput): Promise<UserProfileView> {
    if (!this.databaseService.isReady()) {
      throw new AppError('DATABASE_ERROR', 'Database is not ready.');
    }

    const session = this.sessionService.session();
    if (!session) {
      throw new AppError('AUTH_ERROR', 'Sign in to update your profile.');
    }

    const displayName = input.displayName.trim();
    const businessName = input.businessName.trim();
    const email = input.email.trim();
    const phone = input.phone.trim();
    const jobTitle = input.jobTitle.trim();

    if (displayName.length < 2 || displayName.length > 80) {
      throw new AppError('VALIDATION_ERROR', 'Display name must be between 2 and 80 characters.');
    }

    if (email && !SIMPLE_EMAIL_PATTERN.test(email)) {
      throw new AppError('VALIDATION_ERROR', 'Please enter a valid email address.');
    }

    await this.usersRepo.updateProfile(session.userPkId, {
      displayName,
      businessName,
      email,
      phone,
      jobTitle,
    });

    this.sessionService.updateDisplayName(displayName);

    await this.auditRepo.record({
      actorUserId: session.userPkId,
      action: 'PROFILE_UPDATED',
      entityType: 'user_profile',
      entityId: session.userPkId,
      details: { displayName, businessName },
    });

    this.logger.info('UserProfileService', 'Updated local user profile', {
      userId: session.userId,
    });

    return this.loadCurrentProfile();
  }
}
