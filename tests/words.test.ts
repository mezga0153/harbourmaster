import { describe, expect, it } from 'vitest';
import { An, an, many } from '../src/sim/helpers';
import { warnWaiting } from '../src/sim/systems/boats/berthing';
import { judgeVisit } from '../src/sim/systems/economy';
import { openLandmark } from '../src/sim/systems/townBusiness';
import { LANDMARKS } from '../src/sim/town';
import { World } from '../src/sim/world';

function messages(w: World): string[] {
  return w.drainEvents().flatMap((e) => (e.kind === 'message' ? [e.text] : []));
}

describe('The words of messages', () => {
  it('give a name its article and one of a thing no plural', () => {
    expect(an('cannery')).toBe('a cannery');
    expect(an('ice house')).toBe('an ice house');
    expect(An('Old Cod Partnership')).toBe('An Old Cod Partnership');
    expect(An('Kelp & Sons')).toBe('A Kelp & Sons');
    expect(many(1, 'crates')).toBe('1 crate');
    expect(many(0, 'crates')).toBe('0 crates');
    expect(many(1, 'tonnes of coal')).toBe('1 tonne of coal');
    expect(many(12, 'crates of canned fish')).toBe('12 crates of canned fish');
  });

  it('read right for a boat with one crate, from a line with a vowel', () => {
    const w = World.create(7, 96);
    const boat = w.boats[0];
    Object.assign(boat, { company: 'Old Cod Partnership', crates: 1, state: 'anchored' });
    boat.anchorTicks = 1000;
    w.drainEvents();
    warnWaiting(w, boat, 1500);
    expect(messages(w)[0]).toMatch(/^An Old Cod Partnership boat has waited .* with 1 crate on/);
    judgeVisit(w, boat, true);
    expect(messages(w)[0]).toMatch(/^An Old Cod Partnership boat gave up and left with 1 crate\./);
  });

  it('read right as the town opens its fish market and wants an ice house', () => {
    const w = World.create(7, 96);
    w.town!.landmarks = 1;
    w.drainEvents();
    openLandmark(w, LANDMARKS[0]);
    expect(messages(w).join('\n')).toMatch(
      /opens its fish market\..* Next it wants an ice house: /,
    );
  });
});
