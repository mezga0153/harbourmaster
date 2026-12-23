// What the view sees of the game, in the frame the sim worker sends ten
// times a second: everything the renderer draws and the panels show.

import type { Difficulty } from '../sim/balance';
import type { Cargo } from '../sim/cargo';
import type { Terms } from '../sim/contracts';
import type { Train } from '../sim/railway';
import type { BulkKind } from '../sim/bulk';
import type { Candidate, Trait } from '../sim/staff';
import type { CargoSample, CargoStats, FinanceDay, Ledger, Stats } from '../sim/state';
import type { MachineKind } from '../sim/types';

export type EntityKind =
  | 'dockhand'
  | 'forklift'
  | 'stacker'
  | 'tractor'
  | 'boat'
  | 'truck'
  | 'harbourmaster'
  | 'customsOfficer'
  | 'berthingMaster';

export interface EntityView {
  id: number;
  kind: EntityKind;
  /** Tile-space position; tile (x, y) has its centre at (x + 0.5, y + 0.5). */
  x: number;
  y: number;
  /** Heading in radians, atan2(dy, dx) in tile space. */
  dir: number;
  /** Crates carried. */
  load: number;
  moving: boolean;
  /** Machines standing in their depot: x, y and dir are where it is parked in the garage. */
  parked?: boolean;
  /**
   * Workers picking a load up or setting one down: how far through, 0 to 1.
   * The load leaves where it was, or shows where it goes, as it ends.
   */
  handling?: number;
  /** Crates: what each holds, in the order they are loaded, as far as it is known. */
  cargo?: Cargo[];
  /** Fishing boats: what they bring in, which is the kind of boat they are. */
  catch?: Cargo;
  /** Dockhands on a break: sat on the bench outside the break hut. */
  sitting?: boolean;
  /**
   * Harbourmasters: pointing out a boat, the way they face. Customs
   * officers: checking the papers of the ship they face. Berthing
   * masters: watching the ship they face through binoculars.
   */
  pointing?: boolean;
  /** Berthing masters: waving the ship they face in alongside. */
  guiding?: boolean;
  name: string;
  activity: string;
  /** Per-entity paint colour index (trucks, boats). */
  variant: number;
  /** Most crates it can hold. */
  capacity: number;
  /** Needs attention, e.g. a broken-down machine. */
  alert: boolean;
  /** Boats: 'smack', 'coaster' or 'feeder'. */
  vessel?: string;
  /** Carries containers rather than crates. */
  boxes?: boolean;
  /** Trucks: a pickup, with a low open bed. */
  pickup?: boolean;
  /**
   * Hauliers' crate trucks: what stands in each place on the bed, with what
   * it holds, layer by layer, two to a row from the cab back (see beds.ts);
   * `handAt` slots on such a truck are places on its bed.
   */
  bed?: CellsView;
  /** Containers carried: how each looks, in load order. */
  looks?: number[];
  /** A feeder's deck: what stands in each slot on it, with how it looks. */
  deck?: CellsView;
  /** Boats under way: where it plots it will be over the next while, as x, y pairs. */
  plot?: number[];
  /** Boats: the boat it is giving way to. */
  givingWayTo?: number;
  /** Why it is held up, when it is, and what would help. */
  why?: string;
  /** Ships: how their visit is going. */
  visit?: BoatVisit;
  /**
   * Reach stackers and terminal tractors at work: taking a container off
   * where it is ('pick') or setting one down ('drop'), how far through
   * that they are (0 to 1) and how many ticks it takes in all. The
   * container changes hands at the end. `handAt`: where, if known.
   */
  handStage?: 'pick' | 'drop';
  handPhase?: number;
  handTicks?: number;
  handAt?: HandAt;
  /** A forklift or dockhand taking crates: how many, the top ones of those where `handAt` is the top. */
  handCount?: number;
  /**
   * Dockhands and forklifts on the move: the next tiles on their way, the
   * middle of the first the one they make for now, up to AHEAD_TILES of
   * them; fewer, and the last is where they are going.
   */
  ahead?: number[];
  /**
   * Dockhands and forklifts going cell by cell (see forkCells.ts): the
   * corners they go by next, as x, y pairs, the last where they stop, up
   * to AHEAD_CELLS.
   */
  cells?: number[];
  /**
   * Dockhands and forklifts: where they stand to work the crate they go
   * for or the load they set down, once they have a place to, which way
   * they face it and how far off it is; they work it from just there.
   */
  stand?: { x: number; y: number; dir: number; reach: number };
}

/** How many of the corners ahead of a forklift driving cell by cell the game tells; see EntityView.cells. */
export const AHEAD_CELLS = 10;

/** How many of the tiles ahead of a dockhand or forklift on its way the game tells; see EntityView.ahead. */
export const AHEAD_TILES = 4;

/** A ship's visit so far, for its panel; times in ticks, -1 for not known or not begun. */
export interface BoatVisit {
  /** Since it came in from sea. */
  inPort: number;
  /** Waiting at anchor for a berth. */
  anchored: number;
  /** Unloading: how long it has been at it, or took. */
  unloading: number;
  unloaded: boolean;
  /** Taking exports on board, likewise; `loads` false if it takes none. */
  loading: number;
  loaded: boolean;
  loads: boolean;
  /** Exports on board, and how many it takes this visit once that is known. */
  out: number;
  quota?: number;
  /** Time alongside the line allows this visit, and how much has counted against it. */
  allowed: number;
  worked: number;
  /** The line's goodwill, 0 to 100, and how this visit would move it if the ship sailed now. */
  mood?: number;
  moodChange: number;
  /** It is taking exports on board, and can be sent off with those it has. */
  canSail: boolean;
  /** Coming in, held up by a ship moored in its way: which, and for how long so far. */
  heldBy?: string;
  heldFor?: number;
}

/**
 * Where a machine takes a container from or sets one down: a crane's stack
 * (by the crane), a yard (by its first tile) or a truck's container slot;
 * the container by how it looks, or with no look the next free place.
 * `along`: at a yard gantry, which way the lane under it runs, as a heading.
 */
export interface HandAt {
  crane?: number;
  yard?: number;
  truck?: number;
  slot?: number;
  /** On a truck's bed: the places a forklift's whole load goes, `slot` the first of them. */
  slots?: number[];
  look?: number;
  along?: number;
  /** In a yard: the place it is stacked in, or goes; see YardView.slots. */
  place?: number;
  /**
   * Crate storage (by its first tile): `place` is then which pallet's
   * place, see storage, or `slot` which crate's.
   */
  store?: number;
  /** Crates landed on the quay at this tile, or at a truck bay: `slot` is which. */
  pile?: number;
  bay?: number;
}

export interface CraneView {
  idx: number;
  kind: 'jib' | 'harbour' | 'gantry';
  site?: { water: boolean; wide: boolean; room: boolean; depth: boolean };
  stack: number;
  /** Container cranes: exports set down for it to lift on board. */
  out: number;
  /**
   * Container cranes: what stands in each place on the stack, those lifted
   * off and exports alike, with how it looks: a gantry crane's four stacks,
   * four high.
   */
  cells?: CellsView;
  /** Most it sets down before waiting for them to be taken away. */
  max: number;
  angle: number;
  busy: boolean;
  /** Gantry cranes: a ship it works lies alongside, so its boom is down over it rather than raised. */
  alongside?: boolean;
  /** Jib cranes: tiles of crate storage for cargo coming in in reach, right beside it. */
  stores: number;
  /** Jib cranes: free places for crates on those tiles. */
  storeRoom?: number;
  /** What it is doing, or why it is not. */
  why: string;
  /** Why no ship can ever come alongside it, if none can. */
  trouble?: string;
  /** Which trouble it is, for the guide that shows how to put it right. */
  fix?: CraneFix;
  /**
   * Container cranes at work: lifting a container off a ship's deck or an
   * export onto it, the ship, the deck slot, how the container looks, and
   * how far through the lift it is (0 to 1).
   */
  working?: 'load' | 'unload' | 'give' | 'take';
  /** A gantry crane lifting a container onto a terminal tractor ('give') or off one ('take'). */
  workTruck?: number;
  workBoat?: number;
  workSlot?: number;
  workLook?: number;
  workPhase?: number;
  /**
   * Jib cranes at work: the crate storage (by its first tile) or the pile on
   * the quay (by its tile) the crate goes into or comes from, else its
   * landing stack; the crate's place there; and whether it is on a pallet.
   */
  workStore?: number;
  workPile?: number;
  workPlace?: number;
  workPallet?: boolean;
  /** Jib cranes: the crates on the landing stack are on pallets. */
  pallets?: boolean;
}

export interface TierProgress {
  tier: number;
  /** People in the town now, which the next step up needs enough of; see Tier.town. */
  town: number;
  /** People in the region now, the town's with its places'; see Tier.region. */
  region: number;
  canUpgrade: boolean;
  /** The landmark the town must open before it may grow big enough for the next tier. */
  waitsOn?: string;
  /** Why the port may not build truck bays yet, while it may not; see baysOpen. */
  baysWhy?: string;
  /** Why the port may not lay sidings yet, while it may not. */
  sidingsWhy?: string;
}

export interface StaffView {
  id: number;
  kind: 'dockhand' | MachineKind;
  broken: boolean;
  /** Forklifts: 0 to 100. */
  fuel: number;
  /** Forklifts: depot tile, or -1. */
  home: number;
  name: string;
  skill: number;
  trait: Trait | null;
  wage: number;
  energy: number;
  morale: number;
  activity: string;
  thought: string;
  /** Wage this dockhand is asking for, or 0. */
  raiseAsk: number;
}

export interface ContractView {
  id: number;
  terms: Terms;
  satisfaction: number;
  /** What it costs you to end this contract. */
  cancelFee: number;
  /** What the company claims if it walks out. */
  breach: number;
  /** Boats of this company waiting at anchor right now. */
  waiting: number;
  /** Ticks until the next boat sets out, or -1 for hauliers. */
  nextIn: number;
  /** Hauliers: ticks until the next truck away is back, or -1. */
  backIn: number;
  /** Boats or trucks of this company currently at the port. */
  active: number;
  /** Hauliers: trucks away on their round, not back yet. */
  away: number;
  /**
   * Shippers: what stops its trucks working, in the player's words; `bad`
   * when they cannot come or unload at all (a red mark on the map too).
   */
  trouble?: {
    text: string;
    bad: boolean;
    kind?: 'parking' | 'storage' | 'reach' | 'ships' | 'full';
    target?: { type: 'parking' | 'bay' | 'yard'; idx: number };
  };
  /** Total loaded on the last sailing of this line, across shippers. */
  lastCall?: { tick: number; exports: number };
  loading?: number;
}

export interface OfferView {
  id: number;
  terms: Terms;
  signingFee: number;
  expiresIn: number;
  breach: number;
  /** Trucking capacity (crates/day) if this offer were signed. */
  truckingAfter: number;
  /** Shippers: what their trucks need, and whether the port has it now. */
  checks?: { ok: boolean; warn?: boolean; text: string }[];
  /**
   * Why it cannot be signed yet, in the player's words ("Needs a customs
   * office"), when the sim knows: the Contracts panel greys its Sign button
   * and shows this under it, and lists it among the blocked offers.
   */
  blocked?: string;
}

/** Crates per day: what the fisheries send versus what the port can move. */
export interface Capacity {
  demand: number;
  /** Crates a day lifted off the boats (dockhands, jib cranes) and moved on from the quay (forklifts, or dockhands carrying); unloading is the lesser. */
  off: number;
  moved: number;
  unloading: number;
  trucking: number;
  /** Berths deep enough for a coaster. */
  deepBerths: number;
  /** Coasters' crates come on pallets, which only forklifts take on from the quay. */
  pallets: { demand: number; unloading: number };
  /** Share of worker travel time lost waiting for each other yesterday. */
  congestion: number;
  /** Containers per day, once the port handles them. */
  boxes: { demand: number; lifting: number; moving: number; trucking: number; berths: number };
}

export interface BayView {
  idx: number;
  /** Its designation: B3 for a truck bay, C2 or CX1 for crate storage. */
  name: string;
  stock: number;
  /** Containers waiting. */
  boxes: number;
  capacity: number;
  large: boolean;
  /** A crate storage area, and the tiles marked out for it. */
  warehouse: boolean;
  /** Crates waiting here to go out on a ship. */
  exports: number;
  /**
   * Crate storage and truck bays: what stands in each place, crates coming
   * in and going out alike. In storage four pallet places to a tile, tile
   * by tile, four crates to each (two side by side, two high); at a truck
   * bay its stack's, in the order it builds it.
   */
  cells?: CellsView;
  /** Storage for cargo going out; by a crane, either way, one at a time. */
  outgoing: boolean;
  /** Storage taking no more cargo, emptying out. */
  shut: boolean;
  byCrane: boolean;
  tiles?: number[];
  noAccess: boolean;
  /** Why trucks cannot reach it, when they cannot. */
  noAccessWhy?: string;
  /** Crates waiting on customs: how many, and ticks till the next clears. */
  customs?: { n: number; next: number };
  /** Exports waiting on their export papers: how many, and ticks till the next are done. */
  papers?: { n: number; next: number };
}

/** What stands in one place of a holder, as the view draws it; see hold.ts. */
export interface CellView {
  /** A crate: what it holds. */
  cargo?: Cargo;
  /** A container: how it looks; see boxLookOf. */
  look?: number;
  /** Still waiting on customs (timber, goods) or its export papers (canned fish): sealed. */
  sealed?: boolean;
}

/** A holder's places, each with what stands there or null. */
export type CellsView = (CellView | null)[];

export interface YardView {
  idx: number;
  /** Its designation: Y1, or YX1 for one for containers going out. */
  name: string;
  boxes: number;
  /**
   * What stands in each place, containers coming in and going out alike,
   * each with how it looks: a tile's two stacks, three high, tile by tile.
   */
  cells?: CellsView;
  /** Its gantry at work: the slot in the yard the container it moves is in, or is going to. */
  workYard?: number;
  /** Cleared by customs, so the trucks may take them. */
  cleared: number;
  /** Containers waiting here to go out on a ship. */
  exports: number;
  outgoing: boolean;
  /** Taking no more containers, emptying out. */
  shut: boolean;
  byCrane: boolean;
  /** A yard gantry beside it loads the trucks; else the reach stackers do. */
  gantry: boolean;
  /**
   * Its gantry at work: lifting containers onto a truck, or a shipper's
   * off one; and how the one it is moving looks.
   */
  working?: 'load' | 'unload';
  workLook?: number;
  /** How far along its rails the truck it is working stands, from the gantry. */
  workAt?: number;
  /**
   * The truck it is working, which of its container slots it lifts from or
   * sets down in, and how far through the lift it is, 0 to 1.
   */
  workTruck?: number;
  workSlot?: number;
  workPhase?: number;
  /**
   * Its lift's legs, as shares of it: running along its rails to the
   * container, taking it up, carrying it along, setting it down; and how
   * many ticks the lift takes in all. See liftMarks.
   */
  workLegs?: number[];
  workTicks?: number;
  /** The tick its lift began: a new lift has a new one. */
  workStart?: number;
  /** One container the gantry has taken up (-1) or set down (+1) that the counts do not have yet. */
  lifted: number;
  /** Cleared containers lying under ones still in customs, which the trucks cannot get at. */
  buried: number;
  /** Ticks until the next container clears, or -1. */
  nextClear: number;
  /** Containers whose ship is still being unloaded: customs start once it is. */
  pending: number;
  capacity: number;
  tiles: number[];
  noAccess: boolean;
  /** Why trucks cannot reach it, when they cannot. */
  noAccessWhy?: string;
}

export interface ParkingView {
  usable?: number;
  blocked?: { side: 'in' | 'out'; approach: number[]; at: number; trucks: number[]; cargo: string };
  tiles: number[];
  /** Its designation: P1, P2… */
  name: string;
  outside: boolean;
  wide: boolean;
  spaces: number;
  used: number;
  why: string | null;
}

export interface PileView {
  idx: number;
  crates: number;
  pallets: boolean;
  /** Exports left by a ship, to go on board. */
  out: boolean;
  /** What stands in each of its places, the first lowest. */
  cells: CellsView;
}

export interface TownView {
  name: string;
  /** Index into TOWN_STAGES. */
  stage: number;
  population: number;
  homes: number;
  /** People the port's jobs and trade would support. */
  target: number;
  /** Long-run support with one more job or one additional local crate per day. */
  withHire: number;
  withLocal: number;
  jobs: number;
  /** Crates' worth of goods sent out by road a day, lately. */
  goods: number;
  /** Crates' worth delivered to the town's businesses a day, lately. */
  supplied: number;
  /** Crates' worth a day sent out by road of what its businesses take, up to that, lately. */
  sentFor: number;
  /** What the businesses will still take today. */
  wants: { crates: number; boxes: number };
  businesses: {
    label: string;
    count: number;
    boxes: boolean;
    perDay: number;
    /** The kinds of crate it takes, in words ("fish"), or "containers". */
    takes: string;
    /** How many more it will take today. */
    left: number;
    /** Of what it takes, how many the port sent out by road today, delivered or not. */
    sent: number;
  }[];
  /** People it may grow to, as far as its landmarks let it; null for no limit. */
  cap: number | null;
  /** Landmarks it has opened, and the next one with how far the port is towards it. */
  opened: string[];
  next: {
    name: string;
    aim: string;
    opens: string;
    /** Crates so far: today's, or in all for a total. */
    have: number;
    need: number;
    /** For a goal kept up for days: days running so far, of how many. */
    days?: { done: number; need: number };
    /** People it may grow to once it is open; null for no limit. */
    cap: number | null;
    /** The port tier its goal waits on, before which nothing counts towards it. */
    waiting?: string;
    /** What the port is missing to get anywhere towards it, in words. */
    hint?: string;
  } | null;
  /** The chapel square the town grows out from. */
  x: number;
  y: number;
}

/**
 * Something on the map that cannot work as it is: a red mark over it, and
 * what is wrong, shown when it is picked.
 */
/**
 * What keeps a crane from working: no open water beside it, no harbour
 * office running its quay, a quay too narrow for a container ship, no room
 * alongside for the hull, water too shallow, or (a jib crane) no crate
 * storage in reach.
 */
export type CraneFix = 'water' | 'office' | 'wide' | 'room' | 'depth' | 'storage';

export interface ProblemView {
  /** Where the mark stands, in tiles, and how high: over the top of what is wrong. */
  x: number;
  y: number;
  h: number;
  text: string;
  /**
   * What picking it selects; a contract's (a shipper's trucks with nowhere
   * to wait or unload) opens the Contracts panel on it, by its id; a
   * boat's or worker's selects it, by its id, and the mark goes along with it;
   * a dock's, one no harbour office or hut looks after, shows what they look
   * after, by a tile of it.
   */
  type:
    | 'crane'
    | 'bay'
    | 'yard'
    | 'parking'
    | 'yardGantry'
    | 'depot'
    | 'boat'
    | 'worker'
    | 'dock'
    | 'contract'
    | 'siding';
  idx: number;
}

export type DeliveryView =
  | { phase: 'boat' | 'dockhand' | 'pickup'; id: number }
  | { phase: 'heap'; tile: number }
  | {
      phase: 'paid';
      id: number;
      income: number;
      market?: { added: number; today: number; target: number };
    }
  | { phase: 'lost' };

export interface Snapshot {
  delivery?: DeliveryView;
  /** Road end used in the starter lesson. */
  kerb?: number;
  /** Learning state and the buildings needed by the guides. */
  learning: import('../sim/state').LearningProgress & {
    seenTips: string[];
    reached: number[];
    usableDepots: number[];
    hut: boolean;
    gate: boolean;
    customs: boolean;
  };
  tick: number;
  cash: number;
  speed: number;
  seed: number;
  /** How kind the game is: what cargo pays and penalties cost; see DIFFICULTIES. */
  difficulty: Difficulty;
  staff: number;
  wages: number;
  people: StaffView[];
  candidates: Candidate[];
  /** Daily haulier fees. */
  contractFees: number;
  loan: number;
  /** Interest charged on the loan at the end of today. */
  interest: number;
  today: Ledger;
  yesterday: Ledger | null;
  /** The last days gone by, oldest first; see FinanceDay. */
  history: FinanceDay[];
  /** Consecutive days ended in the red; bankrupt at BANKRUPT_DAYS. */
  daysInRed: number;
  bankrupt: boolean;
  stats: Stats;
  /** Every crate and container in the port, by where it is. */
  cargo: CargoStats;
  /** The same, every so often over the last days, oldest first. */
  cargoLog: CargoSample[];
  entities: EntityView[];
  bays: BayView[];
  /** Container yards, how many containers each holds, and whether trucks can reach it. */
  yards: YardView[];
  /** Truck parking, and why each lot is no use, if it is not. */
  parking: ParkingView[];
  /** Cargo dockhands have landed on the quay beside boats, for the forklifts. */
  piles: PileView[];
  contracts: ContractView[];
  offers: OfferView[];
  capacity: Capacity;
  /** Cargo waiting along the way from boat to truck, right now. */
  stock: {
    /** Crates on the quay and on jib cranes' landing stacks. */
    landed: number;
    /** Crates in truck bays and crate storage. */
    stored: number;
    /** Exports waiting in the port for a ship. */
    crateExports: number;
    boxExports: number;
    /** Containers set down by the cranes, for the stackers. */
    boxLanded: number;
    boxCustoms: number;
    boxCleared: number;
  };
  progress: TierProgress;
  cranes: CraneView[];
  /** Things that cannot work as they are, for red marks on the map. */
  problems: ProblemView[];
  /** Each depot, and how many of its places its machines take (a reach stacker takes two). */
  depots: { idx: number; forklifts: number }[];
  /** Jetty and quay structures, and how many the harbour office coordinates. */
  docks: {
    total: number;
    coordinated: number;
    offices: number;
    /** Harbourmaster's huts, each looking after a few jetties. */
    huts: number;
    /** Tiles of the docks boats use, and of those they do not, for want of an office. */
    inUse: number[];
    idle: number[];
  };
  town: TownView | null;
  /** The trains on the line and in the port's sidings. */
  trains: Train[];
  /** The port's sidings off the main line. */
  sidings: SidingView[];
  /** The rail gantries over loading track, and their lifts. */
  railGantries: RailGantryView[];
  /** The places along the main line the port serves. */
  region: PlaceView[];
  /** Bulk cargo where it lies, and the grab cranes at work. */
  bulk: BulkView;
}

/** A siding off the main line, for its panel and the contracts board. */
export interface SidingView {
  /** The main line's tile its switch is on. */
  switch: number;
  tiles: number[];
  /** Cars, the locomotive with them, a train standing in it has room for. */
  cars: number;
  /** Container yards beside it its trains are worked from. */
  yards: number;
  /** Of those, the ones for cargo coming in, which trains load from, and going out, they unload into. */
  yardsIn: number;
  yardsOut: number;
  /** Port roads it crosses on the level. */
  crossings: number;
  /** A rail loadout stands over it, for hopper wagons. */
  loadout: boolean;
  /** Its loading track, out from the main line, and the wagons a train standing on it has there. */
  loading: number[];
  wagons: number;
  /** Rail gantries over its loading track. */
  gantries: number;
  /** The port train calling at it, by id, if one is. */
  train?: number;
  /** Why its trains cannot be worked, if they cannot. */
  why?: string;
}

/** A rail gantry over loading track, and the lift it is part way through. */
export interface RailGantryView {
  /** The tile it stands on, and where along the track and across it the spreader is between lifts. */
  idx: number;
  x: number;
  y: number;
  /** Its rails' ends along the track, and the rows either side its legs straddle. */
  from: number;
  to: number;
  reach: number;
  lift?: {
    /** When it began, and the ticks of each leg: run, take up, carry, set down. */
    start: number;
    legs: [number, number, number, number];
    from: { x: number; y: number };
    to: { x: number; y: number };
    load: boolean;
    /** Not onto the train but along the yards, to this yard and place. */
    relay?: { yard: number; slot: number };
    look: number;
    /** The train and wagon cell, and the yard (its first tile) and place in it. */
    train: number;
    cell: number;
    yard: number;
    slot: number;
    /** A terminal tractor it lifts a container off into the yard (`off`), or an export onto (`on`). */
    tractor?: number;
    hand?: 'off' | 'on';
  };
}

/** A place along the main line, for the Region panel. */
export interface PlaceView {
  id: number;
  name: string;
  /** What kind of place, in words: "City", "Colliery". */
  label: string;
  city: boolean;
  /** -1 past the north end of the map, +1 the south. */
  side: 1 | -1;
  /** How far past the map's end, in km. */
  far: number;
  size: number;
  /** People it may grow to as far as its steps let it. */
  cap: number;
  /** A city whose trains the railway offers the port. */
  open: boolean;
  /** The rail line signed to run its trains, by name. */
  line?: string;
  /** Containers a day the port moves for it, lately. */
  lately: number;
  /** Its steps taken, by name. */
  taken: string[];
  next?: { name: string; aim: string; opens: string; have: number; need: number; cap: number };
  /** What a place waiting for the Bulk Terminal would send or want. */
  waits?: string;
}

/** Bulk cargo in the port, for the view: tonnes by tile, and the grab cranes swinging. */
export interface BulkView {
  /** Tile, what, tonnes: on belts, in hoppers and bins, on stockpiles. */
  at: [number, BulkKind, number][];
  /** Each grab crane: its tile, whether it is lifting, how far through its bite (0 to 1), and the water it reaches over. */
  grabs: { idx: number; busy: boolean; phase: number; water: number }[];
}
