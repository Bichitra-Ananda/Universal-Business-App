import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LoggerService } from '../logging/logger.service';
import { NotificationService } from '../services/notification.service';
import { AppError, normalizeError } from './app-error.model';
import { ErrorStateService } from './error-state.service';
import { GlobalErrorHandler } from './global-error-handler';

describe('Error handling & GlobalErrorHandler', () => {
  let handler: GlobalErrorHandler;
  let errorState: ErrorStateService;
  let notifications: NotificationService;
  let logger: LoggerService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useClass: GlobalErrorHandler }],
    });
    handler = TestBed.inject(ErrorHandler) as GlobalErrorHandler;
    errorState = TestBed.inject(ErrorStateService);
    notifications = TestBed.inject(NotificationService);
    logger = TestBed.inject(LoggerService);

    logger.clear();
    notifications.clearAll();
    errorState.dismiss();
  });

  it('normalizes AppError preserving safe userMessage and code', () => {
    const normalized = normalizeError(
      new AppError('DATABASE_ERROR', 'Local database is locked.', 'SQLITE_BUSY'),
    );
    expect(normalized.code).toBe('DATABASE_ERROR');
    expect(normalized.userMessage).toBe('Local database is locked.');
    expect(normalized.technicalMessage).toBe('SQLITE_BUSY');
  });

  it('hides raw generic Error details from userMessage while logging technicalMessage', () => {
    handler.handleError(new Error('Internal null pointer at line 42'));

    expect(errorState.activeError()?.code).toBe('UNEXPECTED_UI_ERROR');
    expect(errorState.activeError()?.userMessage).toBe('An unexpected application error occurred.');
    expect(notifications.notifications().length).toBe(1);
    expect(logger.entries()[0]?.message).toContain('Internal null pointer');
  });
});
