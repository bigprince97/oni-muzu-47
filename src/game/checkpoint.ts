import type { Powers, Tile, TrayItem } from './logic.ts';

export const STAGE2_SAVE_KEY = 'om47_stage2_save';
export const STAGE2_SAVE_VERSION = 2;

export type Stage2Save = {
  version: number;
  date: string;
  runId: string;
  tiles: Tile[];
  tray: TrayItem[];
  holding: TrayItem[];
  powers: Powers;
  reviveAvailable: boolean;
  moves: number;
  elapsedMs: number;
};

export type SaveStorage = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
};

function isSave(value: unknown): value is Stage2Save {
  if (!value || typeof value !== 'object') return false;
  const save = value as Stage2Save;
  return (
    save.version === STAGE2_SAVE_VERSION &&
    typeof save.date === 'string' &&
    typeof save.runId === 'string' &&
    Array.isArray(save.tiles) &&
    Array.isArray(save.tray) &&
    Array.isArray(save.holding) &&
    typeof save.moves === 'number' &&
    typeof save.elapsedMs === 'number' &&
    typeof save.reviveAvailable === 'boolean' &&
    !!save.powers
  );
}

export function writeStage2Save(storage: SaveStorage, save: Stage2Save, today: string): void {
  if (save.date !== today) {
    storage.removeItem(STAGE2_SAVE_KEY);
    return;
  }
  storage.setItem(STAGE2_SAVE_KEY, JSON.stringify({ ...save, version: STAGE2_SAVE_VERSION }));
}

export function readStage2Save(storage: SaveStorage, today: string): Stage2Save | null {
  const raw = storage.getItem(STAGE2_SAVE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!isSave(parsed) || parsed.date !== today || parsed.tiles.length === 0) {
      storage.removeItem(STAGE2_SAVE_KEY);
      return null;
    }
    return parsed;
  } catch {
    storage.removeItem(STAGE2_SAVE_KEY);
    return null;
  }
}

export function clearStage2Save(storage: SaveStorage): void {
  storage.removeItem(STAGE2_SAVE_KEY);
}
