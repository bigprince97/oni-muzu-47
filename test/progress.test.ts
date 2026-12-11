import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { buildAchievements } from '../src/game/achievements.ts';
import { STAGE2_SAVE_VERSION, clearStage2Save, readStage2Save, writeStage2Save, type SaveStorage, type Stage2Save } from '../src/game/checkpoint.ts';
import { createGame } from '../src/game/logic.ts';
import { Store } from '../server/store.ts';
import { computePlayerStats, streakDays } from '../shared/player-stats.ts';
import { formatTransferCode, normalizeTransferCode } from '../shared/transfer.ts';

test('clear streaks count consecutive JST days and stop after a gap', () => {
  assert.deepEqual(streakDays(['2026-12-09', '2026-12-10', '2026-12-11'], '2026-12-11'), { current: 3, max: 3 });
  assert.deepEqual(streakDays(['2026-12-01', '2026-12-02', '2026-12-04'], '2026-12-11'), { current: 0, max: 2 });
  assert.deepEqual(streakDays(['2026-12-10'], '2026-12-11'), { current: 1, max: 1 });
  const stats = computePlayerStats(
    [
      { jstDate: '2026-12-10', cleared: 1, elapsedMs: 200_000 },
      { jstDate: '2026-12-11', cleared: 1, elapsedMs: 90_000 },
      { jstDate: '2026-12-11', cleared: 0, elapsedMs: null },
    ],
    '2026-12-11',
  );
  assert.equal(stats.totalAttempts, 3);
  assert.equal(stats.totalClears, 2);
  assert.equal(stats.bestClearMs, 90_000);
  assert.equal(stats.currentStreakDays, 2);
  assert.equal(stats.todayAttempts, 2);
  assert.equal(stats.todayCleared, true);
});

test('transfer code ignores case and hyphens, and sqlite restore returns the same profile', () => {
  assert.equal(normalizeTransferCode(' abcd-1234 '), 'ABCD1234');
  assert.equal(normalizeTransferCode('short'), null);
  assert.equal(formatTransferCode('ABCD1234'), 'ABCD-1234');

  const dir = mkdtempSync(path.join(tmpdir(), 'om47-code-'));
  try {
    const store = new Store(path.join(dir, 'board.sqlite'));
    const now = new Date('2026-12-11T12:00:00+09:00');
    store.record({
      playerId: 'player-kyoto-01',
      prefectureId: 'kyoto',
      runId: 'run-kyoto-0001',
      event: 'start',
      now,
    });
    store.record({
      playerId: 'player-kyoto-01',
      prefectureId: 'kyoto',
      runId: 'run-kyoto-0001',
      event: 'clear',
      remaining: 0,
      elapsedMs: 80_000,
      now,
    });
    const profile = store.playerStats('player-kyoto-01', now);
    assert.equal(profile.totalClears, 1);
    assert.equal(profile.bestClearMs, 80_000);
    assert.equal(profile.prefectureId, 'kyoto');
    assert.match(profile.transferCode, /^[A-Z0-9]{8}$/);
    const again = store.playerStats('player-kyoto-01', now);
    assert.equal(again.transferCode, profile.transferCode);
    const restored = store.restoreTransfer(` ${formatTransferCode(profile.transferCode).toLowerCase()} `, now);
    assert.equal(restored?.playerId, 'player-kyoto-01');
    assert.equal(restored?.todayCleared, true);
    assert.equal(store.restoreTransfer('ZZZZZZZZ', now), null);
    store.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('stage 2 checkpoint restores today and drops a stale date', () => {
  const memory = new Map<string, string>();
  const storage: SaveStorage = {
    getItem: (key) => memory.get(key) ?? null,
    setItem: (key, value) => {
      memory.set(key, value);
    },
    removeItem: (key) => {
      memory.delete(key);
    },
  };
  const game = createGame(
    [{ id: 't1', type: 0, x: 0, y: 0, z: 0, stack: 'center', removed: false }],
    2,
  );
  const save: Stage2Save = {
    version: STAGE2_SAVE_VERSION,
    date: '2026-12-11',
    runId: 'run-saved-0001',
    tiles: game.tiles,
    tray: game.tray,
    holding: game.holding,
    powers: game.powers,
    reviveAvailable: true,
    moves: 4,
    elapsedMs: 12_000,
  };
  writeStage2Save(storage, save, '2026-12-11');
  const loaded = readStage2Save(storage, '2026-12-11');
  assert.equal(loaded?.runId, 'run-saved-0001');
  assert.equal(loaded?.moves, 4);
  assert.equal(loaded?.tiles.length, 1);
  storage.setItem('om47_stage2_save', JSON.stringify({ ...save, version: 1 }));
  assert.equal(readStage2Save(storage, '2026-12-11'), null);
  writeStage2Save(storage, save, '2026-12-11');
  assert.equal(readStage2Save(storage, '2026-12-12'), null);
  writeStage2Save(storage, { ...save, date: '2026-12-11' }, '2026-12-12');
  assert.equal(readStage2Save(storage, '2026-12-11'), null);
  clearStage2Save(storage);
  const badges = buildAchievements(
    {
      totalAttempts: 10,
      totalClears: 5,
      clearRate: 0.5,
      bestClearMs: 60_000,
      currentStreakDays: 3,
      maxStreakDays: 3,
      todayAttempts: 1,
      todayCleared: true,
    },
    { tilesCleared: 500, noReviveClear: true },
  );
  assert.equal(badges.filter((badge) => badge.unlocked).length, 8);
});
