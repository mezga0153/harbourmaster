import type { ComponentChildren } from 'preact';
import * as B from '../sim/balance';
import { CAR_LENGTH } from '../sim/railway';
import { TIERS } from '../sim/tiers';
import { TICKS_PER_DAY } from '../sim/types';
import { fined } from './difficulty';
import { money } from './format';
import { handbookTopic, panel, snapshot, openGuide } from './store';
import { InfoHeader } from './widgets';
import type { Actions } from './actions';
import { GUIDES, checkStep, type GuideId, type Guide } from './guides';
import { TipHistory } from './Advisor';
import { SPEEDS } from '../input/keys';

/** Game hours, from ticks. */
function hours(ticks: number): number {
  return Math.round((ticks * 24) / TICKS_PER_DAY);
}

export type TopicId =
  | 'lessons'
  | 'controls'
  | 'tips'
  | 'start'
  | 'boats'
  | 'dockhands'
  | 'cranes'
  | 'machines'
  | 'machinesOnly'
  | 'storage'
  | 'trucks'
  | 'containers'
  | 'bulk'
  | 'exports'
  | 'money'
  | 'land'
  | 'growth';

interface Topic {
  title: string;
  body: (actions: Actions) => ComponentChildren;
}

/**
 * The harbour handbook: how the port works, a page per topic. Numbers come
 * from the balance settings, so the pages stay true as the game is tuned.
 */
export const TOPICS: Record<TopicId, Topic> = {
  lessons: { title: 'Lessons', body: (actions) => <LessonLibrary actions={actions} /> },
  controls: {
    title: 'Controls',
    body: () => (
      <>
        <p>
          Pause whenever you need time to inspect or build. Reading a full lesson pauses the game;
          practicing in your port restores your previous speed.
        </p>
        <table class="help-controls">
          <tbody>
            <tr>
              <th>Move the view</th>
              <td>
                Drag the map while Select is active, drag with the right or middle mouse button, or
                hold W A S D.
              </td>
            </tr>
            <tr>
              <th>Zoom</th>
              <td>Scroll, or use + and −.</td>
            </tr>
            <tr>
              <th>Turn the view</th>
              <td>Q / E</td>
            </tr>
            <tr>
              <th>Pause / resume</th>
              <td>Space, or the play / pause button at the top.</td>
            </tr>
            <tr>
              <th>Speed</th>
              <td>{SPEEDS.map((s) => `${s.key} = ${s.label}`).join(' · ')}</td>
            </tr>
            <tr>
              <th>Build</th>
              <td>
                Choose a tool, then click to place a building or drag to lay roads, quay and
                storage.
              </td>
            </tr>
            <tr>
              <th>Turn a building</th>
              <td>Right-click before placing it. Check where its door faces.</td>
            </tr>
            <tr>
              <th>Put a tool away</th>
              <td>Esc, or right-click when the tool cannot be turned.</td>
            </tr>
            <tr>
              <th>Inspect</th>
              <td>
                With Select active, click a boat, worker, vehicle, building or storage area. Red
                warning marks explain what needs attention.
              </td>
            </tr>
            <tr>
              <th>Open help</th>
              <td>? or the book button at the top.</td>
            </tr>
            <tr>
              <th>Phone / tablet</th>
              <td>
                Pinch to zoom. Drag with two fingers to move the view. Use the on-screen buttons to
                turn the view or a building.
              </td>
            </tr>
          </tbody>
        </table>
      </>
    ),
  },
  tips: { title: 'Advice history', body: (actions) => <TipHistory actions={actions} /> },
  start: {
    title: 'How the port works',
    body: () => (
      <>
        <p>
          <b>Imports</b> arrive by boat and leave by truck. Start by following one crate through
          your port:
        </p>
        <ol>
          <li>
            <b>Lifted off the boat</b> by dockhands or a crane.
          </li>
          <li>
            <b>Moved on</b> to a truck bay or storage: carried there by dockhands, or swung into
            storage by a jib crane. Forklifts move crates on from storage the trucks cannot reach. A
            new port has no truck bay yet: the dockhands heap up to {B.PILE_CRATES} crates at the
            road&apos;s end for the pickups, and truck bays open once {B.BAY_UNLOCK_CRATES} have
            come ashore.
          </li>
          <li>
            <b>Waits</b> in the bay or storage. Containers, and crates of timber and goods, also
            wait for customs.
          </li>
          <li>
            <b>Trucked away</b> by the hauliers you sign. You are paid when a truck leaves with it.
          </li>
        </ol>
        <p>
          <b>Exports</b> travel the other way: truck → outgoing storage → ship. You are paid as
          exports go aboard.
        </p>
        <p>
          A <b>haulier</b> is a trucking company. A <b>shipper</b> sends exports. A <b>quay</b> is a
          concrete dock; a <b>jetty</b> is a wooden pier. <b>Demurrage</b> is the charge for keeping
          a boat waiting too long.
        </p>
        <p>
          The Contracts panel shows how much each step can handle a day and which one holds things
          up. Select anything on the map to see what it is doing, and why when it is stuck.
        </p>
      </>
    ),
  },
  boats: {
    title: 'Boats and berths',
    body: () => (
      <>
        <p>
          Boats moor alongside jetties and quays. Wooden jetties go out to {B.MAX_JETTY_DEPTH} m of
          water; quays to {B.MAX_QUAY_DEPTH} m, and dredging digs deeper still.
        </p>
        <ul>
          <li>Fishing boats fit any berth.</li>
          <li>
            Coasters need a quay two tiles wide in {B.COASTER_DRAFT} m of water. They bring a lot:
            mark out crate storage near their berths, for cargo coming in and going out, or the
            dockhands carry every crate a long way.
          </li>
          <li>
            Feeder ships need a harbour or gantry crane on a quay two tiles wide in {B.FEEDER_DRAFT}{' '}
            m of water.
          </li>
        </ul>
        <p>
          Up to {B.FREE_DOCKS} jetties work on their own. More wooden docks can be coordinated by
          harbourmaster’s huts, each handling {B.JETTIES_PER_HUT} additional docks. Every quay needs
          a harbour office, each coordinating {B.DOCKS_PER_OFFICE} docks across the port. Connected
          jetty and quay tiles count as one dock.
        </p>
        <p>
          Berths in a line along one side of a dock share a lane, and one boat at a time comes in or
          pulls out along it. In a busy port, berths on other sides, or on docks out of line with
          each other, let more boats in than a longer dock does.
        </p>
        <p>
          The harbour master sends boats to a berth under a jib crane first, if it has room in crate
          storage in its reach. With no dockhands at all, boats wait at anchor for one. A boat kept
          waiting costs demurrage, and one kept too long leaves with its cargo. Buoys mark the ways
          in and out, so boats keep out of each other's way.
        </p>
      </>
    ),
  },
  dockhands: {
    title: 'Dockhands',
    body: () => (
      <>
        <p>
          Dockhands lift crates off boats by hand and carry each straight into crate storage or a
          truck bay: never down on the quay. With nowhere in reach with room, the boat waits, and
          says why. Crate storage marked out near the berths keeps their walk short.
        </p>
        <ul>
          <li>
            They walk on port paths, port roads, jetties and quays, never grass or public roads.
          </li>
          <li>
            They keep off machines-only ground, including the ground round every crane, so a boat
            under a crane is the crane's to unload.
          </li>
          <li>
            They tire and need breaks: a break hut seats {B.HUT_SLOTS}. Unhappy dockhands ask for
            raises, and quit if they stay miserable.
          </li>
          <li>Narrow walkways get crowded: wider jetties and more berths help.</li>
        </ul>
      </>
    ),
  },
  cranes: {
    title: 'Cranes',
    body: () => (
      <>
        <p>
          <b>Jib cranes</b> stand on a quay edge and lift crates off a boat lying under them,
          swinging them straight into crate storage for cargo coming in marked out right next to
          them, in the machines-only ground round them. Storage marked out further than that is in
          reach only on the tiles right beside the crane: it swings crates onto those alone, and
          waits once they are full, however much room the rest has. They never set crates down at
          their feet: one with no such storage next to it, or all of it full, unloads nothing, and
          has a red mark over it until it has some.
        </p>
        <p>
          <b>Harbour cranes</b> lift containers off feeder ships onto a small stack beside them, for
          reach stackers. They are slow, but several can work one ship.
        </p>
        <p>
          <b>Gantry cranes</b> stand on 2×2 of quay and run on rails along it, lifting containers
          quickly onto the quay at the shipside along their rails, {B.GANTRY_STACK} at most. Reach
          stackers collect from there, from the quay behind, and they lift them straight onto
          terminal tractors waiting under them.
        </p>
        <p>
          <b>Yard gantries</b> span a container yard from beside it and lift containers on and off
          the trucks there, so the reach stackers do not have to.
        </p>
        <p>
          The ground round every crane is for port machines only: no dockhands, no hauliers' trucks.
          Placing or selecting a crane shows it in red; a jib crane's storage goes there too.
        </p>
      </>
    ),
  },
  machines: {
    title: 'Forklifts and reach stackers',
    body: () => (
      <>
        <p>
          Machines live at a depot, {B.DEPOT_SLOTS} to a depot (a reach stacker takes two of the
          places), where they refuel, are repaired and park, side by side inside. They drive only on
          port roads and quays: never on wooden jetties, port paths or public roads.
        </p>
        <p>
          <b>Forklifts</b> carry {B.FORKLIFT_CAPACITY} crates a trip, but cannot unload boats. They
          empty crate storage the trucks cannot reach, like that by a jib crane, to a truck bay or
          storage they can, bring exports to storage by a jib crane, and load crate trucks: by hand
          a truck takes one layer of crates, the far side first, while forklifts set a second on
          top, two crates along a side at a time, only on a whole layer.
        </p>
        <p>
          <b>Reach stackers</b> take containers from the harbour and gantry cranes to the container
          yards.
        </p>
        <p>
          <b>Terminal tractors</b> carry containers between the cranes and yards with a gantry. With
          a trailer behind, they cannot turn about on a road: only at a depot, under a crane, or in
          the lane under a gantry. Elsewhere they go on round, so give them a way round. Once a
          crane or gantry has a tractor's container up, the tractor goes on its way.
        </p>
        <p>Select a machine or a depot to see everywhere it can drive.</p>
      </>
    ),
  },
  machinesOnly: {
    title: 'Machines-only ground',
    body: () => (
      <>
        <p>
          Port roads and quays can be marked for port machines only ({money(B.FORKLIFT_ONLY_COST)} a
          tile), outlined in red. People on foot and the hauliers' trucks keep off, so forklifts do
          not queue behind dockhands.
        </p>
        <p>
          The ground round every crane is machines-only too, without marking. Boats are only sent to
          berths someone can unload: by hand from ground dockhands may stand on, or by a crane.
        </p>
      </>
    ),
  },
  storage: {
    title: 'Storage areas',
    body: () => (
      <>
        <p>
          Drag out an area on port roads or quays to store cargo. Touching tiles of one kind make
          one area.
        </p>
        <ul>
          <li>
            <b>Crate storage</b> holds {B.CRATES_PER_STORE_TILE} crates a tile (
            {money(B.CRATE_STORE_COST)} a tile).
          </li>
          <li>
            <b>Container yards</b> hold {B.BOXES_PER_STORE_TILE} containers a tile (
            {money(B.BOX_STORE_COST)} a tile).
          </li>
        </ul>
        <p>
          Storage is inside the port, so trucks load from beside it, never in it, on a port road or
          quay they reach through a port gate: never from a public road outside, even one right
          beside it. Nor beside storage on machines-only ground, round a crane or marked so: only
          the port's own machines work that. One truck loads at a time for every{' '}
          {B.STORE_TILES_PER_TRUCK} tiles. Marking out or selecting storage shows where, in yellow.
        </p>
        <p>
          Cargo coming in and cargo going out are kept apart: storage is marked out for one or the
          other, <b>in</b> or <b>out</b>, and the out kind is outlined in blue. Storage by a crane
          is no different: mark it out for the way you want it to work. When every outgoing area is
          full, shippers' trucks wait in parking until there is room.
        </p>
        <p>
          Select storage and press <b>Stop taking</b> to let it empty out: nothing new is brought to
          it, while the trucks, or the ships for an outgoing area, go on taking what is in it. Use
          it before moving or rebuilding an area, so nothing is lost with it.
        </p>
        <p>
          Mark out crate storage for cargo coming in, and for cargo going out, on the quay right by
          the berths: dockhands carry every crate off a boat themselves, a few steps there rather
          than across the port, and boats unload about twice as fast. Trucks load beside it, or
          forklifts move the crates on to the truck bays.
        </p>
        <p>
          Storage beside a jib crane fills straight from the boats, on the tiles right beside the
          crane. Where trucks cannot reach it, forklifts take its crates on; and once those tiles
          are full, forklifts move crates off them first, to make the crane room.
        </p>
        <p>
          <b>Customs and export papers.</b> Lines landing timber, goods or containers, and shippers
          sending crates of goods and the cannery, cannot be signed till the port has a customs
          office (Buildings): one does for the whole port. Crates of timber and goods off the
          coasters go into crate storage for cargo coming in, never a truck bay nor straight onto a
          truck, and wait there about {hours(B.CRATE_CUSTOMS_TICKS)} hours for customs before a
          truck may take them. Crates of goods and canned fish going out wait in the outgoing
          storage about {hours(B.EXPORT_PAPERS_TICKS)} hours to be inspected before they may go on
          board. Fish, lobster and ice are fresh and go at once. Crates still waiting have a slip of
          paper under a red seal on the lid; select storage to see how many wait and when the next
          clear. A busy Coastal Wharf needs room for a day of the coasters' timber and goods: when
          the storage is full of crates in customs, the coasters cannot be unloaded.
        </p>
      </>
    ),
  },
  trucks: {
    title: 'Trucks and hauliers',
    body: () => (
      <>
        <p>
          Hauliers' trucks come in off the highway down the west edge of the map, at its nearer end,
          and turn off at the exit nearest where they are going. They drive on along public roads,
          and onto port roads only through a port gate. They load at truck bays and beside storage,
          and you are paid as each one leaves.
        </p>
        <ul>
          <li>
            Out on the highway trucks drive fast and pass through each other, so it never jams. From
            the {TIERS[B.EXIT_TIER].name} you can open more exits off it, to bring trucks in nearer
            where they load: build a public road up to it, or use the exit tool.
          </li>
          <li>
            A truck that leaves the map is away on its round for about {hours(B.TRUCK_ROUND_TRIP)} h
            before its haulier can send it again, so the size of the fleet matters.
          </li>
          <li>
            At the {TIERS[0].name} hauliers send pickups ({B.PICKUP_CAPACITY} crates): they never
            back into a truck bay, but pull up on the road beside it, or beside storage, and
            dockhands load them by hand over the side. From the {TIERS[1].name} they send small
            trucks ({B.TRUCK_CAPACITY} crates a layer) instead, which back into the bays and
            forklifts load too, two layers high.
          </li>
          <li>
            Big trucks ({B.BIG_TRUCK_CAPACITY} crates) only fit a large truck bay or crate storage.
          </li>
          <li>Container trucks only take containers, from container yards.</li>
          <li>
            Trucks bound for the town's shops and works drop part of their load there, for a bonus.
          </li>
        </ul>
        <p>
          <b>Truck parking</b> is marked out on a road you have built: a strip of it one or two
          tiles wide, with road left all along both its long sides. Trucks drive in off one side,
          park at an angle across the strip, and drive out the other side: always forwards, never
          backing out. There is a space for each tile along the strip, and the big trucks need a
          strip two tiles wide. On public road it is outside the port: shippers' trucks wait there
          for their paperwork. On port road, behind a gate, it is inside: trucks queue there for a
          free loading spot instead of going away. Select parking to see whether it works, and why
          not; unmark it to have the road back.
        </p>
        <p>
          <b>Junctions.</b> Where roads meet, trucks give way to those on the bigger road, and on
          roads alike to those coming from their right. From the {TIERS[B.ONE_WAY_TIER].name}:{' '}
          <b>one-way roads</b>, which trucks never drive against nor turn round on, and traffic
          going on along one has the right of way over traffic joining it; and <b>one-way gates</b>,
          so trucks come in by one gate and leave by another. From the {TIERS[B.LIGHTS_TIER].name}:{' '}
          <b>traffic lights</b>, which let each way through in turn, and <b>roundabouts</b>, a ring
          of one-way road round an island, where trucks coming on give way to those already going
          round. Port machines keep to none of these: they go where they need to inside the port.
        </p>
      </>
    ),
  },
  containers: {
    title: 'Containers and customs',
    body: () => (
      <>
        <p>
          Feeder ships bring containers. Cranes lift them off, reach stackers take them to a
          container yard, and container trucks collect them.
        </p>
        <p>
          A feeder line needs a customs office in the port before it may be signed. Customs start on
          a ship's containers once the whole ship has been unloaded, and clear them about{' '}
          {hours(B.CUSTOMS_TICKS)} hours later. Until then they wait in the yard, and no truck may
          take them. Yards hold a ship's load and a day of traffic: when they fill, the stackers
          stop, then the cranes, and ships wait. Select a yard to see what is in customs and when
          the next one clears.
        </p>
        <p>
          Every container is moved by machine. Reach stackers bring them from the cranes to the
          yard, and, unless a <b>yard gantry</b> stands beside the yard, lift them onto the trucks
          too, and off the shippers' trucks: twice the work for the stackers. A yard gantry spans
          the yard from a port road or quay tile beside it and does the trucks itself. A reach
          stacker with nothing else to do restacks a yard where containers still in customs lie on
          cleared ones, moving them onto other stacks so the trucks can get at those. Trucks and
          tractors load all along the lane its rails run beside, which is one way for trucks: in at
          the end nearer the highway, out at the other, queueing along it behind each other. A
          longer yard along the lane gives more spots.
        </p>
        <p>
          Once the town has its <b>railway station</b>, the port may lay <b>rail sidings</b> (Roads,
          then Rail siding): straight out from beside the main line along a row, on the port's land,
          to a buffer stop, each leaving the line by a switch {B.SWITCH_GAP} rows at least from
          another or a level crossing. Container trains stand on <b>loading track</b> laid along a
          siding (Roads, then Loading track), their wagons on it and the locomotive on the plain
          track past it: its length is the longest train the port can take, a wagon of{' '}
          {B.WAGON_BOXES} containers to each {CAR_LENGTH} tiles, and a <b>rail line</b>'s offer says
          how many wagons its trains have; it cannot be signed till a loading track holds them.
          Trains wait off the map until the main line is clear, pull in and stand while their wagons
          are unloaded into a container yard for cargo going out, up to {B.SIDING_REACH} rows off
          the loading track, to go on the feeders, and loaded with containers customs have cleared
          from a yard for cargo coming in. A <b>rail gantry</b> over the loading track spans it and
          the yards either side and does that itself, running along the track; two on one track
          share the work, never passing each other. Terminal tractors bring it containers off the
          ships and take exports from it to the quay, standing on a port road under its span while
          it lifts them off or on. Without one, reach stackers do it from beside the stacks, a
          container a trip. Only the yards beside the loading track serve the trains, so while a
          train is due or standing, a free reach stacker brings cleared containers over to them from
          the port's other yards, and moves exports out of them to another yard to make room for
          what it brings. A train leaves once it is worked, or after a day at most, and the
          containers it takes away are paid for as it goes. A port road may cross a siding on the
          level: no one goes onto it while a train is on it or coming, and paths go round while one
          stands across it.
        </p>
      </>
    ),
  },
  bulk: {
    title: 'Bulk cargo',
    body: () => (
      <>
        <p>
          From the Bulk Terminal, <b>bulk carriers</b> bring coal by the tonne. They need{' '}
          {B.BULKER_DRAFT} m of water and a <b>grab crane</b> on the edge of a quay two tiles wide,
          with room along the quay for the whole ship. The crane lifts {B.GRAB_BITE} tonnes a bite
          out of the holds into its hopper, and the line pays for each tonne as it is landed.
        </p>
        <p>
          <b>Conveyor belts</b> carry it on, a tile at a time, {B.BELT_RATE} tonnes a tick, the way
          they were dragged: a belt starting beside a grab crane's hopper or a stockpile takes from
          it, and hands on to whatever it runs into, another belt, a stockpile or a rail loadout.
          Drag over a belt again to turn it round. Nothing walks or drives across a belt.
        </p>
        <p>
          A <b>stockpile</b> heaps it, {B.STOCKPILE_TILE} tonnes a tile and one kind to a heap, so
          the cranes keep working while no train is in. A <b>rail loadout</b> over a siding, fed by
          a belt, pours it into the hopper wagons of the train standing under it, {B.HOPPER_WAGON}{' '}
          tonnes a wagon. The power station up the line offers its coal trains, which pay by the
          tonne as they leave. When the hopper is full the grab crane stops, and when the stockpile
          is full the belts back up: select a bulk carrier to see what holds it up.
        </p>
      </>
    ),
  },
  exports: {
    title: 'Exports',
    body: () => (
      <>
        <p>
          Shippers send goods in by truck to go out on the ships: crates on the coasters, containers
          on the feeders. They pay for each crate or container as it goes on board.
        </p>
        <p>Before signing one, the port needs, step by step:</p>
        <ol>
          <li>
            Truck parking outside the port, where its trucks wait: marked out on a public road, a
            strip one or two tiles wide with road along both its long sides for them to drive across
            it. Without it no truck comes.
          </li>
          <li>
            A port gate where a port road meets the public road, and port roads or quays inside it
            on to the storage, for the trucks to drive in on. Machines-only ground is no use to
            them.
          </li>
          <li>
            Storage marked out for cargo going out, beside those port roads: crate storage for
            crates, a container yard for containers. Its trucks unload into it.
          </li>
          <li>
            A shipping line whose ships call to take it out: coasters for crates, feeders for
            containers. Until one does, the cargo waits in storage.
          </li>
        </ol>
        <p>
          Whatever is missing shows as a red mark on the map, where the trucks come off the highway
          or over the storage they cannot get to, and in red on the shipper's contract. Then:
        </p>
        <ol>
          <li>
            A shipper's truck of containers parks outside the port, on parking joined to a public
            road, for about {hours(B.PAPERWORK_TICKS)} hours of paperwork. With nowhere to park, it
            does not come. Trucks of crates, goods or the cannery's canned fish, park only to wait
            their turn: their crates are inspected in the outgoing storage instead, about{' '}
            {hours(B.EXPORT_PAPERS_TICKS)} hours, before they may go on board.
          </li>
          <li>
            Then it drives in and is unloaded into crate storage or a container yard: crates by
            dockhands or forklifts, containers by the yard's gantry or a reach stacker. While every
            spot there is taken, it moves to parking nearer the storage, inside the port where there
            is some, to be there the moment one comes free.
          </li>
          <li>
            A coaster or feeder that has unloaded stays to take on the exports waiting for it.
            Loading counts against its time alongside like unloading does: slow loading costs
            demurrage and goodwill, and kept too long it sails with what it has.
          </li>
        </ol>
        <p>
          Dockhands carry crates on board; forklifts bring them from storage to the quay beside the
          ship for the dockhands, and jib cranes lift them on from storage within reach. Reach
          stackers take containers to the crane over the feeder, which lifts them on board.
        </p>
      </>
    ),
  },
  money: {
    title: 'Contracts and money',
    body: () => (
      <>
        <p>
          Fisheries and shipping lines send boats; hauliers take the cargo away for a daily fee.
          Each contract costs a signing fee.
        </p>
        <ul>
          <li>
            Boats served promptly keep a company happy. Each is allowed time for what it unloads and
            the exports it takes on; kept waiting at anchor, or longer than that alongside, the
            company charges demurrage ({money(fined(B.DEMURRAGE_PER_DAY))} a day a boat), and an
            unhappy company walks out and claims a breach penalty.
          </li>
          <li>
            The bank lends up to {money(B.LOAN_MAX)}. After {B.BANKRUPT_DAYS} days in the red it
            closes the port.
          </li>
        </ul>
      </>
    ),
  },
  land: {
    title: 'The port’s land',
    body: () => (
      <>
        <p>
          The port builds only on land and water it owns, in plots of {B.PLOT_SIZE} by {B.PLOT_SIZE}{' '}
          tiles. A new port owns only the plots under its first jetty and the end of the road in.
          Anything built, dredged, filled in, marked out or cleared needs its plot owned; boats and
          trucks pass through the rest, and the public roads, the highway and the railway already
          there are free to use.
        </p>
        <ul>
          <li>
            Pick up Land in the bar at the bottom: plots for sale are outlined in yellow with their
            price, the land beyond them shaded. Click one to buy it. With any other tool in hand,
            the land the port does not own is faintly shaded.
          </li>
          <li>
            Only a plot beside one the port owns can be bought, so the port grows outwards. The
            first costs {money(B.PLOT_PRICE)}, and each after it{' '}
            {Math.round((B.PLOT_PRICE_RISE - 1) * 100)}% more than the one before:{' '}
            {money(Math.round((B.PLOT_PRICE * B.PLOT_PRICE_RISE ** 4) / 100) * 100)} for the fifth,{' '}
            {money(Math.round((B.PLOT_PRICE * B.PLOT_PRICE_RISE ** 9) / 100) * 100)} for the tenth.
          </li>
          <li>
            A plot all of sea is a seabed lease from the harbour authority, for{' '}
            {Math.round(B.SEA_PLOT_SHARE * 100)}% of the price of land: room for jetties, quays,
            buoys and dredging.
          </li>
        </ul>
      </>
    ),
  },
  growth: {
    title: 'Growing the port',
    body: () => (
      <>
        <p>
          The port grows with the town up the coast. Once enough people live there, the harbour
          authority lets you upgrade the port in the Port panel, for a fee. Jobs at the port, and
          goods trucked out and delivered to the town's businesses, make the town grow; see the Town
          panel. Each step unlocks more:
        </p>
        {TIERS.map((t) => (
          <p key={t.name}>
            <b>{t.name}</b>
            {t.town > 0 ? ` (a town of ${t.town.toLocaleString('en-US')})` : ''}
            {t.region ? ` and ${t.region.toLocaleString('en-US')} people in the region` : ''}
            {t.comingSoon ? ' (coming later)' : ''}: {t.unlocks.join('; ')}.
          </p>
        ))}
        <p>
          From the Container Port the port serves a <b>region</b> as well: the cities and works
          along the main line past both ends of the map (the Region tab of the Town panel). Each
          city offers container trains once the town has its railway station, the nearer first, and
          grows step by step as the port carries containers for it: a freight terminal, a
          distribution park, a business district. The works wait for a bulk terminal. The harbour
          authority looks to the whole region, the town's people with theirs, from the Bulk Terminal
          on.
        </p>
      </>
    ),
  },
};

function LessonLibrary({ actions }: { actions: Actions }) {
  const s = snapshot.value;
  if (!s) return null;
  return (
    <>
      <p>
        Learn a working setup, one step at a time. Each lesson has an animated example, tool
        shortcuts and checks against your own port. You can leave and resume any lesson.
      </p>
      {(Object.entries(GUIDES) as [GuideId, Guide][]).map(([id, def]) => {
        const locked = s.progress.tier < def.tier;
        const completed = s.learning.marks.includes(`guide:${id}`);
        const checked = def.steps.filter(
          (st) =>
            checkStep(
              st,
              s,
              undefined,
              id === 'jib' || id === 'harbour' || id === 'gantry' ? id : undefined,
            )?.done,
        ).length;
        const saved = s.learning.guideSteps[id];
        return (
          <div class="card" key={id}>
            <strong>{def.title}</strong>
            <span class="muted">
              {def.kicker} · {checked} of {def.steps.length} checks ready
              {completed ? ' · Completed' : ''}
            </span>
            <div class="actions">
              <button class="btn" disabled={locked} onClick={() => openGuide(id)}>
                {locked
                  ? `Unlocks at ${def.kicker}`
                  : saved === undefined
                    ? 'Start lesson'
                    : 'Resume lesson'}
              </button>
              {!locked && saved !== undefined && (
                <button class="link" onClick={() => openGuide(id, 0)}>
                  Read from start
                </button>
              )}
            </div>
          </div>
        );
      })}
      <p>
        Reaching a delivery milestone completes its check even if the lesson was closed. Use
        Statistics to inspect cargo waiting along the way.
      </p>
      <button
        class="link"
        onClick={() => {
          actions.send({ type: 'learnt', tip: 'screens' });
          panel.value = 'stats';
        }}
      >
        Open statistics ›
      </button>
    </>
  );
}

export function HandbookPanel({ actions }: { actions: Actions }) {
  const topic = handbookTopic.value as TopicId;
  const page = TOPICS[topic] ?? TOPICS.start;
  return (
    <aside class="side panel wide handbook" aria-label="Handbook">
      <InfoHeader kicker="Handbook" title={page.title} onClose={() => (panel.value = null)} />
      <nav class="handbook-topics">
        {(Object.keys(TOPICS) as TopicId[]).map((id) => (
          <button
            key={id}
            class={`chip ${id === topic ? 'on' : ''}`}
            onClick={() => (handbookTopic.value = id)}
          >
            {TOPICS[id].title}
          </button>
        ))}
      </nav>
      <div class="handbook-page">{page.body(actions)}</div>
    </aside>
  );
}
