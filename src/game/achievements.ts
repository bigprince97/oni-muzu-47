import type { PlayerStatsCore } from '../../shared/player-stats.ts';

export type LocalProgress = {
  tilesCleared: number;
  noReviveClear: boolean;
};

export type Achievement = {
  id: string;
  name: string;
  detail: string;
  unlocked: boolean;
};

const TILES_KEY = 'om47_tiles_cleared';
const NO_REVIVE_KEY = 'om47_no_revive_clear';

export function readLocalProgress(storage: Pick<Storage, 'getItem'> = localStorage): LocalProgress {
  const tiles = Number(storage.getItem(TILES_KEY) ?? '0');
  return {
    tilesCleared: Number.isFinite(tiles) ? tiles : 0,
    noReviveClear: storage.getItem(NO_REVIVE_KEY) === '1',
  };
}

export function addTilesCleared(count: number, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): number {
  const next = readLocalProgress(storage).tilesCleared + count;
  storage.setItem(TILES_KEY, String(next));
  return next;
}

export function markNoReviveClear(storage: Pick<Storage, 'setItem'> = localStorage): void {
  storage.setItem(NO_REVIVE_KEY, '1');
}

export function buildAchievements(stats: PlayerStatsCore, local: LocalProgress): Achievement[] {
  const speed = stats.bestClearMs != null && stats.bestClearMs <= 180_000;
  return [
    { id: 'first', name: '初挑戦', detail: '第2ステージに1回挑戦', unlocked: stats.totalAttempts >= 1 },
    { id: 'first-clear', name: '鬼ムズ初突破', detail: '第2ステージを1回クリア', unlocked: stats.totalClears >= 1 },
    {
      id: 'streak',
      name: '3日連続クリア',
      detail: '別の日に3日連続でクリア',
      unlocked: stats.maxStreakDays >= 3 || stats.currentStreakDays >= 3,
    },
    { id: 'speed', name: 'スピードスター', detail: '3分以内にクリア', unlocked: speed },
    { id: 'grit', name: '不屈の魂', detail: '通算10回挑戦', unlocked: stats.totalAttempts >= 10 },
    { id: 'clean', name: '無傷の達人', detail: '復活なしでクリア', unlocked: local.noReviveClear },
    { id: 'food', name: '美食コレクター', detail: '累計500枚消去', unlocked: local.tilesCleared >= 500 },
    { id: 'ace', name: '県代表のエース', detail: '通算5回クリア', unlocked: stats.totalClears >= 5 },
  ];
}
