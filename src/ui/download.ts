import type { SaveData } from '../sim/world';
import { TICKS_PER_DAY } from '../sim/types';
import { pushMessage, seed, snapshot } from './store';

/** Hand the player the game as a file to keep, named for the port and the day. */
export function downloadSave(save: SaveData): void {
  const s = snapshot.peek();
  const day = s ? Math.floor(s.tick / TICKS_PER_DAY) + 1 : 1;
  const port = (s?.town?.name ?? `port ${seed.peek()}`).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const name = `harbourmaster-${port}-day-${day}.json`;
  download(save, name);
  pushMessage(`Saved to ${name}.`, 'good');
}

/** Hand the player `data` as a JSON file called `name`. */
export function download(data: unknown, name: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
