export const TILE_SIZE = 2;
export const TRAY_CAPACITY = 7;

export type StackId = 'center' | 'left' | 'right' | 'bottomL' | 'bottomR';

export type Tile = {
  id: string;
  type: number;
  x: number;
  y: number;
  z: number;
  stack: StackId;
  removed: boolean;
};

export type TrayItem = {
  uid: string;
  type: number;
  sourceId: string;
};

export type Powers = {
  yank: boolean;
  undo: boolean;
  shuffle: boolean;
};

export type GameState = {
  stage: 1 | 2;
  tiles: Tile[];
  tray: TrayItem[];
  holding: TrayItem[];
  powers: Powers;
  reviveAvailable: boolean;
  undoSnapshot: GameState | null;
  moves: number;
  recordHistory: boolean;
};

export type StepError = 'blocked' | 'missing' | 'used' | 'empty';

export type StepResult = {
  state: GameState;
  matched: TrayItem[];
  presentationTray: TrayItem[];
  placed?: TrayItem;
  error?: StepError;
};

let uidSeq = 1;

function nextUid(): string {
  uidSeq += 1;
  return `u${uidSeq.toString(36)}`;
}

export function overlaps(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
  const size = TILE_SIZE;
  const eps = 1e-4;
  return a.x < b.x + size - eps && b.x < a.x + size - eps && a.y < b.y + size - eps && b.y < a.y + size - eps;
}

/** A tile can be picked only when no higher tile intersects its box. */
export function isBlocked(tile: Tile, tiles: readonly Tile[]): boolean {
  if (tile.removed) return true;
  for (const other of tiles) {
    if (other.removed || other.id === tile.id) continue;
    if (other.z > tile.z && overlaps(tile, other)) return true;
  }
  return false;
}

export function placeInTray(tray: readonly TrayItem[], item: TrayItem): {
  inserted: TrayItem[];
  cleared: TrayItem[];
  matched: TrayItem[];
} {
  const inserted = tray.slice();
  let insertAt = inserted.length;
  for (let i = inserted.length - 1; i >= 0; i -= 1) {
    if (inserted[i].type === item.type) {
      insertAt = i + 1;
      break;
    }
  }
  inserted.splice(insertAt, 0, item);
  const same = inserted.filter((entry) => entry.type === item.type);
  if (same.length < 3) {
    return { inserted, cleared: inserted, matched: [] };
  }
  const remove = new Set(same.slice(0, 3).map((entry) => entry.uid));
  return {
    inserted,
    cleared: inserted.filter((entry) => !remove.has(entry.uid)),
    matched: same.slice(0, 3),
  };
}

export function outcome(state: GameState): 'playing' | 'win' | 'lose' {
  if (state.tray.length >= TRAY_CAPACITY) return 'lose';
  const boardLeft = state.tiles.some((tile) => !tile.removed);
  if (!boardLeft && state.holding.length === 0) {
    return state.tray.length === 0 ? 'win' : 'lose';
  }
  return 'playing';
}

export function tilesRemaining(state: GameState): number {
  let count = state.tray.length + state.holding.length;
  for (const tile of state.tiles) {
    if (!tile.removed) count += 1;
  }
  return count;
}

function cloneTiles(tiles: readonly Tile[]): Tile[] {
  return tiles.map((tile) => ({ ...tile }));
}

function cloneItems(items: readonly TrayItem[]): TrayItem[] {
  return items.map((item) => ({ ...item }));
}

export function takeSnapshot(state: GameState): GameState {
  return {
    stage: state.stage,
    tiles: cloneTiles(state.tiles),
    tray: cloneItems(state.tray),
    holding: cloneItems(state.holding),
    powers: { ...state.powers },
    reviveAvailable: state.reviveAvailable,
    undoSnapshot: null,
    moves: state.moves,
    recordHistory: state.recordHistory,
  };
}

export function createGame(tiles: readonly Tile[], stage: 1 | 2, recordHistory = true): GameState {
  return {
    stage,
    tiles: tiles.map((tile) => ({ ...tile, removed: false })),
    tray: [],
    holding: [],
    powers: {
      yank: stage === 2,
      undo: stage === 2,
      shuffle: stage === 2,
    },
    reviveAvailable: stage === 2,
    undoSnapshot: null,
    moves: 0,
    recordHistory,
  };
}

function emptyStep(state: GameState, error: StepError): StepResult {
  return { state, matched: [], presentationTray: state.tray, error };
}

export function pickTile(state: GameState, tileId: string): StepResult {
  const tile = state.tiles.find((entry) => entry.id === tileId);
  if (!tile || tile.removed) return emptyStep(state, 'missing');
  if (isBlocked(tile, state.tiles)) return emptyStep(state, 'blocked');

  const snapshot = state.recordHistory ? takeSnapshot(state) : null;
  const tiles = state.tiles.map((entry) => (entry.id === tileId ? { ...entry, removed: true } : entry));
  const item: TrayItem = { uid: nextUid(), type: tile.type, sourceId: tile.id };
  const placed = placeInTray(state.tray, item);
  const next: GameState = {
    ...state,
    tiles,
    tray: placed.cleared,
    undoSnapshot: snapshot,
    moves: state.moves + 1,
  };
  return {
    state: next,
    matched: placed.matched,
    presentationTray: placed.inserted,
    placed: item,
  };
}

export function returnHolding(state: GameState, itemUid: string): StepResult {
  const item = state.holding.find((entry) => entry.uid === itemUid);
  if (!item) return emptyStep(state, 'missing');
  const snapshot = state.recordHistory ? takeSnapshot(state) : null;
  const placed = placeInTray(state.tray, item);
  const next: GameState = {
    ...state,
    holding: state.holding.filter((entry) => entry.uid !== itemUid),
    tray: placed.cleared,
    undoSnapshot: snapshot,
    moves: state.moves + 1,
  };
  return {
    state: next,
    matched: placed.matched,
    presentationTray: placed.inserted,
    placed: item,
  };
}

export function yankThree(state: GameState): StepResult {
  if (!state.powers.yank) return emptyStep(state, 'used');
  if (state.tray.length === 0) return emptyStep(state, 'empty');
  const snapshot = state.recordHistory ? takeSnapshot(state) : null;
  const count = Math.min(3, state.tray.length);
  const moving = state.tray.slice(0, count);
  const next: GameState = {
    ...state,
    tray: state.tray.slice(count),
    holding: [...state.holding, ...moving],
    powers: { ...state.powers, yank: false },
    undoSnapshot: snapshot,
  };
  return { state: next, matched: [], presentationTray: next.tray };
}

export function undoMove(state: GameState): StepResult {
  if (!state.powers.undo) return emptyStep(state, 'used');
  if (!state.undoSnapshot) return emptyStep(state, 'empty');
  const restored = takeSnapshot(state.undoSnapshot);
  restored.powers = { ...restored.powers, undo: false };
  restored.recordHistory = state.recordHistory;
  return { state: restored, matched: [], presentationTray: restored.tray };
}

function scoreFreeTypes(tray: readonly TrayItem[], freeTypes: readonly number[]): number {
  const need = new Map<number, number>();
  for (const item of tray) need.set(item.type, (need.get(item.type) ?? 0) + 1);
  let score = 0;
  const seen = new Set<number>();
  for (const type of freeTypes) {
    if (seen.has(type)) continue;
    seen.add(type);
    const count = need.get(type) ?? 0;
    if (count >= 2) score += 5;
    else if (count === 1) score += 2;
  }
  return score;
}

export function shuffleBoard(state: GameState, rng: () => number = Math.random): StepResult {
  if (!state.powers.shuffle) return emptyStep(state, 'used');
  const indexes: number[] = [];
  state.tiles.forEach((tile, index) => {
    if (!tile.removed) indexes.push(index);
  });
  if (indexes.length < 2) return emptyStep(state, 'empty');

  const baseTypes = indexes.map((index) => state.tiles[index].type);
  const freeSlots = indexes.filter((index) => !isBlocked(state.tiles[index], state.tiles));
  let bestTypes = baseTypes.slice();
  let bestScore = -1;

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const types = baseTypes.slice();
    for (let i = types.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const swap = types[i];
      types[i] = types[j];
      types[j] = swap;
    }
    const typeAt = new Map<number, number>();
    indexes.forEach((tileIndex, key) => typeAt.set(tileIndex, types[key]));
    const score = scoreFreeTypes(state.tray, freeSlots.map((index) => typeAt.get(index) ?? 0)) + rng() * 0.01;
    if (score > bestScore) {
      bestScore = score;
      bestTypes = types;
    }
  }

  const snapshot = state.recordHistory ? takeSnapshot(state) : null;
  const tiles = cloneTiles(state.tiles);
  indexes.forEach((tileIndex, key) => {
    tiles[tileIndex] = { ...tiles[tileIndex], type: bestTypes[key] };
  });
  const next: GameState = {
    ...state,
    tiles,
    powers: { ...state.powers, shuffle: false },
    undoSnapshot: snapshot,
  };
  return { state: next, matched: [], presentationTray: next.tray };
}

/** Moves up to three tray tiles onto the holding shelf. The ad revive uses the same effect. */
export function revive(state: GameState): StepResult {
  if (!state.reviveAvailable) return emptyStep(state, 'used');
  if (state.tray.length === 0) return emptyStep(state, 'empty');
  const count = Math.min(3, state.tray.length);
  const moving = state.tray.slice(0, count);
  const next: GameState = {
    ...state,
    tray: state.tray.slice(count),
    holding: [...state.holding, ...moving],
    reviveAvailable: false,
    undoSnapshot: null,
  };
  return { state: next, matched: [], presentationTray: next.tray };
}
