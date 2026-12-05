import { describe, expect, it } from 'vitest';
import { World } from '../src/sim/world';
import { freeBerths } from '../src/sim/systems/boats/berthing';
import { boatWhy } from '../src/sim/systems/snapshot';
import { walkParts } from '../src/sim/systems/workforce/dockhands';

// A boat is sent only to a berth something can unload it at: a jib crane
// with storage beside it, or dockhands who can walk to it.

function smackBerths(w: World): number {
  return freeBerths(w, w.map.entry, 2, false).length;
}

/** A new port with its first boat back out at the anchorage, its one berth free. */
function port(): World {
  const w = World.create(7, 96);
  for (const b of w.boats) {
    b.berth = -1;
    b.state = 'anchored';
  }
  return w;
}

describe('Berths for boats unloaded by hand', () => {
  it('are kept for when the port has dockhands', () => {
    const w = port();
    expect(smackBerths(w)).toBeGreaterThan(0);
    w.people = w.people.filter((p) => p.kind !== 'dockhand');
    expect(smackBerths(w)).toBe(0);
    expect(boatWhy(w, w.boats[0])).toMatch(/^Nobody to unload it: the port has no dockhands/);
  });

  it('are only where a dockhand can walk to', () => {
    const w = port();
    const m = w.map;
    const part = walkParts(w);
    // Out in a field no path runs to.
    const away = [...part.keys()].find(
      (i) => m.isLand(i) && !part[i] && m.neighbors4(i).every((n) => !part[n]),
    )!;
    for (const p of w.people) {
      if (p.kind !== 'dockhand') continue;
      p.x = m.xOf(away) + 0.5;
      p.y = m.yOf(away) + 0.5;
    }
    expect(smackBerths(w)).toBe(0);
    expect(boatWhy(w, w.boats[0])).toMatch(/^None of the dockhands can get to a berth it fits/);
  });
});
