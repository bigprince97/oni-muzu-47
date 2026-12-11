import { jstDateString } from '../../shared/jst.ts';
import {
  TILE_SIZE,
  createGame,
  isBlocked,
  outcome,
  overlaps,
  pickTile,
  type StackId,
  type Tile,
} from './logic.ts';

export { jstDateString };

type Rng = () => number;
type Pressure = 'hard' | 'medium' | 'consecutive';

type Slot = {
  id: string;
  x: number;
  y: number;
  z: number;
  stack: StackId;
};

export type Stage2Proof = {
  tiles: Tile[];
  solution: string[];
  greedyWins: number;
  greedyTrials: number;
  pressure: Pressure;
  attempt: number;
  peakTray: number;
  date: string;
};

const ICON_TYPES = 16;
const cache = new Map<string, Tile[]>();

export function hashString(str: string): number {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function stage2Slots(): Slot[] {
  const slots: Slot[] = [];
  let n = 0;
  const add = (x: number, y: number, z: number, stack: StackId) => {
    slots.push({ id: `d${n}`, x, y, z, stack });
    n += 1;
  };

  // Even layers: a solid 4×4 block. Odd layers sit on the seams so edges peek out.
  for (const z of [0, 2]) {
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 4; col += 1) add(3 + col * TILE_SIZE, row * TILE_SIZE, z, 'center');
    }
  }
  for (const z of [1, 3]) {
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 3; col += 1) add(4 + col * TILE_SIZE, 1 + row * TILE_SIZE, z, 'center');
    }
  }
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 2; col += 1) add(5 + col * TILE_SIZE, 2 + row * TILE_SIZE, 4, 'center');
  }
  add(6, 1, 5, 'center');
  add(4, 3, 5, 'center');
  add(8, 3, 5, 'center');

  // Blind side decks: only the top card of each pile is visible.
  for (let z = 0; z < 18; z += 1) add(0, 3, z, 'left');
  for (let z = 0; z < 18; z += 1) add(12, 3, z, 'right');
  for (let z = 0; z < 15; z += 1) add(4, 9, z, 'bottomL');
  for (let z = 0; z < 12; z += 1) add(8, 9, z, 'bottomR');
  return slots;
}

function buildBlockers(slots: readonly Slot[]): Map<string, string[]> {
  const blockers = new Map<string, string[]>();
  for (const slot of slots) blockers.set(slot.id, []);
  for (const above of slots) {
    for (const below of slots) {
      if (above.id === below.id) continue;
      if (above.z > below.z && overlaps(above, below)) blockers.get(below.id)?.push(above.id);
    }
  }
  return blockers;
}

function removalOrder(slots: readonly Slot[], blockers: Map<string, string[]>, rng: Rng): Slot[] {
  const waiting = new Map<string, number>();
  const dependents = new Map<string, string[]>();
  const byId = new Map(slots.map((slot) => [slot.id, slot]));
  for (const slot of slots) {
    waiting.set(slot.id, blockers.get(slot.id)?.length ?? 0);
    dependents.set(slot.id, []);
  }
  for (const [id, above] of blockers) {
    for (const blockerId of above) dependents.get(blockerId)?.push(id);
  }

  const remaining = new Set(slots.map((slot) => slot.id));
  const order: Slot[] = [];
  while (remaining.size > 0) {
    const free: Slot[] = [];
    for (const id of remaining) {
      if ((waiting.get(id) ?? 0) === 0) {
        const slot = byId.get(id);
        if (slot) free.push(slot);
      }
    }
    if (free.length === 0) throw new Error('stage geometry has no free tile');
    const sides = free.filter((slot) => slot.stack !== 'center');
    const pool = sides.length > 0 && rng() < 0.42 ? sides : free;
    const pick = pool[Math.floor(rng() * pool.length)];
    order.push(pick);
    remaining.delete(pick.id);
    for (const dependent of dependents.get(pick.id) ?? []) {
      waiting.set(dependent, (waiting.get(dependent) ?? 0) - 1);
    }
  }
  return order;
}

function distributeCounts(total: number, typeCount: number, rng: Rng): number[] {
  const counts = Array<number>(typeCount).fill(3);
  let left = total - typeCount * 3;
  let guard = 0;
  while (left > 0 && guard < 10000) {
    guard += 1;
    const index = Math.floor(rng() * typeCount);
    if (counts[index] >= 12) continue;
    counts[index] += 3;
    left -= 3;
  }
  while (left > 0) {
    const index = Math.floor(rng() * typeCount);
    counts[index] += 3;
    left -= 3;
  }
  return counts;
}

function applyToNumberTray(tray: number[], type: number): void {
  let insertAt = tray.length;
  for (let i = tray.length - 1; i >= 0; i -= 1) {
    if (tray[i] === type) {
      insertAt = i + 1;
      break;
    }
  }
  tray.splice(insertAt, 0, type);
  let count = 0;
  for (const entry of tray) if (entry === type) count += 1;
  if (count >= 3) {
    let removed = 0;
    for (let i = 0; i < tray.length && removed < 3; ) {
      if (tray[i] === type) {
        tray.splice(i, 1);
        removed += 1;
      } else {
        i += 1;
      }
    }
  }
}

function assignConsecutive(counts: readonly number[], rng: Rng): number[] {
  const blocks: number[] = [];
  counts.forEach((count, type) => {
    for (let i = 0; i < count; i += 3) blocks.push(type);
  });
  for (let i = blocks.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const swap = blocks[i];
    blocks[i] = blocks[j];
    blocks[j] = swap;
  }
  const sequence: number[] = [];
  for (const block of blocks) sequence.push(block, block, block);
  return sequence;
}

function pickFrom(list: readonly number[], rng: Rng): number {
  return list[Math.floor(rng() * list.length)];
}

function assignTypes(length: number, counts: readonly number[], rng: Rng, pressure: Pressure): number[] | null {
  if (pressure === 'consecutive') return assignConsecutive(counts, rng);
  const pool = counts.slice();
  const tray: number[] = [];
  const result: number[] = [];

  for (let step = 0; step < length; step += 1) {
    const progress = step / length;
    const available: number[] = [];
    for (let type = 0; type < pool.length; type += 1) if (pool[type] > 0) available.push(type);
    const inTray = (type: number) => tray.reduce((sum, entry) => sum + (entry === type ? 1 : 0), 0);
    const completers = available.filter((type) => inTray(type) >= 2);
    const extenders = available.filter((type) => inTray(type) === 1);
    const fresh = available.filter((type) => inTray(type) === 0);

    let chosen: number | null = null;
    if (tray.length >= 6) {
      if (completers.length === 0) return null;
      chosen = pickFrom(completers, rng);
    } else if (pressure === 'hard') {
      const distinct = new Set(tray).size;
      if (tray.length >= 5) {
        if (completers.length === 0) return null;
        chosen = rng() < 0.78 ? pickFrom(completers, rng) : pickFrom([...completers, ...extenders, ...fresh], rng);
        if (tray.length >= 5 && inTray(chosen) < 2 && completers.length > 0 && rng() < 0.7) {
          chosen = pickFrom(completers, rng);
        }
      } else if (progress < 0.62 && distinct < 5 && fresh.length > 0 && rng() < 0.86) {
        chosen = pickFrom(fresh, rng);
      } else if (progress > 0.84 && completers.length > 0 && rng() < 0.82) {
        chosen = pickFrom(completers, rng);
      } else if (extenders.length > 0 && rng() < 0.5) {
        chosen = pickFrom(extenders, rng);
      } else if (fresh.length > 0 && tray.length <= 4 && rng() < 0.45) {
        chosen = pickFrom(fresh, rng);
      } else if (completers.length > 0 && rng() < 0.35) {
        chosen = pickFrom(completers, rng);
      } else {
        const bag = [...(tray.length <= 4 ? fresh : []), ...extenders, ...completers];
        if (bag.length === 0) return null;
        chosen = pickFrom(bag, rng);
      }
    } else if (completers.length > 0 && (tray.length >= 3 || fresh.length === 0 || rng() < 0.55)) {
      chosen = pickFrom(completers, rng);
    } else if (extenders.length > 0 && rng() < 0.6) {
      chosen = pickFrom(extenders, rng);
    } else if (fresh.length > 0 && tray.length <= 3) {
      chosen = pickFrom(fresh, rng);
    } else if (completers.length > 0) {
      chosen = pickFrom(completers, rng);
    } else {
      const bag = [...extenders, ...fresh];
      if (bag.length === 0) return null;
      chosen = pickFrom(bag, rng);
    }

    if (chosen == null) return null;
    if (tray.length >= 5 && inTray(chosen) < 2 && completers.length > 0) chosen = pickFrom(completers, rng);
    if (tray.length >= 6 && inTray(chosen) < 2) return null;

    pool[chosen] -= 1;
    result.push(chosen);
    applyToNumberTray(tray, chosen);
    if (tray.length >= 7) return null;
  }

  if (tray.length !== 0) return null;
  if (pool.some((count) => count !== 0)) return null;
  return result;
}

function replaySolution(tiles: readonly Tile[], solution: readonly string[]): { ok: boolean; peak: number } {
  let state = createGame(tiles, 2, false);
  let peak = 0;
  for (const id of solution) {
    const step = pickTile(state, id);
    if (step.error) return { ok: false, peak };
    peak = Math.max(peak, step.presentationTray.length, step.state.tray.length);
    if (step.state.tray.length >= 7) return { ok: false, peak };
    state = step.state;
    if (outcome(state) === 'lose') return { ok: false, peak };
  }
  return { ok: outcome(state) === 'win', peak };
}

function greedyWins(tiles: readonly Tile[], rng: Rng): boolean {
  let state = createGame(tiles, 2, false);
  for (let guard = 0; guard < 500; guard += 1) {
    const result = outcome(state);
    if (result === 'win') return true;
    if (result === 'lose') return false;
    const free = state.tiles.filter((tile) => !tile.removed && !isBlocked(tile, state.tiles));
    if (free.length === 0) return false;
    const counts = new Map<number, number>();
    for (const item of state.tray) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
    const completers = free.filter((tile) => (counts.get(tile.type) ?? 0) >= 2);
    const extenders = free.filter((tile) => (counts.get(tile.type) ?? 0) === 1);
    let pool = free;
    if (completers.length > 0) pool = completers;
    else if (extenders.length > 0 && state.tray.length <= 5) pool = extenders;
    const choice = pool[Math.floor(rng() * pool.length)];
    const step = pickTile(state, choice.id);
    if (step.error) return false;
    state = step.state;
  }
  return false;
}

function materialize(slots: readonly Slot[], order: readonly Slot[], types: readonly number[]): Tile[] {
  const typeById = new Map<string, number>();
  order.forEach((slot, index) => typeById.set(slot.id, types[index]));
  return slots.map((slot) => ({
    id: slot.id,
    x: slot.x,
    y: slot.y,
    z: slot.z,
    stack: slot.stack,
    type: typeById.get(slot.id) ?? 0,
    removed: false,
  }));
}

/** Deterministic daily board. Every icon appears a multiple of 3 times, and one click-order clears it. */
export function generateStage2Proof(date = jstDateString()): Stage2Proof {
  const slots = stage2Slots();
  const blockers = buildBlockers(slots);
  let best: Stage2Proof | null = null;

  for (let attempt = 0; attempt < 48; attempt += 1) {
    const pressure: Pressure = attempt < 12 ? 'hard' : attempt < 40 ? 'medium' : 'consecutive';
    const rng = mulberry32(hashString(`oni47:v1:${date}:${attempt}`));
    const order = removalOrder(slots, blockers, rng);
    const counts = distributeCounts(slots.length, ICON_TYPES, rng);
    const types = assignTypes(order.length, counts, rng, pressure);
    if (!types) continue;
    const tiles = materialize(slots, order, types);
    const solution = order.map((slot) => slot.id);
    const replay = replaySolution(tiles, solution);
    if (!replay.ok) continue;

    const trials = pressure === 'consecutive' ? 6 : 12;
    let wins = 0;
    for (let trial = 0; trial < trials; trial += 1) {
      const trialRng = mulberry32(hashString(`oni47:greedy:${date}:${attempt}:${trial}`));
      if (greedyWins(tiles, trialRng)) wins += 1;
    }

    const proof: Stage2Proof = {
      tiles,
      solution,
      greedyWins: wins,
      greedyTrials: trials,
      pressure,
      attempt,
      peakTray: replay.peak,
      date,
    };
    if (!best || wins < best.greedyWins || (wins === best.greedyWins && pressure === 'hard' && best.pressure !== 'hard')) {
      best = proof;
    }
    if (pressure !== 'consecutive' && wins <= 3) return proof;
  }

  if (!best) throw new Error(`stage 2 generator found no solvable board for ${date}`);
  return best;
}

export function generateStage2(date = jstDateString()): Tile[] {
  const cached = cache.get(date);
  if (cached) return cached.map((tile) => ({ ...tile, removed: false }));
  const proof = generateStage2Proof(date);
  const tiles = proof.tiles.map((tile) => ({ ...tile }));
  cache.set(date, tiles);
  return tiles.map((tile) => ({ ...tile, removed: false }));
}

/** Six triples, almost everything visible, one obvious onigiri match on top. */
export function generateStage1(): Tile[] {
  const tiles: Tile[] = [];
  let n = 0;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      tiles.push({
        id: `a${n}`,
        x: col * TILE_SIZE,
        y: row * TILE_SIZE,
        z: 0,
        stack: 'center',
        type: col + 1,
        removed: false,
      });
      n += 1;
    }
  }
  for (const x of [1, 3, 5]) {
    tiles.push({
      id: `a${n}`,
      x,
      y: 2,
      z: 1,
      stack: 'center',
      type: 0,
      removed: false,
    });
    n += 1;
  }
  return tiles;
}

export function countTypes(tiles: readonly Tile[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const tile of tiles) counts.set(tile.type, (counts.get(tile.type) ?? 0) + 1);
  return counts;
}
