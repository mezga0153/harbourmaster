import type { Command, UnreadSave, WorkerMessage } from '../protocol';
import { TICKS_PER_DAY } from '../sim/types';
import { DEFAULT_PILOT, type PilotId } from '../sim/systems/boats/pilots';
import { World } from '../sim/world';
import { asideSlots, AUTOSAVE, dropSave, loadSave, setAside, writeSave } from './storage';

// The sim worker owns the game state. See plan.md §11, Threads.

const LOOP_MS = 100;
/** How soon after the player does something the game is saved. */
const SAVE_AFTER_MS = 2000;

const ctx = self as unknown as {
  postMessage(msg: WorkerMessage): void;
  onmessage: ((e: MessageEvent<Command>) => void) | null;
};

let world: World | null = null;
/** The game saved in this browser, read at boot, for the title screen's Carry on. */
let restored: World | null = null;
/**
 * What is in the autosave's slot, if this version cannot read it. It stays
 * there, for a later version that can, until another game is to be saved
 * over it, which sets it aside first.
 */
let unread: { data: unknown } | null = null;
/** Whether that save has been read: a pick before then waits for it. */
let booted = false;
const queued: Command[] = [];
let saveSoon: ReturnType<typeof setTimeout> | undefined;
/** Dev server only: what the debug overlays want each frame, and what works it out; see src/debug/. */
let debugWant: import('../debug/types').DebugWant | null = null;
/** Dev server only: the ship pathing picked in the debug menu, kept for each game started. */
let pilot: PilotId = DEFAULT_PILOT;
let debugCollect: typeof import('../debug/collect').collect | null = null;

function randomSeed(): number {
  return Math.floor(Math.random() * 1_000_000);
}

function start(w: World): void {
  const first = !world;
  world = w;
  if (import.meta.env.DEV) w.pilot = pilot;
  restored = null;
  ctx.postMessage({ type: 'init', map: w.map.toData(), seed: w.seed });
  // Clear the pending changes; the init message already carries them.
  w.drainTileChanges();
  w.drainPlotChanges();
  if (!first) return;
  setInterval(loop, LOOP_MS);
  // What the page sent while the title screen was up.
  queueMicrotask(() => queued.splice(0).forEach(handle));
}

/** Tell the page something went wrong here, for the play log. */
function fault(kind: 'sim' | 'save' | 'autosave', err: unknown): void {
  const e = err as { message?: unknown; stack?: unknown } | null;
  ctx.postMessage({
    type: 'fault',
    kind,
    message: String((e && e.message) || err).slice(0, 500),
    stack: e && e.stack ? String(e.stack).slice(0, 2000) : undefined,
  });
}

function save(manual: boolean, quiet = false): void {
  if (!world) {
    if (quiet) ctx.postMessage({ type: 'saved' });
    return;
  }
  const data = world.toSave();
  const kept = unread ? setAside(unread.data).then(() => (unread = null)) : Promise.resolve();
  kept
    .then(() => writeSave(data))
    .then(
      () =>
        manual &&
        !quiet &&
        world &&
        postFrame([{ kind: 'message', text: 'Game saved.', tone: 'good' }]),
      (err) => {
        console.error('Save failed', err);
        fault('save', err);
        // Not written over the port that could not be set aside.
        if (unread) {
          tell(
            'This port is not being saved: there is no room to keep the one saved here before it, which this version cannot read. Save this one to a file from Settings.',
            'bad',
          );
        }
      },
    )
    .finally(() => quiet && ctx.postMessage({ type: 'saved' }));
}

/** Something the player should read: on the title screen before a game is up, else in the game. */
function tell(text: string, tone: 'good' | 'bad'): void {
  if (world) postFrame([{ kind: 'message', text, tone }]);
  else if (tone === 'bad') ctx.postMessage({ type: 'refused', text });
}

/**
 * Until the player picks on the title screen, only the picks start a game:
 * the save in this browser, a new port or a save file (or, on the dev server,
 * the debug bridge's); anything else waits for it.
 */
function handle(cmd: Command): void {
  if (!booted) {
    queued.push(cmd);
    return;
  }
  if (cmd.type === 'exportUnread') return void exportUnread(cmd.slot);
  if (cmd.type === 'dropUnread') return void dropUnread(cmd.slot);
  if (!world) {
    if (cmd.type === 'continue') {
      const fresh = !restored;
      start(restored ?? World.create(randomSeed()));
      if (fresh) save(false);
    } else if (cmd.type === 'newGame' || cmd.type === 'importSave' || cmd.type === 'loadSave') {
      begin(cmd);
    } else queued.push(cmd);
    return;
  }
  if (cmd.type === 'continue') return;
  if (cmd.type === 'newGame' || cmd.type === 'importSave' || cmd.type === 'loadSave') {
    return begin(cmd);
  }
  if (cmd.type === 'save') {
    save(true, cmd.quiet);
  } else if (cmd.type === 'exportSave') {
    ctx.postMessage({ type: 'exported', save: world.toSave(), forReport: cmd.forReport });
  } else if (cmd.type === 'debug') {
    // The published game takes only the million (Shift+M); the rest is dev only.
    if (import.meta.env.DEV) {
      world.debug(cmd);
      pilot = cmd.pilot ?? pilot;
    } else if (cmd.cash) world.debug({ type: 'debug', cash: 1_000_000 });
  } else if (cmd.type === 'dumpSave') {
    if (import.meta.env.DEV) ctx.postMessage({ type: 'dump', save: world.toSave() });
  } else if (cmd.type === 'debugView') {
    if (import.meta.env.DEV) {
      debugWant = cmd.want;
      if (!debugCollect) void import('../debug/collect').then((m) => (debugCollect = m.collect));
    }
  } else {
    world.command(cmd);
    // What the player did is saved soon after, not only at the end of the
    // day: an upgrade or a plot bought is not lost if the page goes.
    saveSoon ??= setTimeout(() => {
      saveSoon = undefined;
      save(false);
    }, SAVE_AFTER_MS);
  }
}

/** A new port, a save file or (dev server) the debug bridge's game, in place of any being played. */
function begin(cmd: Extract<Command, { type: 'newGame' | 'importSave' | 'loadSave' }>): void {
  if (cmd.type === 'newGame') {
    const w = World.create(cmd.seed ?? randomSeed());
    w.difficulty = cmd.difficulty ?? 'hard';
    start(w);
    save(false);
  } else if (cmd.type === 'importSave') {
    // Only a save this version can read; the game goes on as it was if not.
    let ok = false;
    try {
      ok = World.isValidSave(cmd.save);
    } catch {
      // Not shaped like a save at all.
    }
    if (!ok) return tell(`${cmd.name} is not a Harbourmaster save this version can read.`, 'bad');
    try {
      start(World.fromSave(cmd.save as Parameters<typeof World.fromSave>[0]));
    } catch (err) {
      console.error(err);
      fault('sim', err);
      return tell(`${cmd.name} could not be loaded.`, 'bad');
    }
    save(false);
    tell(`Loaded ${cmd.name}.`, 'good');
  } else if (cmd.type === 'loadSave') {
    if (import.meta.env.DEV && World.isValidSave(cmd.save)) {
      start(World.fromSave(cmd.save));
      save(false);
    }
  }
}

function postFrame(extra: ReturnType<World['drainEvents']> = []): void {
  if (!world) return;
  ctx.postMessage({
    type: 'frame',
    snapshot: world.snapshot(),
    tiles: world.drainTileChanges(),
    plots: world.drainPlotChanges(),
    events: [...world.drainEvents(), ...extra],
  });
  if (import.meta.env.DEV && debugWant && debugCollect) {
    try {
      ctx.postMessage({ type: 'debugView', view: debugCollect(world, debugWant) });
    } catch (err) {
      console.warn('Debug overlays:', err);
    }
  }
}

function loop(): void {
  if (!world) return;
  const dayBefore = Math.floor(world.tick / TICKS_PER_DAY);
  try {
    for (let i = 0; i < world.speed; i++) world.step();
  } catch (err) {
    console.error(err);
    fault('sim', err);
    world.speed = 0;
    postFrame([
      {
        kind: 'message',
        text: 'Something went wrong and the game was paused. Tell us how in Settings: Report a bug.',
        tone: 'bad',
      },
    ]);
    return;
  }
  postFrame();
  if (Math.floor(world.tick / TICKS_PER_DAY) !== dayBefore) save(false);
}

ctx.onmessage = (e) => handle(e.data);

async function exportUnread(slot: string): Promise<void> {
  try {
    const save = await loadSave(slot);
    if (save !== undefined) ctx.postMessage({ type: 'unreadable', slot, save });
  } catch (err) {
    console.error(err);
    tell('That port could not be read from this browser. Reload the page and try again.', 'bad');
  }
}

async function dropUnread(slot: string): Promise<void> {
  // Only ever one it cannot read: never the game being played.
  if (slot === AUTOSAVE && !unread) return;
  if (slot === AUTOSAVE) unread = null;
  await dropSave(slot).catch((err) => console.error(err));
}

/** What can be told of a save this version cannot read, whatever shape it is. */
function unreadView(slot: string, data: unknown): UnreadSave {
  const d = data as { town?: { name?: unknown }; tick?: unknown } | null;
  const town = d?.town?.name;
  return {
    slot,
    town: typeof town === 'string' ? town : undefined,
    tick: Number.isFinite(d?.tick) ? (d!.tick as number) : undefined,
  };
}

/** Reads the game saved in this browser and tells the title screen what it holds. */
async function boot(): Promise<void> {
  const views: UnreadSave[] = [];
  let failed = false;
  try {
    const data = await loadSave();
    try {
      if (data && World.isValidSave(data)) restored = World.fromSave(data);
      else if (data) throw new Error('an autosave this version cannot read');
    } catch (err) {
      console.warn('The autosave is from an older or broken version', err);
      fault('autosave', err);
      unread = { data };
      views.push(unreadView(AUTOSAVE, data));
    }
    for (const slot of await asideSlots()) views.push(unreadView(slot, await loadSave(slot)));
  } catch (err) {
    console.warn('Could not read what is saved in this browser', err);
    fault('autosave', err);
    failed = !restored && !unread;
  }
  const w = restored;
  ctx.postMessage({
    type: 'autosave',
    save: w && { seed: w.seed, tick: w.tick, cash: w.cash, tier: w.tier, difficulty: w.difficulty },
    unread: views,
    failed,
  });
  booted = true;
  for (const cmd of queued.splice(0)) handle(cmd);
}

void boot();
