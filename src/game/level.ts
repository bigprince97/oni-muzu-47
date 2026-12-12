import { jstDateString } from '../../shared/jst.ts';
import { TILE_SIZE, overlaps, type StackId, type Tile } from './logic.ts';

export { jstDateString };

type Rng = () => number;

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
  strategyWins: number;
  strategyTrials: number;
  attempt: number;
  peakTray: number;
  date: string;
  mercy: boolean;
  typeCount: number;
  tileCount: number;
  layers: number;
};

type Layer = { cols: number; rows: number; ox: number; oy: number; z: number };
type Blind = { stack: StackId; x: number; y: number; depth: number };
type Profile = { mercy: boolean; typeCount: number; layers: Layer[]; blinds: Blind[] };

type Graph = {
  slots: Slot[];
  dependents: number[][];
  waiting: number[];
};

const cache = new Map<string, Tile[]>();
const proofCache = new Map<string, Stage2Proof>();

const HELL_ANCHOR = '2026-12-11';
const GREEDY_TRIALS = 100;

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

function utcDay(iso: string): number {
  const [year, month, day] = iso.split('-').map((part) => Number(part));
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/** One friendlier board every 7 days. 2026-12-11 stays a regular hell day. */
export function isMercyDay(date: string): boolean {
  const delta = utcDay(date) - utcDay(HELL_ANCHOR);
  return ((delta % 7) + 7) % 7 === 3;
}

function hellProfile(): Profile {
  return {
    mercy: false,
    typeCount: 16,
    layers: [
      { cols: 6, rows: 5, ox: 2, oy: 0, z: 0 },
      { cols: 5, rows: 4, ox: 3, oy: 1, z: 1 },
      { cols: 6, rows: 5, ox: 2, oy: 0, z: 2 },
      { cols: 5, rows: 4, ox: 3, oy: 1, z: 3 },
      { cols: 4, rows: 4, ox: 4, oy: 2, z: 4 },
      { cols: 4, rows: 3, ox: 4, oy: 2, z: 5 },
      { cols: 4, rows: 3, ox: 5, oy: 3, z: 6 },
      { cols: 3, rows: 3, ox: 5, oy: 3, z: 7 },
      { cols: 3, rows: 2, ox: 6, oy: 4, z: 8 },
      { cols: 2, rows: 2, ox: 6, oy: 4, z: 9 },
      { cols: 3, rows: 1, ox: 6, oy: 5, z: 10 },
    ],
    blinds: [
      { stack: 'left', x: 0, y: 4, depth: 24 },
      { stack: 'right', x: 14, y: 4, depth: 24 },
      { stack: 'bottomL', x: 4, y: 10, depth: 18 },
      { stack: 'bottomR', x: 8, y: 10, depth: 18 },
    ],
  };
}

function mercyProfile(): Profile {
  return {
    mercy: true,
    typeCount: 12,
    layers: [
      { cols: 5, rows: 4, ox: 2, oy: 0, z: 0 },
      { cols: 4, rows: 3, ox: 3, oy: 1, z: 1 },
      { cols: 5, rows: 4, ox: 2, oy: 0, z: 2 },
      { cols: 4, rows: 3, ox: 3, oy: 1, z: 3 },
      { cols: 3, rows: 3, ox: 4, oy: 2, z: 4 },
      { cols: 3, rows: 2, ox: 4, oy: 2, z: 5 },
      { cols: 2, rows: 1, ox: 5, oy: 3, z: 6 },
    ],
    blinds: [
      { stack: 'left', x: 0, y: 3, depth: 12 },
      { stack: 'right', x: 12, y: 3, depth: 12 },
      { stack: 'bottomL', x: 3, y: 8, depth: 12 },
      { stack: 'bottomR', x: 7, y: 8, depth: 9 },
    ],
  };
}

function buildSlots(profile: Profile): Slot[] {
  const slots: Slot[] = [];
  let n = 0;
  const add = (x: number, y: number, z: number, stack: StackId) => {
    slots.push({ id: `d${n}`, x, y, z, stack });
    n += 1;
  };
  for (const layer of profile.layers) {
    for (let row = 0; row < layer.rows; row += 1) {
      for (let col = 0; col < layer.cols; col += 1) {
        add(layer.ox + col * TILE_SIZE, layer.oy + row * TILE_SIZE, layer.z, 'center');
      }
    }
  }
  for (const blind of profile.blinds) {
    for (let z = 0; z < blind.depth; z += 1) add(blind.x, blind.y, z, blind.stack);
  }
  return slots;
}

function buildGraph(slots: readonly Slot[]): Graph {
  const dependents = slots.map(() => [] as number[]);
  const waiting = slots.map(() => 0);
  for (let above = 0; above < slots.length; above += 1) {
    for (let below = 0; below < slots.length; below += 1) {
      if (above === below) continue;
      const top = slots[above];
      const bottom = slots[below];
      if (top.z > bottom.z && overlaps(top, bottom)) {
        waiting[below] += 1;
        dependents[above].push(below);
      }
    }
  }
  return { slots: slots.slice(), dependents, waiting };
}

/** Surface-first order. Tiles in the same wave do not cover each other. */
function waveOrder(graph: Graph, rng: Rng): number[] {
  const wave = Array<number>(graph.slots.length).fill(0);
  const pending = graph.waiting.slice();
  const queue: number[] = [];
  for (let index = 0; index < pending.length; index += 1) if (pending[index] === 0) queue.push(index);
  let head = 0;
  while (head < queue.length) {
    const index = queue[head];
    head += 1;
    for (const dependent of graph.dependents[index]) {
      wave[dependent] = Math.max(wave[dependent], wave[index] + 1);
      pending[dependent] -= 1;
      if (pending[dependent] === 0) queue.push(dependent);
    }
  }
  const groups = new Map<number, number[]>();
  wave.forEach((value, index) => {
    const list = groups.get(value);
    if (list) list.push(index);
    else groups.set(value, [index]);
  });
  const order: number[] = [];
  for (const key of [...groups.keys()].sort((a, b) => a - b)) {
    const list = groups.get(key) ?? [];
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const swap = list[i];
      list[i] = list[j];
      list[j] = swap;
    }
    order.push(...list);
  }
  if (order.length !== graph.slots.length) throw new Error('stage geometry has no free tile');
  return order;
}

function distributeCounts(total: number, typeCount: number, easyCount: number, rng: Rng): number[] {
  const counts = Array<number>(typeCount).fill(3);
  let left = total - typeCount * 3;
  while (left > 0) {
    const easy = rng() < 0.86;
    const index = easy ? Math.floor(rng() * easyCount) : Math.floor(rng() * typeCount);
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
      } else i += 1;
    }
  }
}

function pickFrom(list: readonly number[], rng: Rng): number {
  return list[Math.floor(rng() * list.length)];
}

function takeTriple(pool: number[], rng: Rng, preferBelow: number): number | null {
  const easy: number[] = [];
  const any: number[] = [];
  for (let type = 0; type < pool.length; type += 1) {
    if (pool[type] < 3) continue;
    any.push(type);
    if (type < preferBelow) easy.push(type);
  }
  const bag = easy.length > 0 ? easy : any;
  if (bag.length === 0) return null;
  const type = pickFrom(bag, rng);
  pool[type] -= 3;
  return type;
}

/** Surface waves are ready-made triples, the middle is the trap, and the last wave can still be cleared. */
function assignLayered(length: number, counts: readonly number[], rng: Rng, mercy: boolean): { types: number[]; peak: number } | null {
  const easyCount = mercy ? counts.length : 6;
  const pool = counts.slice();
  const result: number[] = [];
  const headTiles = Math.floor(length * (mercy ? 0.62 : 0.55) / 3) * 3;
  const tailTiles = Math.floor(length * (mercy ? 0.2 : 0.12) / 3) * 3;
  while (result.length < headTiles) {
    const type = takeTriple(pool, rng, easyCount);
    if (type == null) return null;
    result.push(type, type, type);
  }
  const tray: number[] = [];
  let peak = 2;
  const hardStart = result.length;
  const hardEnd = length - tailTiles;
  const easyUntil = mercy ? 0.35 : 0;

  const openTypes = (easyOnly: boolean): number[] => {
    const list: number[] = [];
    const limit = easyOnly ? Math.min(easyCount, pool.length) : pool.length;
    for (let type = 0; type < limit; type += 1) if (pool[type] > 0) list.push(type);
    if (list.length > 0) return list;
    for (let type = 0; type < pool.length; type += 1) if (pool[type] > 0) list.push(type);
    return list;
  };

  for (let step = hardStart; step < hardEnd; step += 1) {
    const progress = (step - hardStart) / Math.max(1, hardEnd - hardStart);
    const easy = progress < easyUntil;
    const open = openTypes(easy);
    if (open.length === 0) return null;
    const inTray = (type: number) => {
      let count = 0;
      for (const entry of tray) if (entry === type) count += 1;
      return count;
    };
    const completers = open.filter((type) => inTray(type) >= 2);
    const extenders = open.filter((type) => inTray(type) === 1);
    const fresh = open.filter((type) => inTray(type) === 0);
    let chosen: number | null = null;
    if (tray.length >= 5) {
      if (completers.length === 0) return null;
      chosen = pickFrom(completers, rng);
    } else if (easy) {
      if (completers.length > 0 && (tray.length >= 2 || fresh.length === 0 || rng() < 0.82)) chosen = pickFrom(completers, rng);
      else if (fresh.length > 0 && tray.length <= 2) chosen = pickFrom(fresh, rng);
      else if (extenders.length > 0) chosen = pickFrom(extenders, rng);
      else if (completers.length > 0) chosen = pickFrom(completers, rng);
      else chosen = pickFrom(open, rng);
    } else if (mercy) {
      if (completers.length > 0 && (tray.length >= 2 || rng() < 0.75)) chosen = pickFrom(completers, rng);
      else if (extenders.length > 0 && rng() < 0.6) chosen = pickFrom(extenders, rng);
      else if (fresh.length > 0 && tray.length <= 2) chosen = pickFrom(fresh, rng);
      else if (completers.length > 0) chosen = pickFrom(completers, rng);
      else if (extenders.length > 0) chosen = pickFrom(extenders, rng);
      else chosen = pickFrom(open, rng);
    } else if (completers.length > 0 && (tray.length >= 4 || fresh.length === 0 || rng() < 0.32)) {
      chosen = pickFrom(completers, rng);
    } else if (extenders.length > 0 && (tray.length >= 2 || rng() < 0.65)) {
      chosen = pickFrom(extenders, rng);
    } else if (fresh.length > 0 && tray.length <= 2) {
      chosen = pickFrom(fresh, rng);
    } else if (completers.length > 0) {
      chosen = pickFrom(completers, rng);
    } else if (extenders.length > 0) {
      chosen = pickFrom(extenders, rng);
    } else if (fresh.length > 0 && tray.length <= 4) {
      chosen = pickFrom(fresh, rng);
    } else {
      return null;
    }
    if (chosen == null) return null;
    if (tray.length >= 6 && inTray(chosen) < 2) {
      if (completers.length === 0) return null;
      chosen = pickFrom(completers, rng);
    }
    pool[chosen] -= 1;
    result.push(chosen);
    applyToNumberTray(tray, chosen);
    peak = Math.max(peak, tray.length);
    if (tray.length >= 7) throw new Error('mid-overflow');
  }
  if (tray.length !== 0) return null;
  while (result.length < length) {
    const type = takeTriple(pool, rng, pool.length);
    if (type == null) return null;
    result.push(type, type, type);
  }
  if (result.length !== length || pool.some((count) => count !== 0)) return null;
  return { types: result, peak };
}

type SimState = {
  types: number[];
  removed: Uint8Array;
  waiting: Uint16Array;
  tray: number[];
  holding: number[];
};

function cloneSim(state: SimState): SimState {
  return {
    types: state.types.slice(),
    removed: state.removed.slice(),
    waiting: state.waiting.slice(),
    tray: state.tray.slice(),
    holding: state.holding.slice(),
  };
}

function trayCount(tray: readonly number[], type: number): number {
  let count = 0;
  for (const entry of tray) if (entry === type) count += 1;
  return count;
}

function takeSlot(graph: Graph, state: SimState, free: Set<number>, index: number): void {
  state.removed[index] = 1;
  free.delete(index);
  for (const dependent of graph.dependents[index]) {
    state.waiting[dependent] -= 1;
    if (state.waiting[dependent] === 0 && state.removed[dependent] === 0) free.add(dependent);
  }
  applyToNumberTray(state.tray, state.types[index]);
}

function returnHolding(state: SimState, holdIndex: number): void {
  const type = state.holding[holdIndex];
  state.holding.splice(holdIndex, 1);
  applyToNumberTray(state.tray, type);
}

function yankTray(state: SimState): void {
  const counts = new Map<number, number>();
  for (const type of state.tray) counts.set(type, (counts.get(type) ?? 0) + 1);
  const singles: number[] = [];
  const rest: number[] = [];
  for (const type of state.tray) {
    if ((counts.get(type) ?? 0) === 1) singles.push(type);
    else rest.push(type);
  }
  const moving = [...singles, ...rest].slice(0, Math.min(3, state.tray.length));
  state.holding.push(...moving);
  for (const type of moving) {
    const index = state.tray.indexOf(type);
    if (index >= 0) state.tray.splice(index, 1);
  }
}

function shuffleRemaining(state: SimState, rng: Rng): void {
  const indexes: number[] = [];
  for (let index = 0; index < state.removed.length; index += 1) if (state.removed[index] === 0) indexes.push(index);
  if (indexes.length < 2) return;
  const base = indexes.map((index) => state.types[index]);
  const free = indexes.filter((index) => state.waiting[index] === 0);
  let best = base;
  let bestScore = -1;
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const next = base.slice();
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const swap = next[i];
      next[i] = next[j];
      next[j] = swap;
    }
    let score = 0;
    const seen = new Set<number>();
    for (const slot of free) {
      const type = next[indexes.indexOf(slot)];
      if (seen.has(type)) continue;
      seen.add(type);
      const have = trayCount(state.tray, type);
      if (have >= 2) score += 5;
      else if (have === 1) score += 2;
    }
    score += rng() * 0.01;
    if (score > bestScore) {
      bestScore = score;
      best = next;
    }
  }
  indexes.forEach((slot, key) => {
    state.types[slot] = best[key];
  });
}

function finished(state: SimState): boolean {
  if (state.tray.length !== 0 || state.holding.length !== 0) return false;
  for (const flag of state.removed) if (flag === 0) return false;
  return true;
}

function playOut(graph: Graph, types: readonly number[], rng: Rng, tools: boolean, toolAt = 0.58): boolean {
  const state: SimState = {
    types: types.slice(),
    removed: new Uint8Array(graph.slots.length),
    waiting: Uint16Array.from(graph.waiting),
    tray: [],
    holding: [],
  };
  const free = new Set<number>();
  for (let index = 0; index < graph.slots.length; index += 1) if (state.waiting[index] === 0) free.add(index);
  let yank = tools;
  let undo = tools;
  let shuffle = tools;
  let revive = tools;
  let removedCount = 0;
  let snap: SimState | null = null;
  let snapFree: number[] | null = null;
  const limit = graph.slots.length * 4;

  const restore = (saved: SimState, savedFree: number[]) => {
    state.types = saved.types;
    state.removed = saved.removed;
    state.waiting = saved.waiting;
    state.tray = saved.tray;
    state.holding = saved.holding;
    free.clear();
    for (const index of savedFree) free.add(index);
  };

  const completers = () => [...free].filter((index) => trayCount(state.tray, state.types[index]) >= 2);
  const late = () => removedCount >= graph.slots.length * toolAt;

  const rescue = (losing: boolean): boolean => {
    const earned = late();
    if (earned && yank && state.tray.length >= 3) {
      yankTray(state);
      yank = false;
      return true;
    }
    if (earned && shuffle) {
      shuffleRemaining(state, rng);
      shuffle = false;
      return true;
    }
    if (losing && revive && state.tray.length >= 3) {
      yankTray(state);
      revive = false;
      return true;
    }
    if (earned && undo && snap && snapFree) {
      restore(snap, snapFree);
      removedCount = 0;
      for (const flag of state.removed) if (flag === 1) removedCount += 1;
      snap = null;
      snapFree = null;
      undo = false;
      return true;
    }
    return false;
  };

  for (let guard = 0; guard < limit; guard += 1) {
    if (finished(state)) return true;
    if (state.tray.length >= 7) {
      if (tools && rescue(true)) continue;
      return false;
    }
    const holdIndex = state.holding.findIndex((type) => trayCount(state.tray, type) >= 2 && state.tray.length <= 5);
    if (holdIndex >= 0) {
      returnHolding(state, holdIndex);
      if (state.tray.length >= 7 && !(tools && rescue(true))) return false;
      continue;
    }
    const open = [...free];
    if (open.length === 0) {
      if (tools && rescue(false)) continue;
      return false;
    }
    const matches = completers();
    const extenders = open.filter((index) => trayCount(state.tray, state.types[index]) === 1);
    const triples = open.filter((index) => open.filter((other) => state.types[other] === state.types[index]).length >= 3);
    if (tools && matches.length === 0 && triples.length === 0 && state.tray.length >= 6 && rescue(false)) continue;
    let pool = open;
    if (matches.length > 0) pool = matches;
    else if (triples.length > 0 && state.tray.length <= 4) pool = triples;
    else if (extenders.length > 0 && state.tray.length <= 4) pool = extenders;
    if (undo) {
      snap = cloneSim(state);
      snapFree = [...free];
    }
    takeSlot(graph, state, free, pool[Math.floor(rng() * pool.length)]);
    removedCount += 1;
    if (state.tray.length >= 7 && !(tools && rescue(true))) return false;
  }
  return false;
}

export function measureStage2(graph: Graph, types: readonly number[], seed: string, trials = GREEDY_TRIALS, toolAt = 0.58): {
  greedyWins: number;
  greedyTrials: number;
  strategyWins: number;
  strategyTrials: number;
} {
  let greedyWins = 0;
  let strategyWins = 0;
  for (let trial = 0; trial < trials; trial += 1) {
    if (playOut(graph, types, mulberry32(hashString(`${seed}:g:${trial}`)), false, toolAt)) greedyWins += 1;
    if (playOut(graph, types, mulberry32(hashString(`${seed}:s:${trial}`)), true, toolAt)) strategyWins += 1;
  }
  return { greedyWins, greedyTrials: trials, strategyWins, strategyTrials: trials };
}

function ratesOk(mercy: boolean, greedyWins: number, strategyWins: number, trials: number): boolean {
  const greedy = greedyWins / trials;
  const strategy = strategyWins / trials;
  if (mercy) return strategy >= 0.25 && strategy <= 0.4;
  return greedy < 0.01 && strategy >= 0.05 && strategy <= 0.12;
}

function materialize(slots: readonly Slot[], order: readonly number[], types: readonly number[]): number[] {
  const bySlot = Array<number>(slots.length).fill(0);
  order.forEach((slot, index) => {
    bySlot[slot] = types[index];
  });
  return bySlot;
}

function toTiles(slots: readonly Slot[], types: readonly number[]): Tile[] {
  return slots.map((slot, index) => ({
    id: slot.id,
    x: slot.x,
    y: slot.y,
    z: slot.z,
    stack: slot.stack,
    type: types[index] ?? 0,
    removed: false,
  }));
}

/** Deterministic daily board. Counts are multiples of 3, and one click-order clears it. */
export function generateStage2Proof(date = jstDateString()): Stage2Proof {
  const cached = proofCache.get(date);
  if (cached) return cached;
  const mercy = isMercyDay(date);
  const profile = mercy ? mercyProfile() : hellProfile();
  const slots = buildSlots(profile);
  const graph = buildGraph(slots);
  let best: Stage2Proof | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let attempt = 0; attempt < 64; attempt += 1) {
    const rng = mulberry32(hashString(`oni47:v2:${date}:${attempt}`));
    const order = waveOrder(graph, rng);
    const easyCount = mercy ? profile.typeCount : 6;
    const counts = distributeCounts(slots.length, profile.typeCount, easyCount, rng);
    const assigned = assignLayered(order.length, counts, rng, mercy);
    if (!assigned) continue;
    const placed = materialize(slots, order, assigned.types);
    const toolAt = mercy ? 0.22 : 0.32;
    const quick = measureStage2(graph, placed, `oni47:v2:${date}:${attempt}`, 20, toolAt);
    const quickRate = quick.strategyWins / quick.strategyTrials;
    if (mercy ? quickRate < 0.1 || quickRate > 0.7 : quickRate > 0.4) continue;
    const target = mercy ? 0.32 : 0.08;
    const distance = Math.abs(quickRate - target);
    const full = measureStage2(graph, placed, `oni47:v2:${date}:${attempt}`, GREEDY_TRIALS, toolAt);
    let chosen = full;
    if (!mercy && full.greedyWins <= 2 && full.strategyWins >= 4 && full.strategyWins <= 14) {
      chosen = measureStage2(graph, placed, `oni47:v2:${date}:${attempt}`, 200, toolAt);
    }
    const proof: Stage2Proof = {
      tiles: toTiles(slots, placed),
      solution: order.map((index) => slots[index].id),
      greedyWins: chosen.greedyWins,
      greedyTrials: chosen.greedyTrials,
      strategyWins: chosen.strategyWins,
      strategyTrials: chosen.strategyTrials,
      attempt,
      peakTray: assigned.peak,
      date,
      mercy,
      typeCount: profile.typeCount,
      tileCount: slots.length,
      layers: Math.max(...profile.layers.map((layer) => layer.z)) + 1,
    };
    if (!best || distance < bestDistance) {
      best = proof;
      bestDistance = distance;
    }
    if (ratesOk(mercy, chosen.greedyWins, chosen.strategyWins, chosen.strategyTrials)) {
      proofCache.set(date, proof);
      return proof;
    }
  }

  if (!best) throw new Error(`stage 2 generator found no solvable board for ${date}`);
  proofCache.set(date, best);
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

/** Three food types, nine tiles, one obvious triple sitting on top. */
export function generateStage1(): Tile[] {
  const tiles: Tile[] = [];
  const bottom = [1, 2, 1, 2, 1, 2];
  bottom.forEach((type, index) => {
    tiles.push({
      id: `a${index}`,
      x: index * TILE_SIZE,
      y: 0,
      z: 0,
      stack: 'center',
      type,
      removed: false,
    });
  });
  [1, 5, 9].forEach((x, index) => {
    tiles.push({
      id: `a${6 + index}`,
      x,
      y: 0,
      z: 1,
      stack: 'center',
      type: 0,
      removed: false,
    });
  });
  return tiles;
}

export function countTypes(tiles: readonly Tile[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const tile of tiles) counts.set(tile.type, (counts.get(tile.type) ?? 0) + 1);
  return counts;
}
