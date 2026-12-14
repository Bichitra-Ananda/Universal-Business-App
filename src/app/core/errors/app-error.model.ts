/**
 * Standardized domain error codes used across presentation, application, and data layers.
 */
export type AppErrorCode =
  | 'UNKNOWN_ERROR'
  | 'VALIDATION_ERROR'
  | 'DATABASE_ERROR'
  | 'AUTH_ERROR'
  | 'PERMISSION_DENIED'
  | 'PLATFORM_UNSUPPORTED'
  | 'UNEXPECTED_UI_ERROR';

/**
 * Normalized application error structure safe for logging and user messaging.
 */
export interface NormalizedAppError {
  /** Machine-readable error category code. */
  readonly code: AppErrorCode;
  /** Safe user-facing summary suitable for notifications or error states. */
  readonly userMessage: string;
  /** Technical diagnostic message for logs (never shown raw when untrusted). */
  readonly technicalMessage: string;
  /** ISO-8601 timestamp when the error was captured. */
  readonly timestamp: string;
  /** Optional underlying cause. */
  readonly cause?: unknown;
}

/**
 * Typed application error carrying a safe user message alongside a diagnostic code.
 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly userMessage: string;
  override readonly cause?: unknown;

  constructor(code: AppErrorCode, userMessage: string, technicalMessage?: string, cause?: unknown) {
    super(technicalMessage ?? userMessage);
    this.name = 'AppError';
    this.code = code;
    this.userMessage = userMessage;
    this.cause = cause;
  }
}

/**
 * Converts any thrown unknown value into a consistent `NormalizedAppError`.
 *
 * Ensures UI components and error handlers never assume thrown values are `Error` instances.
 *
 * @param error Any caught value or rejected promise reason.
 * @param fallbackUserMessage Safe fallback message when no `AppError` message is available.
 */
export function normalizeError(
  error: unknown,
  fallbackUserMessage = 'An unexpected application error occurred.',
): NormalizedAppError {
  const timestamp = new Date().toISOString();

  if (error instanceof AppError) {
    return {
      code: error.code,
      userMessage: error.userMessage,
      technicalMessage: error.message,
      timestamp,
      cause: error.cause,
    };
  }

  if (error instanceof Error) {
    return {
      code: 'UNEXPECTED_UI_ERROR',
      userMessage: fallbackUserMessage,
      technicalMessage: `${error.name}: ${error.message}`,
      timestamp,
      cause: error,
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    userMessage: fallbackUserMessage,
    technicalMessage: typeof error === 'string' ? error : 'Non-Error value thrown',
    timestamp,
    cause: error,
  };
}
