import { TestBed } from '@angular/core/testing';
import { ElectronBridgeApi } from './electron-bridge.model';
import { ElectronSqliteAdapter } from './electron-sqlite.adapter';

describe('ElectronSqliteAdapter', () => {
  const originalBridge = (window as { ubaElectron?: ElectronBridgeApi }).ubaElectron;

  afterEach(() => {
    const win = window as { ubaElectron?: ElectronBridgeApi };
    if (originalBridge) {
      win.ubaElectron = originalBridge;
    } else {
      delete win.ubaElectron;
    }
  });

  it('delegates open, parameterized queries, transactions, and close through window.ubaElectron', async () => {
    const calls: string[] = [];
    const mockBridge: ElectronBridgeApi = {
      getAppInfo: async () => ({
        platform: 'win32',
        arch: 'x64',
        electronVersion: '45.7.0',
        nodeVersion: '24.23.0',
        appVersion: '0.1.0',
        userDataPath: 'C:\\AppData\\UBA',
      }),
      database: {
        open: async (opts) => {
          calls.push(`open:${opts.databaseName}`);
          return { locationLabel: 'C:\\AppData\\UBA\\databases\\test.sqlite' };
        },
        close: async () => {
          calls.push('close');
        },
        exists: async () => true,
        execute: async (sql) => {
          calls.push(`exec:${sql}`);
          return { changes: 1, lastInsertRowId: 1 };
        },
        query: async () => [{ ok: 1 }],
        queryOne: async () => ({ ok: 1 }),
        beginTransaction: async () => {
          calls.push('begin');
        },
        commitTransaction: async () => {
          calls.push('commit');
        },
        rollbackTransaction: async () => {
          calls.push('rollback');
        },
        getSizeBytes: async () => 4096,
        exportBinary: async () => new Uint8Array([1, 2, 3]),
        importBinary: async () => {
          calls.push('import');
        },
        deleteStorage: async () => {
          calls.push('delete');
        },
      },
      files: {
        saveFile: async () => ({ saved: true, canceled: false }),
      },
    };

    (window as { ubaElectron?: ElectronBridgeApi }).ubaElectron = mockBridge;

    TestBed.configureTestingModule({
      providers: [ElectronSqliteAdapter],
    });
    const adapter = TestBed.inject(ElectronSqliteAdapter);

    await adapter.open({ databaseName: 'test' });
    expect(adapter.isOpen()).toBe(true);
    expect(adapter.locationLabel).toContain('test.sqlite');

    await adapter.transaction(async () => {
      await adapter.execute('INSERT INTO t VALUES (?)', ['a']);
    });

    await expect(
      adapter.transaction(async () => {
        throw new Error('tx abort');
      }),
    ).rejects.toThrow('tx abort');

    await adapter.close();
    expect(adapter.isOpen()).toBe(false);
    expect(calls).toEqual([
      'open:test',
      'begin',
      'exec:INSERT INTO t VALUES (?)',
      'commit',
      'begin',
      'rollback',
      'close',
    ]);
  });

  it('throws PLATFORM_UNSUPPORTED if Electron bridge is missing', async () => {
    delete (window as { ubaElectron?: ElectronBridgeApi }).ubaElectron;
    TestBed.configureTestingModule({
      providers: [ElectronSqliteAdapter],
    });
    const adapter = TestBed.inject(ElectronSqliteAdapter);
    await expect(adapter.open({ databaseName: 'test' })).rejects.toThrow(/IPC bridge/);
  });
});
