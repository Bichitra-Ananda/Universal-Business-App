/**
 * Supported structured log severity levels ordered from lowest to highest.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

/**
 * Structured log entry stored in the in-memory ring buffer and optional console sink.
 */
export interface LogEntry {
  /** Monotonic identifier for UI tracking. */
  readonly id: number;
  /** ISO-8601 UTC timestamp recorded when the log was emitted. */
  readonly timestamp: string;
  /** Severity level. */
  readonly level: LogLevel;
  /** Logical subsystem or service name (e.g. 'GlobalErrorHandler', 'ThemeService'). */
  readonly source: string;
  /** Human-readable log message. */
  readonly message: string;
  /** Sanitized structured metadata; sensitive fields are automatically redacted. */
  readonly details?: Record<string, unknown>;
}
