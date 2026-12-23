import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { IsoCamera } from '../src/render/camera';
import { World } from '../src/sim/world';
import { deliveryView } from '../src/sim/systems/delivery';
import { deliveryLabel, wireDelivery } from '../src/ui/delivery';
import { runHelpAction } from '../src/ui/learning';
import type { Actions } from '../src/ui/actions';
import { guide, narrow, selection, snapshot } from '../src/ui/store';

beforeEach(() => {
  World.startBay = false;
});
afterEach(() => {
  World.startBay = true;
  guide.value = null;
  selection.value = null;
  snapshot.value = null;
  narrow.value = false;
  vi.unstubAllGlobals();
});

it('tracks one crate through the heap, ignoring the earlier pickup and keeping the receipt at 8x', () => {
  const w = World.create(3);
  w.command({ type: 'followDelivery', active: true, entity: w.boats[0].id });
  expect(w.toSave()).not.toHaveProperty('delivery');
  const stages = new Set<string>();
  let earlier = false;
  for (let i = 0; i < 1500; i++) {
    const view = deliveryView(w)!;
    stages.add(view.phase);
    if (view.phase === 'paid') break;
    if (w.stats.trucks > 0) earlier = true;
    w.step();
  }
  expect(earlier).toBe(true);
  expect([...stages]).toEqual(['boat', 'dockhand', 'heap', 'pickup', 'paid']);
  const receipt = w.snapshot().delivery;
  expect(receipt).toMatchObject({
    phase: 'paid',
    income: expect.any(Number),
    market: { added: 4, today: 4, target: 12 },
  });
  expect(deliveryLabel(receipt)).toContain('Fish Market +4');
  for (let n = 0; n < 8; n++) w.step();
  expect(w.snapshot().delivery).toEqual(receipt);
  w.command({ type: 'followDelivery', active: false });
  expect(deliveryView(w)).toBeUndefined();
});

it('joins a load already being carried and reports payment without inventing market progress', () => {
  const w = World.create(3);
  w.town!.landmarks = 1;
  for (let i = 0; i < 500 && !w.people.some((p) => p.load.length); i++) w.step();
  const id = w.people.find((p) => p.load.length)!.id;
  w.command({ type: 'followDelivery', active: true, entity: id });
  expect(deliveryView(w)).toEqual({ phase: 'dockhand', id });
  for (let i = 0; i < 2000 && !w.delivery?.receipt; i++) w.step();
  expect(deliveryView(w)?.phase).toBe('paid');
  expect(deliveryLabel(deliveryView(w))).not.toContain('Market');
});

it('keeps the boat, jetty and heap between panels in all four views under reduced motion, then releases on pan', () => {
  const w = World.create(3);
  const cam = new IsoCamera();
  cam.setBounds(w.map.w, w.map.h);
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => fn());
  wireDelivery(
    cam,
    () => w.map,
    (cmd) => w.command(cmd),
  );
  const s = w.snapshot();
  const points = [...s.docks.inUse, s.kerb!].map(
    (i) => new Vector3(w.map.xOf(i) + 0.5, 0, w.map.yOf(i) + 0.5),
  );
  points.push(new Vector3(w.boats[0].x, 0, w.boats[0].y));

  guide.value = { id: 'start', step: 0 };
  snapshot.value = s;
  runHelpAction({ label: 'Show a boat', inspect: 'boat' }, {
    focus: (x: number, y: number) => cam.lookAt(x, y),
  } as Actions);
  expect(selection.peek()).toEqual({ type: 'entity', id: w.boats[0].id });
  expect(w.delivery).toBeUndefined();

  for (const { width, height, left, right, top, bottom, phone } of [
    { width: 1280, height: 800, left: 342, right: 988, top: 76, bottom: 708, phone: false },
    { width: 390, height: 844, left: 0, right: 390, top: 188, bottom: 510, phone: true },
  ]) {
    cam.resize(width, height);
    vi.stubGlobal('innerWidth', width);
    vi.stubGlobal('innerHeight', height);
    const panels: Record<string, Partial<DOMRect>> = {
      '.guide-coach': phone ? { bottom: top } : { right: left, top },
      '.side.panel': phone ? { top: bottom } : { left: right },
      '.dock.panel': { top: height - 92 },
    };
    vi.stubGlobal('document', {
      querySelector: (selector: string) => ({ getBoundingClientRect: () => panels[selector] }),
    });
    narrow.value = phone;
    if (phone) guide.value = { id: 'start', step: 0, practice: true, follow: true };
    for (let turns = 0; turns < 4; turns++) {
      cam.setTurns(turns);
      snapshot.value = w.snapshot();
      cam.update(0);
      cam.camera.updateMatrixWorld();
      for (const point of points) {
        const p = point.clone().project(cam.camera);
        const x = ((p.x + 1) * width) / 2,
          y = ((1 - p.y) * height) / 2;
        expect(x).toBeGreaterThan(left);
        expect(x).toBeLessThan(right);
        expect(y).toBeGreaterThan(top);
        expect(y).toBeLessThan(bottom);
      }
    }
  }
  const initial = cam.view;
  for (let i = 0; i < 50; i++) w.step();
  snapshot.value = w.snapshot();
  expect(cam.view).toEqual(initial);
  cam.panPixels(25, 0, innerHeight);
  expect(w.delivery).toBeUndefined();
  const moved = cam.view;
  expect(moved).not.toEqual(initial);
  snapshot.value = w.snapshot();
  expect(cam.view).toEqual(moved);
});
