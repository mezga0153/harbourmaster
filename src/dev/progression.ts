import * as B from '../sim/balance';
import { CITY_STEPS, WAITS, placeLabel } from '../sim/region';
import { BUILDABLES } from '../sim/rules/buildables';
import { BUILD_TIER, MACHINE_TIER, TIERS } from '../sim/tiers';
import { LANDMARKS, TOWN_STAGES, VILLAGE_CAP, type Landmark } from '../sim/town';
import { TICKS_PER_DAY, type BuildKind, type MachineKind } from '../sim/types';
import { el } from './controls';

// The dev lab's Progression tab: the whole climb from fishing jetty to bulk
// terminal as the game has it, read from the game's own tables (TIERS,
// LANDMARKS, CITY_STEPS, BUILD_TIER …) so it cannot drift from them, with
// the gates the tables do not hold (offers a landmark puts on the board,
// truck bays, sidings, customs) listed by hand beside the code that has
// them. The open dev game's place on it comes from `.debug/snapshot.json`.

const n = (v: number) => (v === Infinity ? 'no limit' : v.toLocaleString('en-US'));
const money = (v: number) => `$${v.toLocaleString('en-US')}`;

const MACHINE_LABEL: Record<MachineKind, string> = {
  forklift: 'Forklift',
  stacker: 'Reach stacker',
  tractor: 'Terminal tractor',
};

/** A goal from its fields, so the card shows what the sim measures, not only the panel's words. */
function goalText(l: Landmark): string {
  const g = l.goal;
  const what = g.cargo === 'container' ? 'containers' : `crates of ${g.cargo}`;
  const how = g.aboard ? 'put on board ships' : 'trucked out';
  if (g.total !== undefined) return `${g.total} ${what} ${how}, in all`;
  return `${g.perDay} ${what} ${how} a day, ${g.days} days running`;
}

/** Gates the tables above do not hold, as the code has them. */
interface Gate {
  /** What opens. */
  what: string;
  /** What triggers it. */
  when: string;
  /** Where in the code. */
  code: string;
}

const LANDMARK_AT = (name: string) => LANDMARKS.findIndex((l) => l.name === name);

const GATES: Gate[][] = [
  [
    {
      what: 'Truck bays',
      when: `${B.BAY_UNLOCK_CRATES} crates handled (heaped at the road's end for the pickups), or the Coastal Wharf`,
      code: 'baysOpen, roads/bays.ts',
    },
    {
      what: 'Ice works offer',
      when: `Fish market open (landmark ${LANDMARK_AT('Fish market') + 1}) and truck bays open; kept on the board till signed`,
      code: 'refreshOffers, economy.ts',
    },
    {
      what: 'Lobster boats offer',
      when: `Ice house open (landmark ${LANDMARK_AT('Ice house') + 1}); kept on the board till signed`,
      code: 'refreshOffers / addOffer, economy.ts',
    },
  ],
  [
    {
      what: 'Shipper offers (crates for coasters)',
      when: 'Coastal Wharf',
      code: 'makeShipper, contracts.ts',
    },
    {
      what: 'Cannery canned-fish offer',
      when: 'Cannery open; needs a customs office to sign',
      code: 'townTradeOffers, economy.ts',
    },
    {
      what: 'Valley Timber Co. coasters',
      when: "Builders' yard open; needs a customs office to sign",
      code: 'townTradeOffers',
    },
    {
      what: 'Goods coasters for the department store',
      when: 'School open; needs a customs office to sign',
      code: 'townTradeOffers',
    },
    {
      what: 'Customs office (building)',
      when: 'Coastal Wharf; required by every line customs clears (timber, goods, canned fish, feeders)',
      code: 'needsCustomsOffice, offerBlocked',
    },
    {
      what: 'Timber and goods leave storage',
      when: `After ${B.CRATE_CUSTOMS_TICKS / TICKS_PER_DAY} day in crate storage for customs; exports wait ${B.EXPORT_PAPERS_TICKS / TICKS_PER_DAY} day for papers`,
      code: 'holds, world.ts',
    },
  ],
  [
    {
      what: 'Container shipper offers',
      when: 'Container Port (40% of shipper offers)',
      code: 'makeShipper',
    },
    {
      what: "Factory's container offer",
      when: 'Hospital open',
      code: 'townTradeOffers',
    },
    {
      what: 'Rail sidings, loading track, rail gantries',
      when: 'Railway station open (Container Port tools, shut till then)',
      code: 'sidingsOpen, trains.ts',
    },
    {
      what: 'Nearer city’s container trains',
      when: 'Sidings open; signing needs a siding with loading track as long as its trains',
      code: 'railOffers, offerBlocked',
    },
    {
      what: 'Other city’s container trains',
      when: 'Nearer city has its Distribution park',
      code: 'openCities, region.ts',
    },
  ],
  [
    {
      what: 'Coal bulk lines',
      when: 'Bulk Terminal',
      code: 'makeOffer, contracts.ts',
    },
    {
      what: "Power station's coal trains",
      when: 'Bulk Terminal and sidings open',
      code: 'railOffers',
    },
  ],
];

/** What the open dev game's snapshot tells about where it is. */
interface Live {
  tier: number;
  town: number;
  cap: number;
  opened: number;
  next?: { name: string; have: number; need: number };
  canUpgrade: boolean;
  waitsOn?: string;
  region: number;
  crates: number;
  cash: number;
  cities: { name: string; taken: number; next?: { have: number; need: number } }[];
  tick: number;
}

async function readLive(): Promise<Live | null> {
  try {
    const r = await fetch('/.debug/snapshot.json', { cache: 'no-store' });
    if (!r.ok) return null;
    const s = await r.json();
    const t = s.town;
    return {
      tier: s.progress?.tier ?? 0,
      town: t?.population ?? 0,
      cap: t?.cap ?? VILLAGE_CAP,
      opened: t?.opened?.length ?? 0,
      next: t?.next ? { name: t.next.name, have: t.next.have, need: t.next.need } : undefined,
      canUpgrade: !!s.progress?.canUpgrade,
      waitsOn: s.progress?.waitsOn,
      region: s.progress?.region ?? 0,
      crates: s.stats?.cratesHandled ?? 0,
      cash: s.cash ?? 0,
      cities: (s.region ?? [])
        .filter((p: { city?: boolean }) => p.city)
        .map((p: { name: string; taken?: unknown[]; next?: { have: number; need: number } }) => ({
          name: p.name,
          taken: p.taken?.length ?? 0,
          next: p.next,
        })),
      tick: s.tick ?? 0,
    };
  } catch {
    return null;
  }
}

function bar(have: number, need: number): HTMLElement {
  const pct = Math.max(0, Math.min(100, (have / Math.max(1, need)) * 100));
  const fill = el('div', { className: 'prog-fill' });
  fill.style.width = `${pct}%`;
  return el('div', { className: 'prog-bar' }, fill);
}

function state(done: boolean, now: boolean): string {
  return done ? ' done' : now ? ' now' : '';
}

function landmarkCard(l: Landmark, k: number, prevCap: number, live: Live | null): HTMLElement {
  const done = !!live && live.opened > k;
  const now = !!live && live.opened === k;
  const counting = !live || live.tier >= (l.tier ?? 0);
  const lets = TIERS.findIndex((t, i) => i > 0 && prevCap < t.town && l.cap >= t.town);
  return el(
    'article',
    { className: `prog-card landmark${state(done, now)}` },
    el(
      'header',
      {},
      el('span', { className: 'prog-num' }, String(k + 1)),
      el('h4', {}, l.name),
      el('span', { className: 'prog-cap' }, `cap ${n(prevCap)} → ${n(l.cap)}`),
    ),
    el(
      'dl',
      {},
      el('dt', {}, 'Goal'),
      el('dd', {}, goalText(l)),
      el('dt', {}, 'Opens'),
      el('dd', {}, l.opens),
      l.tier ? el('dt', {}, 'Counts from') : null,
      l.tier ? el('dd', {}, `${TIERS[l.tier].name}: nothing counts before the upgrade`) : null,
    ),
    lets > 0
      ? el(
          'p',
          { className: 'prog-key' },
          `Key step: the town may now pass ${n(TIERS[lets].town)}, which the ${TIERS[lets].name} needs`,
        )
      : null,
    now && live?.next
      ? el(
          'div',
          { className: 'prog-live' },
          counting
            ? `Open game: ${live.next.have} of ${live.next.need}`
            : `Open game: waits for the ${TIERS[l.tier ?? 0].name}`,
          counting ? bar(live.next.have, live.next.need) : null,
        )
      : null,
  );
}

function tierCard(i: number, live: Live | null): HTMLElement {
  const t = TIERS[i];
  const done = !!live && live.tier > i;
  const now = !!live && live.tier === i;
  const ready = !!live && live.tier === i - 1;
  const builds = (Object.keys(BUILD_TIER) as BuildKind[])
    .filter((k) => BUILD_TIER[k] === i)
    .map((k) => BUILDABLES[k].label);
  const machines = (Object.keys(MACHINE_TIER) as MachineKind[])
    .filter((k) => MACHINE_TIER[k] === i)
    .map((k) => MACHINE_LABEL[k]);
  const via = i > 0 ? LANDMARKS.find((l) => l.cap >= t.town) : undefined;
  const stage = TOWN_STAGES.find((s) => s.from === t.town);
  const req: (string | HTMLElement)[] =
    i === 0
      ? ['Where every game starts.']
      : [
          el('li', {}, `${money(t.cost)} to the harbour authority`),
          el(
            'li',
            {},
            `Town of ${n(t.town)} people${stage ? ` (${stage.name.toLowerCase()})` : ''}`,
            via ? ` — the cap first allows it once the ${via.name.toLowerCase()} opens` : '',
          ),
          t.region !== undefined
            ? el(
                'li',
                {},
                `Region of ${n(t.region)} people: the town plus the places along the line (cities grow as served)`,
              )
            : '',
        ];
  return el(
    'section',
    { className: `prog-tier${state(done, now)}` },
    el(
      'header',
      {},
      el('span', { className: 'prog-tag' }, `Tier ${i}`),
      el('h3', {}, t.name),
      t.comingSoon ? el('span', { className: 'prog-soon' }, 'coming soon') : null,
    ),
    el('p', { className: 'prog-blurb' }, t.blurb),
    el(
      'div',
      { className: 'prog-cols' },
      el(
        'div',
        {},
        el('h5', {}, i === 0 ? 'Start' : 'Upgrade needs'),
        i === 0 ? el('p', {}, ...req) : el('ul', {}, ...req),
        ready && live
          ? el(
              'div',
              { className: 'prog-live' },
              `Open game: town ${n(live.town)} / ${n(t.town)}` +
                (t.region !== undefined ? `, region ${n(live.region)} / ${n(t.region)}` : '') +
                `, cash ${money(Math.round(live.cash))} / ${money(t.cost)}` +
                (live.canUpgrade
                  ? ' — can upgrade now'
                  : live.waitsOn
                    ? ` — waits on the ${live.waitsOn.toLowerCase()}`
                    : ''),
              bar(live.town, t.town),
            )
          : null,
      ),
      el(
        'div',
        {},
        el('h5', {}, 'Unlocks'),
        el('ul', {}, ...t.unlocks.map((u) => el('li', {}, u))),
        el(
          'p',
          { className: 'prog-small' },
          el('b', {}, 'Build menu: '),
          [...builds, ...machines].join(', ') || '—',
        ),
      ),
    ),
  );
}

function gatesTable(gates: Gate[], live: Live | null, tier: number): HTMLElement | null {
  if (gates.length === 0) return null;
  const extra =
    tier === 0 && live && live.tier === 0
      ? el(
          'div',
          { className: 'prog-live' },
          live.crates >= B.BAY_UNLOCK_CRATES
            ? `Open game: truck bays open (${live.crates} crates handled)`
            : `Open game: ${live.crates} of ${B.BAY_UNLOCK_CRATES} crates handled`,
          bar(live.crates, B.BAY_UNLOCK_CRATES),
        )
      : null;
  return el(
    'div',
    { className: 'prog-gates' },
    el('h5', {}, 'Other gates in this tier'),
    el(
      'table',
      {},
      el(
        'thead',
        {},
        el('tr', {}, el('th', {}, 'Opens'), el('th', {}, 'Trigger'), el('th', {}, 'Code')),
      ),
      el(
        'tbody',
        {},
        ...gates.map((g) =>
          el(
            'tr',
            {},
            el('td', {}, g.what),
            el('td', {}, g.when),
            el('td', {}, el('code', {}, g.code)),
          ),
        ),
      ),
    ),
    extra,
  );
}

function regionBlock(live: Live | null): HTMLElement {
  let prev = 64_000;
  const steps = CITY_STEPS.map((s, k) => {
    const from = prev;
    prev = s.cap;
    const what =
      s.goal.what === 'inland'
        ? 'taken inland by its trains'
        : s.goal.what === 'out'
          ? 'its trains brought, put on board'
          : 'moved for it, in and out';
    return el(
      'article',
      { className: 'prog-card landmark' },
      el(
        'header',
        {},
        el('span', { className: 'prog-num' }, `C${k + 1}`),
        el('h4', {}, s.name),
        el('span', { className: 'prog-cap' }, `cap ${n(from)} → ${n(s.cap)}`),
      ),
      el(
        'dl',
        {},
        el('dt', {}, 'Goal'),
        el('dd', {}, `${s.goal.total} containers ${what}`),
        el('dt', {}, 'Opens'),
        el('dd', {}, s.opens),
      ),
    );
  });
  const cities = live?.cities.length
    ? el(
        'div',
        { className: 'prog-live' },
        'Open game: ',
        live.cities
          .map(
            (c) =>
              `${c.name} ${c.taken}/${CITY_STEPS.length} steps${c.next ? ` (next ${c.next.have}/${c.next.need})` : ''}`,
          )
          .join(' · '),
      )
    : null;
  return el(
    'section',
    { className: 'prog-region' },
    el('h3', {}, 'The region (after the railway station)'),
    el(
      'p',
      { className: 'prog-blurb' },
      'Two cities, one past each end of the main line, start at 57,600 people (cap 64,000). Each grows 12% of the way to its cap every day it has been served lately. Steps count containers on their trains; the nearer city offers its line first.',
    ),
    el('div', { className: 'prog-landmarks' }, ...steps),
    cities,
    el(
      'p',
      { className: 'prog-small' },
      el('b', {}, 'Waiting for the Bulk Terminal: '),
      (Object.keys(WAITS) as (keyof typeof WAITS)[])
        .map((k) => `${placeLabel(k)} — ${WAITS[k]}`)
        .join('; '),
    ),
  );
}

function landBlock(): HTMLElement {
  const prices = [1, 2, 5, 10, 20].map(
    (k) => `#${k}: ${money(Math.round(B.PLOT_PRICE * B.PLOT_PRICE_RISE ** (k - 1)))}`,
  );
  return el(
    'section',
    { className: 'prog-region' },
    el('h3', {}, 'Land (any tier)'),
    el(
      'p',
      { className: 'prog-blurb' },
      `Plots of ${B.PLOT_SIZE}×${B.PLOT_SIZE} tiles, each bought beside one the port owns; first ${money(B.PLOT_PRICE)}, each ${Math.round((B.PLOT_PRICE_RISE - 1) * 100)}% more than the last, sea plots ${Math.round(B.SEA_PLOT_SHARE * 100)}% of that. Plots bought: ${prices.join(', ')}.`,
    ),
  );
}

function stagesStrip(): HTMLElement {
  return el(
    'div',
    { className: 'prog-stages' },
    ...TOWN_STAGES.map((s) => el('span', {}, el('b', {}, s.name), ` from ${n(s.from)}`)),
  );
}

export function progressionTab(): HTMLElement & { activate(on: boolean): void } {
  const root = el('div', { className: 'lab-progression' });
  const status = el('p', { className: 'prog-status' });
  const body = el('div');
  root.append(
    el(
      'div',
      { className: 'prog-intro' },
      el('h2', {}, 'Progression'),
      el(
        'p',
        {},
        'The town leads, the port follows. Each landmark the town opens raises its population cap and opens something for the port; each port tier needs a town (and later a region) of a given size plus cash. Only one landmark goal is live at a time, and a goal tagged with a tier counts nothing until the port has reached it. Read from TIERS, LANDMARKS and CITY_STEPS; see progression.md for the design.',
      ),
      stagesStrip(),
      status,
    ),
    body,
  );

  const draw = (live: Live | null) => {
    status.textContent = live
      ? `Marked with the open dev game (.debug/snapshot.json, tick ${live.tick}): tier ${live.tier}, ${live.opened} landmark${live.opened === 1 ? '' : 's'} open, town ${n(live.town)} of cap ${n(live.cap)}.`
      : 'No open dev game found (.debug/snapshot.json): showing the tables only.';
    const parts: HTMLElement[] = [];
    let prevCap = VILLAGE_CAP;
    TIERS.forEach((_, i) => {
      parts.push(tierCard(i, live));
      const mine = LANDMARKS.map((l, k) => ({ l, k })).filter(({ l }) => (l.tier ?? 0) === i);
      if (mine.length) {
        parts.push(
          el(
            'div',
            { className: 'prog-landmarks' },
            ...mine.map(({ l, k }) => {
              const card = landmarkCard(l, k, prevCap, live);
              prevCap = l.cap;
              return card;
            }),
          ),
        );
      }
      const g = gatesTable(GATES[i] ?? [], live, i);
      if (g) parts.push(g);
      if (i === 2) parts.push(regionBlock(live));
    });
    parts.push(landBlock());
    body.replaceChildren(...parts);
  };

  let timer = 0;
  const refresh = () => void readLive().then(draw);
  const activate = (on: boolean) => {
    clearInterval(timer);
    if (on) {
      refresh();
      timer = window.setInterval(refresh, 5000);
    }
  };
  draw(null);
  return Object.assign(root, { activate });
}
