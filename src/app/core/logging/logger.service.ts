import { Injectable, computed, signal } from '@angular/core';
import { environment } from '@env/environment';
import { LogEntry, LogLevel } from './log.model';

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const SENSITIVE_KEY_PATTERN = /(password|passphrase|secret|token|hash|salt|privatekey|apikey|pin)/i;
const MAX_LOG_ENTRIES = 300;
const MAX_SANITIZE_DEPTH = 4;

/**
 * Centralized structured application logger.
 *
 * Responsibilities:
 * 1. Maintain a bounded in-memory ring buffer of recent log entries for diagnostics.
 * 2. Redact sensitive keys recursively before storing or printing metadata.
 * 3. Filter debug logs in production builds unless explicitly raised/lowered.
 *
 * Security:
 * Never logs raw credentials, secret keys, or session tokens. Any object property
 * matching `SENSITIVE_KEY_PATTERN` is replaced with `'[REDACTED]'`.
 */
@Injectable({ providedIn: 'root' })
export class LoggerService {
  private nextId = 1;
  private readonly minLevelSignal = signal<LogLevel>(environment.production ? 'info' : 'debug');
  private readonly entriesSignal = signal<readonly LogEntry[]>([]);

  /** Read-only stream of recent sanitized log entries (newest last). */
  readonly entries = this.entriesSignal.asReadonly();

  /** Total count of buffered log entries. */
  readonly entryCount = computed(() => this.entriesSignal().length);

  /** Current minimum severity threshold. */
  readonly minLevel = this.minLevelSignal.asReadonly();

  /**
   * Updates the minimum severity level recorded by the logger.
   *
   * @param level New minimum log severity.
   */
  setMinLevel(level: LogLevel): void {
    this.minLevelSignal.set(level);
  }

  /**
   * Records a debug-level diagnostic entry.
   */
  debug(source: string, message: string, details?: Record<string, unknown>): void {
    this.log('debug', source, message, details);
  }

  /**
   * Records an informational lifecycle or user-action entry.
   */
  info(source: string, message: string, details?: Record<string, unknown>): void {
    this.log('info', source, message, details);
  }

  /**
   * Records a recoverable warning condition.
   */
  warn(source: string, message: string, details?: Record<string, unknown>): void {
    this.log('warn', source, message, details);
  }

  /**
   * Records an error condition with sanitized metadata.
   */
  error(source: string, message: string, details?: Record<string, unknown>): void {
    this.log('error', source, message, details);
  }

  /**
   * Clears all buffered log entries from memory.
   */
  clear(): void {
    this.entriesSignal.set([]);
  }

  private log(
    level: LogLevel,
    source: string,
    message: string,
    details?: Record<string, unknown>,
  ): void {
    if (LOG_LEVEL_PRIORITY[level] < LOG_LEVEL_PRIORITY[this.minLevelSignal()]) {
      return;
    }

    const sanitizedDetails = details
      ? (this.sanitizeValue(details, 0) as Record<string, unknown>)
      : undefined;

    const entry: LogEntry = {
      id: this.nextId++,
      timestamp: new Date().toISOString(),
      level,
      source,
      message,
      ...(sanitizedDetails ? { details: sanitizedDetails } : {}),
    };

    this.entriesSignal.update((current) => {
      const next = [...current, entry];
      return next.length > MAX_LOG_ENTRIES ? next.slice(next.length - MAX_LOG_ENTRIES) : next;
    });

    this.writeToConsole(entry);
  }

  private sanitizeValue(value: unknown, depth: number): unknown {
    if (depth >= MAX_SANITIZE_DEPTH) {
      return '[MAX_DEPTH]';
    }
    if (value === null || value === undefined) {
      return value;
    }
    if (value instanceof Error) {
      return {
        name: value.name,
        message: value.message,
      };
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.sanitizeValue(item, depth + 1));
    }
    if (typeof value === 'object') {
      const record = value as Record<string, unknown>;
      const sanitized: Record<string, unknown> = {};
      for (const [key, entryValue] of Object.entries(record)) {
        sanitized[key] = SENSITIVE_KEY_PATTERN.test(key)
          ? '[REDACTED]'
          : this.sanitizeValue(entryValue, depth + 1);
      }
      return sanitized;
    }
    return value;
  }

  private writeToConsole(entry: LogEntry): void {
    const prefix = `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.source}] ${entry.message}`;
    switch (entry.level) {
      case 'debug':
        if (entry.details) {
          console.debug(prefix, entry.details);
        } else {
          console.debug(prefix);
        }
        break;
      case 'info':
        if (entry.details) {
          console.info(prefix, entry.details);
        } else {
          console.info(prefix);
        }
        break;
      case 'warn':
        if (entry.details) {
          console.warn(prefix, entry.details);
        } else {
          console.warn(prefix);
        }
        break;
      case 'error':
        if (entry.details) {
          console.error(prefix, entry.details);
        } else {
          console.error(prefix);
        }
        break;
    }
  }
}
