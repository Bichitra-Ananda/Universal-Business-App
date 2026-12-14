import { TestBed } from '@angular/core/testing';
import type { CapacitorSQLitePlugin } from '@capacitor-community/sqlite';
import type { FilesystemPlugin } from '@capacitor/filesystem';
import { uint8ArrayToBase64 } from '../crypto-hash.util';
import {
  CAPACITOR_FILESYSTEM_PLUGIN,
  CAPACITOR_SQLITE_PLUGIN,
  CapacitorSqliteAdapter,
} from './capacitor-sqlite.adapter';

describe('CapacitorSqliteAdapter', () => {
  it('opens connection, runs parameterized queries, manages transactions, and closes cleanly', async () => {
    const calls: string[] = [];

    const mockSqlite = {
      isDatabase: vi.fn(async () => ({ result: true })),
      checkConnectionsConsistency: vi.fn(async () => ({ result: false })),
      createConnection: vi.fn(async () => {
        calls.push('createConnection');
      }),
      open: vi.fn(async () => {
        calls.push('open');
      }),
      execute: vi.fn(async (opts: { statements?: string }) => {
        calls.push(`execute:${opts.statements}`);
        return { changes: { changes: 0 } };
      }),
      getUrl: vi.fn(async () => ({ url: 'file:///data/user/0/app/databases/testSQLite.db' })),
      run: vi.fn(
        async (opts: { statement?: string; values?: unknown[]; transaction?: boolean }) => {
          calls.push(`run:${opts.statement}:tx=${opts.transaction}:${JSON.stringify(opts.values)}`);
          return { changes: { changes: 1, lastId: 7 } };
        },
      ),
      query: vi.fn(async () => ({ values: [{ id: 1, active: 1 }] })),
      beginTransaction: vi.fn(async () => {
        calls.push('beginTx');
      }),
      commitTransaction: vi.fn(async () => {
        calls.push('commitTx');
      }),
      rollbackTransaction: vi.fn(async () => {
        calls.push('rollbackTx');
      }),
      close: vi.fn(async () => {
        calls.push('close');
      }),
      closeConnection: vi.fn(async () => {
        calls.push('closeConnection');
      }),
      deleteDatabase: vi.fn(async () => {
        calls.push('deleteDatabase');
      }),
    } as unknown as CapacitorSQLitePlugin;

    const storedFiles = new Map<string, string>();
    const mockFs = {
      stat: vi.fn(async () => ({ size: 4096 })),
      readFile: vi.fn(async ({ path }: { path: string }) => ({
        data: storedFiles.get(path) ?? '',
      })),
      writeFile: vi.fn(async ({ path, data }: { path: string; data: string }) => {
        storedFiles.set(path, data);
        return { uri: path };
      }),
    } as unknown as FilesystemPlugin;

    TestBed.configureTestingModule({
      providers: [
        CapacitorSqliteAdapter,
        { provide: CAPACITOR_SQLITE_PLUGIN, useValue: mockSqlite },
        { provide: CAPACITOR_FILESYSTEM_PLUGIN, useValue: mockFs },
      ],
    });

    const adapter = TestBed.inject(CapacitorSqliteAdapter);
    await adapter.open({ databaseName: 'uba_android', createIfMissing: false });
    expect(adapter.isOpen()).toBe(true);
    expect(adapter.locationLabel).toContain('testSQLite.db');
    await expect(adapter.getSizeBytes()).resolves.toBe(4096);

    await adapter.transaction(async () => {
      const res = await adapter.execute('INSERT INTO users (active) VALUES (?)', [true]);
      expect(res.changes).toBe(1);
      expect(res.lastInsertRowId).toBe(7);
    });

    await expect(
      adapter.transaction(async () => {
        throw new Error('tx abort');
      }),
    ).rejects.toThrow('tx abort');

    const rows = await adapter.query<{ id: number; active: number }>('SELECT * FROM users');
    expect(rows.length).toBe(1);

    // Binary export & invalid import guard
    const validHeaderBytes = new Uint8Array(120);
    validHeaderBytes.set(new TextEncoder().encode('SQLite format 3\0'));
    storedFiles.set(
      'file:///data/user/0/app/databases/testSQLite.db',
      uint8ArrayToBase64(validHeaderBytes),
    );

    const exported = await adapter.exportBinary();
    expect(exported.byteLength).toBe(120);

    await expect(
      adapter.importBinary(new TextEncoder().encode('invalid-binary')),
    ).rejects.toThrow();

    await adapter.close();
    expect(adapter.isOpen()).toBe(false);
    expect(calls).toContain('beginTx');
    expect(calls).toContain('commitTx');
    expect(calls).toContain('rollbackTx');
    expect(calls).toContain('closeConnection');
  });
});
