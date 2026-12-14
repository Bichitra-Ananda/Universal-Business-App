import { TestBed } from '@angular/core/testing';
import { LoggerService } from './logger.service';

describe('LoggerService', () => {
  let logger: LoggerService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    logger = TestBed.inject(LoggerService);
    logger.clear();
    logger.setMinLevel('debug');
  });

  it('records entries respecting the configured minimum log level', () => {
    logger.setMinLevel('warn');
    logger.debug('Test', 'debug skipped');
    logger.info('Test', 'info skipped');
    logger.warn('Test', 'warn kept');
    logger.error('Test', 'error kept');

    const entries = logger.entries();
    expect(entries.length).toBe(2);
    expect(entries[0]?.level).toBe('warn');
    expect(entries[1]?.level).toBe('error');
  });

  it('redacts sensitive keys recursively in log details', () => {
    logger.info('Auth', 'Attempt', {
      userId: 'alice',
      password: 'plain-password',
      nested: {
        sessionToken: 'secret-token',
        safeField: 'ok',
      },
    });

    const details = logger.entries()[0]?.details;
    expect(details?.['userId']).toBe('alice');
    expect(details?.['password']).toBe('[REDACTED]');
    expect((details?.['nested'] as Record<string, unknown>)['sessionToken']).toBe('[REDACTED]');
    expect((details?.['nested'] as Record<string, unknown>)['safeField']).toBe('ok');
  });

  it('clears buffered entries cleanly', () => {
    logger.info('Test', 'entry');
    expect(logger.entryCount()).toBe(1);
    logger.clear();
    expect(logger.entryCount()).toBe(0);
  });
});
