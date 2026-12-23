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
        const req = fn(db.transaction(STORE, mode).objectStore(STORE));
        req.onsuccess = () => {
          resolve(req.result);
          db.close();
        };
        req.onerror = () => {
          reject(req.error);
          db.close();
        };
      }),
  );
}

export function loadSave(slot = AUTOSAVE): Promise<SaveData | undefined> {
  return run('readonly', (s) => s.get(slot));
}

export function writeSave(data: SaveData, slot = AUTOSAVE): Promise<IDBValidKey> {
  return run('readwrite', (s) => s.put(data, slot));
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
