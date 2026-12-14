import { InjectionToken } from '@angular/core';

/**
 * Abstract binary key-value persistence store used by `WebSqliteAdapter`
 * to persist SQLite database images across browser reloads and restarts.
 */
export interface BinaryPersistenceStore {
  readonly storeName: string;
  load(key: string): Promise<Uint8Array | null>;
  save(key: string, data: Uint8Array): Promise<void>;
  exists(key: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

export const BINARY_PERSISTENCE_STORE = new InjectionToken<BinaryPersistenceStore>(
  'BINARY_PERSISTENCE_STORE',
);

const IDB_NAME = 'uba_offline_storage';
const IDB_VERSION = 1;
const IDB_STORE_NAME = 'sqlite_databases';

/**
 * Browser IndexedDB-backed binary persistence store.
 * Persists SQLite binary images durably inside the browser profile.
 */
export class IndexedDbBinaryStore implements BinaryPersistenceStore {
  readonly storeName = 'IndexedDB';

  async load(key: string): Promise<Uint8Array | null> {
    const db = await this.openIdb();
    try {
      return await new Promise<Uint8Array | null>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.get(key);
        req.onsuccess = () => {
          const result = req.result;
          if (result instanceof Uint8Array) {
            resolve(result);
          } else if (result instanceof ArrayBuffer) {
            resolve(new Uint8Array(result));
          } else {
            resolve(null);
          }
        };
        req.onerror = () => reject(req.error ?? new Error('Failed to load from IndexedDB'));
      });
    } finally {
      db.close();
    }
  }

  async save(key: string, data: Uint8Array): Promise<void> {
    const db = await this.openIdb();
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.put(copy, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to save to IndexedDB'));
        tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
      });
    } finally {
      db.close();
    }
  }

  async exists(key: string): Promise<boolean> {
    const db = await this.openIdb();
    try {
      return await new Promise<boolean>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readonly');
        const store = tx.objectStore(IDB_STORE_NAME);
        const req = store.count(key);
        req.onsuccess = () => resolve(req.result > 0);
        req.onerror = () => reject(req.error ?? new Error('Failed to check IndexedDB key'));
      });
    } finally {
      db.close();
    }
  }

  async remove(key: string): Promise<void> {
    const db = await this.openIdb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE_NAME, 'readwrite');
        const store = tx.objectStore(IDB_STORE_NAME);
        store.delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Failed to remove key from IndexedDB'));
      });
    } finally {
      db.close();
    }
  }

  private openIdb(): Promise<IDBDatabase> {
    return new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB is unavailable in this environment.'));
        return;
      }

      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE_NAME)) {
          db.createObjectStore(IDB_STORE_NAME);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
    });
  }
}

/**
 * In-memory `BinaryPersistenceStore` used in unit/integration test environments
 * where browser IndexedDB is absent.
 */
export class MemoryBinaryStore implements BinaryPersistenceStore {
  readonly storeName = 'InMemory';
  private readonly store = new Map<string, Uint8Array>();

  async load(key: string): Promise<Uint8Array | null> {
    const existing = this.store.get(key);
    return existing ? new Uint8Array(existing) : null;
  }

  async save(key: string, data: Uint8Array): Promise<void> {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    this.store.set(key, copy);
  }

  async exists(key: string): Promise<boolean> {
    return this.store.has(key);
  }

  async remove(key: string): Promise<void> {
    this.store.delete(key);
  }
}
