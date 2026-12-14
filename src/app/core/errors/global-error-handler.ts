import { ErrorHandler, Injectable, NgZone, inject } from '@angular/core';
import { LoggerService } from '../logging/logger.service';
import { NotificationService } from '../services/notification.service';
import { normalizeError } from './app-error.model';
import { ErrorStateService } from './error-state.service';

/**
 * Application-wide Angular `ErrorHandler`.
 *
 * Captures uncaught exceptions across templates, event handlers, and async callbacks,
 * normalizes them safely, records structured logs, updates global error state, and
 * notifies the user inside Angular's zone without exposing raw stack traces.
 */
@Injectable()
export class GlobalErrorHandler implements ErrorHandler {
  private readonly logger = inject(LoggerService);
  private readonly errorState = inject(ErrorStateService);
  private readonly notifications = inject(NotificationService);
  private readonly zone = inject(NgZone);

  handleError(error: unknown): void {
    const normalized = normalizeError(error);

    this.logger.error('GlobalErrorHandler', normalized.technicalMessage, {
      code: normalized.code,
      userMessage: normalized.userMessage,
    });

    this.zone.run(() => {
      this.errorState.report(normalized);
      this.notifications.error(normalized.userMessage, 'Application Error');
    });
  }
}
