import { Fragment } from 'preact';
import * as B from '../sim/balance';
import { TIERS } from '../sim/tiers';
import { TOWN_STAGES } from '../sim/town';
import type { Actions } from './actions';
import { money } from './format';
import { upgradeGoal } from './growth';
import { panel, openGuide, selection, snapshot } from './store';
import type { PortTrainState } from '../sim/railway';
import { InfoHeader, Meter, PortTownTabs } from './widgets';

const BLURBS = [
  'A handful of fishers’ cottages round a chapel, and boats drawn up on the beach.',
  'Families are moving in for work at the port. Two-storey houses line the streets.',
  'Shops have opened along the streets round the square, with flats above them.',
  'Blocks of flats rise round the centre.',
  'Towers stand over the old chapel square. The fishing village is a city now.',
];

const count = (n: number) => Math.round(n).toLocaleString('en-US');

/**
 * The town's next landmark, on top of its panel: what the port must do for
 * it, how far it has got, what opening it brings, and how big the town may
 * grow till then and after.
 */
function NextStep() {
  const t = snapshot.value?.town;
  if (!t) return null;
  const n = t.next;
  const cap = (c: number | null) => (c === null ? 'grow on' : `grow to ${count(c)} people`);
  if (!n) {
    return (
      <div class="card town-next">
        <div class="card-head">
          <strong>Every landmark open</strong>
          <span class="badge good">{t.opened.length} open</span>
        </div>
        <p class="muted">
          {t.opened.join(', ')}. The town may {cap(t.cap)}.
        </p>
      </div>
    );
  }
  // Its goal waits on the port's next step: that first, the landmark after.
  const upgrade = upgradeGoal(t);
  if (n.waiting && upgrade) {
    return (
      <div class="card town-next">
        <div class="card-head">
          <strong>{n.waiting}</strong>
          <span class="badge">{upgrade.label} people</span>
        </div>
        <Meter value={upgrade.progress} tone="ok" />
        <p>{upgrade.reason}</p>
        {upgrade.gap > 0 && (
          <>
            <div class="section-title">Projected support</div>
            <dl class="props">
              <dt>One more hire</dt>
              <dd>{count(t.withHire)} people</dd>
              <dt>One extra local crate a day</dt>
              <dd>{count(t.withLocal)} people</dd>
            </dl>
            <p class="muted">
              Each estimate changes one thing from the last daily figures. A new crate delivered to
              a local shop counts for both road trade and local supply. Growth takes time.
            </p>
          </>
        )}
        <p class="muted">
          The town can {cap(t.cap)}. Work on the {n.name.toLowerCase()} starts counting after the
          upgrade.
        </p>
        <button
          class="link"
          onClick={() => {
            selection.value = null;
            panel.value = 'port';
          }}
        >
          See upgrade requirements ›
        </button>
        {t.opened.length > 0 && <p class="muted">Open already: {t.opened.join(', ')}.</p>}
      </div>
    );
  }
  const total = n.days === undefined;
  return (
    <div class="card town-next">
      <div class="card-head">
        <strong>Next landmark: {n.name.toLowerCase()}</strong>
        {t.cap !== null && (
          <span class={`badge ${t.population >= t.cap ? 'bad' : ''}`}>
            {count(t.population)} / {count(t.cap)} people
          </span>
        )}
      </div>
      <p>{n.aim}.</p>
      {t.opened.includes('Cannery') && (
        <button class="link" onClick={() => openGuide('exports')}>
          Show me how to export canned fish ›
        </button>
      )}
      {n.hint && <p class="note bad">{n.hint}.</p>}
      {!n.waiting && (
        <>
          <div class="req">
            <span>{total ? 'So far' : 'Sent today'}</span>
            <Meter
              value={n.need > 0 ? n.have / n.need : 1}
              tone={n.have >= n.need ? 'good' : 'ok'}
            />
            <span class="req-value">
              {count(Math.min(n.have, n.need))} / {count(n.need)}
            </span>
          </div>
          {n.days && (
            <div class="req">
              <span>Days running</span>
              <Meter value={n.days.done / n.days.need} tone="ok" />
              <span class="req-value">
                {n.days.done} / {n.days.need}
              </span>
            </div>
          )}
        </>
      )}
      <p class="muted">
        {n.opens}. Till then the town can {cap(t.cap)}; once it opens, {cap(n.cap)}.
      </p>
      {t.opened.length > 0 && <p class="muted">Open already: {t.opened.join(', ')}.</p>}
    </div>
  );
}

export function TownPanel({ actions }: { actions: Actions }) {
  const s = snapshot.value;
  const t = s?.town;
  if (!s || !t) return null;
  const close = () => (selection.value = null);
  const next = TOWN_STAGES[t.stage + 1];
  const from = TOWN_STAGES[t.stage].from;
  // What the businesses take a day, in crates' worth, and how much of it the
  // port sends out by road, delivered to their door or not.
  const wanted = t.businesses.reduce((n, b) => n + b.perDay * (b.boxes ? B.CONTAINER_GOODS : 1), 0);
  const share = wanted > 0 ? t.sentFor / wanted : 0;
  // The next step up for the port, which waits on the town.
  const tier = TIERS[s.progress.tier + 1];
  return (
    <aside class="side panel wide" aria-label="Town">
      <InfoHeader kicker={TOWN_STAGES[t.stage].name} title={t.name} onClose={close} />
      <PortTownTabs on="town" />
      <p class="muted">{BLURBS[t.stage]}</p>
      <NextStep />
      <button class="btn" onClick={close}>
        Back to the port
      </button>
      {wanted > 0 && (
        <div class="card town-wants">
          <div class="card-head">
            <strong>What the town's businesses take</strong>
            <span class={`badge ${share >= 0.8 ? 'good' : share >= 0.4 ? '' : 'bad'}`}>
              {Math.round(Math.min(1, share) * 100)}% sent
            </span>
          </div>
          <p class="muted">
            Every day, apart from the next landmark's goal. Every crate of what they take that the
            port sends out by road counts, delivered to their door or not.
          </p>
          <dl class="props">
            {t.businesses.map((b) => (
              <Fragment key={b.label}>
                <dt>
                  {b.count > 1 ? `${b.count} ` : ''}
                  {b.label[0].toUpperCase() + b.label.slice(1)}
                  {b.count > 1 ? 's' : ''}
                </dt>
                <dd
                  title={
                    b.left > 0
                      ? `Takes ${b.left} more at its door today`
                      : `Has all it takes at its door today: more ${b.takes} go on out by road`
                  }
                >
                  {Math.min(b.sent, b.perDay)} of {b.perDay}{' '}
                  {b.boxes ? 'containers' : `crates of ${b.takes}`} sent today
                </dd>
              </Fragment>
            ))}
            <dt>Sent lately</dt>
            <dd title="Crates' worth a day of what the businesses take, sent out by road lately">
              {count(t.sentFor)} of {count(wanted)} a day
            </dd>
            <dt>Delivered to their door</dt>
            <dd title="Crates' worth a day the hauliers dropped at the town's businesses lately">
              {count(t.supplied)} a day
            </dd>
          </dl>
          <Meter value={share} tone={share >= 0.8 ? 'good' : 'ok'} />
          <p class="muted">
            Hauliers drop them at the town’s businesses on their way out, for{' '}
            {Math.round(B.TOWN_DELIVERY_BONUS * 100)}% more than the usual fee, and those delivered
            count double towards the town's growth. The trucks need a public road from the port to
            the town.
          </p>
        </div>
      )}
      {tier && !tier.comingSoon && !t.next?.waiting && (
        <div class="card town-port">
          <div class="card-head">
            <strong>The port grows with the town</strong>
          </div>
          <p class="muted">
            {s.progress.canUpgrade || t.population >= tier.town
              ? `${t.name} is big enough for the port to become a ${tier.name}: see the Port panel.`
              : `The harbour authority lets the port become a ${tier.name} once ${count(tier.town)} people live here.`}
          </p>
          <div class="req">
            <span>People</span>
            <Meter
              value={t.population / tier.town}
              tone={t.population >= tier.town ? 'good' : 'ok'}
            />
            <span class="req-value">
              {count(Math.min(t.population, tier.town))} / {count(tier.town)}
            </span>
          </div>
        </div>
      )}
      <dl class="props">
        <dt>Population</dt>
        <dd>{count(t.population)}</dd>
        <dt>Homes</dt>
        <dd>{count(t.homes)}</dd>
        <dt>Port jobs</dt>
        <dd title="Your staff, and the drivers of the hauliers you have signed">{t.jobs}</dd>
        <dt>Goods out by road</dt>
        <dd title={`Crates a day trucked out lately; a container counts as ${B.CONTAINER_GOODS}`}>
          {count(t.goods)} a day
        </dd>
        <dt>Delivered in town</dt>
        <dd title="Crates a day the hauliers dropped at the town's businesses lately">
          {count(t.supplied)} a day
        </dd>
        <dt>The port supports</dt>
        <dd>{count(t.target)} people</dd>
      </dl>
      {next && (
        <>
          <p class="muted">
            {next.name} at {count(next.from)} people
          </p>
          <Meter value={(t.population - from) / (next.from - from)} tone="good" />
        </>
      )}
      <p class="muted">
        The town grows by itself as the port brings work and trade: every hire, every haulier and
        every crate sent out by road keeps more people in town. As it grows it opens a cannery, a
        department store and factories, and gets more trains.
      </p>
      <div class="actions">
        <button class="btn" onClick={() => actions.focus(t.x + 0.5, t.y + 0.5)}>
          Show on map
        </button>
      </div>
    </aside>
  );
}

/** What a port train is doing, in words. */
const PORT_STATES: Record<PortTrainState, string> = {
  due: 'waiting for the line to clear',
  in: 'pulling into its siding',
  standing: 'standing in its siding',
  out: 'backing out of its siding',
  away: 'on its way',
};

export function RailwayPanel() {
  const s = snapshot.value;
  if (!s) return null;
  const train = s.trains.find((t) => !t.port);
  const wagons = train ? train.cars.length - 1 : 0;
  const passenger = train?.cars.includes('coach');
  const calling = s.trains.filter((t) => t.port);
  return (
    <aside class="side panel" aria-label="Railway">
      <InfoHeader kicker="Railway" title="Main line" onClose={() => (selection.value = null)} />
      <p class="muted">
        The main line runs past inland. Freight and passenger trains pass now and then, more as the
        town grows. Once the town has its railway station the port may lay sidings off it, for
        trains of its own: one train is under way on the line at a time, and the others wait.
      </p>
      <p class="status">
        <span class={`dot ${train ? 'live' : ''}`} />
        {train
          ? `A ${passenger ? 'passenger' : 'freight'} train${train.from ? ` from ${train.from}` : ''} is passing, ${wagons} ${passenger ? 'coaches' : 'wagons'}`
          : 'The line is quiet'}
      </p>
      {calling.map((t) => (
        <p class="status" key={t.id}>
          <span class={`dot ${t.port!.state === 'standing' ? 'live' : ''}`} />
          {`A port train of ${t.cars.length - 1} wagons is ${PORT_STATES[t.port!.state]}`}
        </p>
      ))}
      <p class="muted">
        Trucks wait at level crossings while the barriers are down. A public road built across the
        line makes a new crossing for {money(B.CROSSING_COST)}.
      </p>
    </aside>
  );
}
