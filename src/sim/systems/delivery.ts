import type { DeliveryView } from '../../protocol';
import { cargoOf } from '../cargo';
import type { Crate } from '../state';
import type { World } from '../world';

// The starter route moves the same crate object between hands, heap and bed.
// Keep that reference only while watching, outside the save and the snapshot.
export interface Delivery {
  boat?: number;
  crate?: Crate;
  receipt?: Extract<DeliveryView, { phase: 'paid' }>;
}

function fish(c: Crate | null): c is Crate {
  return !!c && !c.out && cargoOf(c.fee) === 'fish';
}

export function followDelivery(w: World, entity?: number): Delivery {
  const boats = w.boats.filter(
    (b) => b.crates && b.vessel === 'smack' && cargoOf(b.fee) === 'fish',
  );
  if (boats.some((b) => b.id === entity)) return { boat: entity };
  const carriers = [...w.people, ...w.trucks.filter((t) => t.pickup && !t.away)];
  const selected = carriers.find((p) => p.id === entity)?.load?.find(fish);
  if (selected) return { crate: selected };
  for (const p of carriers) {
    const crate = p.load?.find(fish);
    if (crate) return { crate };
  }
  for (const bay of w.bays.values()) {
    const crate = bay.kerb && bay.cells.find(fish);
    if (crate) return { crate };
  }
  return { boat: boats[0]?.id };
}

export function deliveryView(w: World): DeliveryView | undefined {
  const trace = w.delivery;
  if (!trace) return;
  if (trace.receipt) return trace.receipt;
  const { crate, boat } = trace;
  if (!crate) {
    if (boat !== undefined && w.boats.some((b) => b.id === boat && b.crates))
      return { phase: 'boat', id: boat };
  } else {
    for (const p of w.people) if (p.load.includes(crate)) return { phase: 'dockhand', id: p.id };
    for (const b of w.bays.values())
      if (b.kerb && b.cells.includes(crate)) return { phase: 'heap', tile: b.idx };
    for (const t of w.trucks) if (t.load?.includes(crate)) return { phase: 'pickup', id: t.id };
  }
  return { phase: 'lost' };
}
