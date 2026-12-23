import type { SaveData } from '../sim/world';

const DB_NAME = 'harbourmaster';
const STORE = 'saves';
/** The slot the game being played is saved to. */
export const AUTOSAVE = 'autosave';
/** What the slots of games set aside start with; see setAside. */
const ASIDE = 'aside ';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        try {
          const tx = db.transaction(STORE, mode);
          tx.onabort = () => reject(tx.error ?? new Error('Save transaction aborted'));
          try {
            const req = fn(tx.objectStore(STORE));
            tx.oncomplete = () => resolve(req.result);
          } catch (error) {
            tx.abort();
            reject(error);
          }
        } finally {
          // Closing waits for pending transactions.
          db.close();
        }
      }),
  );
}

export function loadSave(slot = AUTOSAVE): Promise<SaveData | undefined> {
  return run('readonly', (s) => s.get(slot));
}

/** Rotate only on replacement. Both slots change in the same transaction. */
export function writeSave(data: SaveData, previous?: SaveData): Promise<IDBValidKey> {
  return run('readwrite', (s) => {
    if (previous) s.put(previous, 'previous');
    return s.put(data, AUTOSAVE);
  });
}

/**
 * Keep a save this version cannot read in a slot of its own, before the
 * autosave's is written over: one for each port and day, so none set aside
 * before is lost to it.
 */
export function setAside(data: unknown): Promise<IDBValidKey> {
  const d = data as Partial<SaveData> | null;
  return run('readwrite', (s) => s.put(data, `${ASIDE}${d?.seed} ${d?.tick}`));
}

/** The slots of the saves set aside. */
export async function asideSlots(): Promise<string[]> {
  const keys = await run('readonly', (s) => s.getAllKeys());
  return keys.filter((k): k is string => typeof k === 'string' && k.startsWith(ASIDE));
}

export function dropSave(slot: string): Promise<undefined> {
  return run('readwrite', (s) => s.delete(slot));
}
