import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Command, WorkerMessage } from '../src/protocol';
import { saveExit } from '../src/ui/saveExit';
import { World } from '../src/sim/world';

// A port saved in this browser that this version cannot read is never
// written over: it stays in its slot till another port is saved, and is set
// aside in one of its own then. The worker itself, on a stand-in for the
// browser's database.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** As much of IndexedDB as src/worker/storage.ts uses, over `slots`. */
function database(slots: Map<string, unknown>, refuse: (op: string, key: string) => boolean): Any {
  let active: Any;
  const ask = (op: string, key: string, act: () => unknown) => {
    const req: Any = {};
    const tx = active;
    queueMicrotask(() => {
      if (refuse(op, key)) {
        req.error = new Error(`no ${op}`);
        if (tx && op !== 'open') tx.error = req.error;
        req.onerror?.();
        return;
      }
      req.result = act();
      req.onsuccess?.();
    });
    return req;
  };
  const store = {
    get: (k: string) => ask('get', k, () => structuredClone(slots.get(k))),
    put: (v: unknown, k: string) => {
      const kept = structuredClone(v);
      return ask('put', k, () => (slots.set(k, kept), k));
    },
    delete: (k: string) => ask('delete', k, () => void slots.delete(k)),
    getAllKeys: () => ask('keys', '', () => [...slots.keys()]),
  };
  const db = {
    transaction: () => {
      const before = new Map(slots);
      const tx: Any = { objectStore: () => store };
      active = tx;
      queueMicrotask(() =>
        queueMicrotask(() => {
          if (tx.error || refuse('commit', '')) {
            slots.clear();
            before.forEach((v, k) => slots.set(k, v));
            tx.onabort();
          } else tx.oncomplete();
        }),
      );
      return tx;
    },
    close: () => {},
  };
  return { open: () => ask('open', '', () => db) };
}

let slots: Map<string, unknown>;
let refuse: (op: string, key: string) => boolean;
let sent: WorkerMessage[];

/** The page opened: the worker started afresh, and what it says is saved. */
async function open() {
  vi.resetModules();
  sent = [];
  const self: Any = { postMessage: (m: WorkerMessage) => sent.push(m) };
  vi.stubGlobal('self', self);
  vi.stubGlobal(
    'indexedDB',
    database(slots, (op, key) => refuse(op, key)),
  );
  await import('../src/worker/sim.worker');
  await vi.waitFor(() => expect(sent.some((m) => m.type === 'autosave')).toBe(true));
  const title = sent.find((m) => m.type === 'autosave') as Extract<
    WorkerMessage,
    { type: 'autosave' }
  >;
  return { title, send: (cmd: Command) => self.onmessage({ data: cmd }) };
}

const seedOf = (slot: string) => (slots.get(slot) as Any)?.seed;
const aside = () => [...slots.keys()].filter((k) => k !== 'autosave');

/** A port of an older version, by its number. */
function oldPort(seed: number): Any {
  return { ...World.create(seed, 96).toSave(), version: 3, tick: 85_000 };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  slots = new Map();
  refuse = () => false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('A port saved in this browser that this version cannot read', () => {
  it('is told of on the title screen, and set aside as another port is saved', async () => {
    const old = oldPort(11);
    slots.set('autosave', old);
    const { title, send } = await open();
    expect(title.save).toBeNull();
    expect(title.unread).toEqual([{ slot: 'autosave', town: old.town.name, tick: 85_000 }]);
    // Left where it is until then, for a later version to carry on from.
    expect([...slots.keys()]).toEqual(['autosave']);
    send({ type: 'newGame', seed: 22 });
    await vi.waitFor(() => expect(seedOf('autosave')).toBe(22));
    expect(aside()).toHaveLength(1);
    expect(slots.get(aside()[0])).toEqual(old);

    // The next visit has the new port to carry on with, and the old one still.
    const next = await open();
    expect(next.title.save?.seed).toBe(22);
    expect(next.title.unread).toEqual([{ slot: aside()[0], town: old.town.name, tick: 85_000 }]);
  });

  it('is kept whatever is wrong with it: broken as it is read, or not a game at all', async () => {
    // Bad dimensions are refused before loading.
    const broken: Any = { ...World.create(12, 96).toSave(), map: null };
    expect(World.isValidSave(broken)).toBe(false);
    for (const data of [broken, { version: 11, cash: 5, contracts: [] }, 'rubbish']) {
      slots = new Map([['autosave', data]]);
      const { title, send } = await open();
      expect(title.save).toBeNull();
      expect(title.unread).toHaveLength(1);
      send({ type: 'continue' });
      await vi.waitFor(() => expect((slots.get('autosave') as Any).map).toBeTruthy());
      expect(slots.get(aside()[0])).toEqual(data);
    }
  });

  it('does not push out one set aside before', async () => {
    for (const seed of [31, 32]) {
      slots.set('autosave', oldPort(seed));
      const { send } = await open();
      send({ type: 'newGame', seed: 40 });
      await vi.waitFor(() => expect(seedOf('autosave')).toBe(40));
    }
    expect(aside().map(seedOf).sort()).toEqual([31, 32]);
  });

  it('is not saved over when there is no room to set it aside, and the player is told', async () => {
    slots.set('autosave', oldPort(11));
    refuse = (op, key) => op === 'put' && key !== 'autosave';
    const { send } = await open();
    send({ type: 'newGame', seed: 22 });
    const said = () =>
      sent.flatMap((m) =>
        m.type === 'frame' ? m.events.flatMap((e) => (e.kind === 'message' ? [e.text] : [])) : [],
      );
    await vi.waitFor(() => expect(said().join()).toMatch(/This port is not being saved/));
    expect(seedOf('autosave')).toBe(11);
  });

  it('is handed over as it is for a file, and deleted only when asked', async () => {
    const old = oldPort(11);
    slots.set('autosave', old);
    const { send } = await open();
    send({ type: 'exportUnread', slot: 'autosave' });
    await vi.waitFor(() =>
      expect(sent).toContainEqual({ type: 'unreadable', slot: 'autosave', save: old }),
    );
    expect(slots.has('autosave')).toBe(true);
    send({ type: 'dropUnread', slot: 'autosave' });
    await vi.waitFor(() => expect(slots.size).toBe(0));
    // A port saved after that has nothing to set aside.
    send({ type: 'newGame', seed: 22 });
    await vi.waitFor(() => expect(seedOf('autosave')).toBe(22));
    expect(aside()).toEqual([]);
    // Nor is the port being played ever thrown away by it.
    send({ type: 'dropUnread', slot: 'autosave' });
    await new Promise((r) => setTimeout(r, 20));
    expect(seedOf('autosave')).toBe(22);
  });

  it('is told apart from a browser that gives nothing, and from a port it can read', async () => {
    refuse = (op) => op === 'open';
    expect((await open()).title).toMatchObject({ save: null, unread: [], failed: true });
    refuse = () => false;
    slots.set('autosave', World.create(13, 96).toSave());
    const { title } = await open();
    expect(title.save?.seed).toBe(13);
    expect(title).toMatchObject({ unread: [], failed: false });
  });
});

it('rejects malformed candidates without replacing the active port', async () => {
  const valid = World.create(7, 96).toSave();
  slots.set('autosave', valid);
  const { send } = await open();
  send({ type: 'continue' });
  for (const patch of [
    { tick: undefined },
    { tick: -1 },
    { speed: 100 },
    { trucks: undefined },
    { people: [null] },
    { map: { ...valid.map, h: 8 } },
  ]) {
    const save = { ...valid, ...patch };
    expect(World.isValidSave(save)).toBe(false);
    send({ type: 'importSave', save, name: 'invalid.json' });
  }
  expect(sent.filter((m) => m.type === 'init')).toHaveLength(1);
  expect(slots.get('autosave')).toBe(valid);
});

it('rotates a readable game only on replacement and acknowledges only committed writes', async () => {
  slots.set('autosave', World.create(7, 96).toSave());
  const { send } = await open();
  refuse = (op) => op === 'commit';
  send({ type: 'importSave', save: World.create(9, 96).toSave(), name: 'another.json' });
  send({ type: 'save', quiet: 1 });
  await vi.waitFor(() => expect(sent).toContainEqual({ type: 'saved', request: 1, ok: false }));
  expect(seedOf('autosave')).toBe(7);
  expect(slots.has('previous')).toBe(false);
  refuse = () => false;
  send({ type: 'save', quiet: 2 });
  await vi.waitFor(() => expect(sent).toContainEqual({ type: 'saved', request: 2, ok: true }));
  expect(seedOf('autosave')).toBe(9);
  expect(seedOf('previous')).toBe(7);
  send({ type: 'newGame', seed: 11 });
  await vi.waitFor(() => expect(seedOf('previous')).toBe(9));
  expect(seedOf('autosave')).toBe(11);
});

it('ignores a late reply after a timeout, retry or cancellation', () => {
  vi.useFakeTimers();
  const exit = saveExit(),
    leave = vi.fn(),
    send = vi.fn();
  exit.begin(send);
  vi.advanceTimersByTime(3001);
  expect(exit.state.value).toBe('timeout');
  exit.begin(send);
  exit.finish(1, true, leave);
  expect(exit.state.value).toBe('saving');
  exit.finish(2, false, leave);
  expect(exit.state.value).toBe('failed');
  exit.begin(send);
  exit.cancel();
  exit.finish(3, true, leave);
  expect(leave).not.toHaveBeenCalled();
  exit.begin(send);
  exit.finish(4, true, leave);
  expect(leave).toHaveBeenCalledOnce();
});
