import type { Command, DeliveryView } from '../protocol';
import type { IsoCamera } from '../render/camera';
import type { GameMap } from '../sim/map';
import { money } from './format';
import { guide, narrow, panel, selection, snapshot, tool } from './store';

export function deliveryLabel(view?: DeliveryView): string {
  switch (view?.phase) {
    case 'boat':
      return 'Fish aboard the boat';
    case 'dockhand':
      return 'The dockhand is carrying your fish.';
    case 'heap':
      return 'Your fish are in the heap, waiting for a pickup.';
    case 'pickup':
      return 'Your fish are aboard the pickup.';
    case 'paid': {
      const m = view.market;
      return (
        'Pickup paid ' +
        money(view.income) +
        '.' +
        (m ? ' Fish Market +' + m.added + ' · ' + m.today + '/' + m.target + ' that day.' : '')
      );
    }
    case 'lost':
      return 'No load in view. Try again when a fishing boat arrives.';
    default:
      return 'Finding the load…';
  }
}

export function wireDelivery(
  cam: IsoCamera,
  map: () => GameMap | null,
  send: (cmd: Command) => void,
) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let following = false;
  let subject: number | null | undefined;
  let anchor: { x: number; y: number } | undefined;

  guide.subscribe((g) => {
    const next = !!(g?.practice && g.id === 'start' && g.follow);
    if (next === following) return;
    following = next;
    subject = undefined;
    const sel = selection.peek();
    send({
      type: 'followDelivery',
      active: next,
      entity: sel?.type === 'entity' ? sel.id : undefined,
    });
  });

  function release() {
    const g = guide.peek();
    if (g?.id === 'start' && g.practice && !g.freeCamera)
      guide.value = { ...g, freeCamera: true, follow: false };
  }
  cam.onManualMove = release;
  tool.subscribe((t) => {
    if (t !== 'select') release();
  });
  panel.subscribe((p) => {
    if (p) release();
  });

  selection.subscribe((sel) => {
    if (sel && sel.type !== 'entity') release();
  });

  snapshot.subscribe((s) => {
    const g = guide.peek();
    if (following && s?.kerb === undefined) release();
    if (
      !s ||
      g?.id !== 'start' ||
      !g.practice ||
      g.step > 2 ||
      g.freeCamera ||
      s.kerb === undefined
    ) {
      anchor = undefined;
      return;
    }
    const kerb = s.kerb;
    const view = following ? s.delivery : undefined;
    // A pickup can load and leave between two frames at 8x. The receipt
    // also carries its ID so it still gets the selection ring.
    if (view && view.phase !== 'lost') {
      const id = 'id' in view ? view.id : null;
      if (id !== subject) {
        subject = id;
        selection.value = id === null ? null : { type: 'entity', id };
      }
    }
    // Measure after the coach and inspector have rendered, also when paused.
    requestAnimationFrame(() => {
      const m = map();
      const coach = document.querySelector('.guide-coach')?.getBoundingClientRect();
      if (!m || !coach || guide.peek() !== g) return;
      const side = document.querySelector('.side.panel')?.getBoundingClientRect();
      const phone = narrow.peek();
      const rect = {
        left: phone ? 0 : coach.right,
        right: phone ? innerWidth : (side?.left ?? innerWidth),
        top: phone ? coach.bottom : coach.top,
        bottom:
          (phone && side
            ? side.top
            : document.querySelector('.dock.panel')?.getBoundingClientRect().top) ?? innerHeight,
      };
      const tile = (i: number) => ({ x: m.xOf(i) + 0.5, y: m.yOf(i) + 0.5 });
      const heap = tile(kerb);
      const nearby = (p: { x: number; y: number }) => Math.hypot(p.x - heap.x, p.y - heap.y) < 20;
      const points = [heap, ...s.docks.inUse.map(tile).filter(nearby)];
      const sel = selection.peek();
      const e = sel?.type === 'entity' ? s.entities.find((e) => e.id === sel.id) : undefined;
      if (!following && e && !nearby(e)) return; // "Show a truck" out on the highway.
      const boat = s.entities.find((e) => e.kind === 'boat' && e.load && nearby(e));
      // Hold the original extent under reduced motion instead of zooming as the boat docks.
      if (!reduced.matches || !anchor) anchor = boat && { x: boat.x, y: boat.y };
      if (anchor) points.push(anchor);
      if (e && nearby(e) && !reduced.matches && view?.phase !== 'paid') points.push(e);
      cam.frameGround(points, innerWidth, innerHeight, rect);
    });
  });
}
