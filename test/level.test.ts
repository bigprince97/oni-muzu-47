import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, isBlocked, outcome, overlaps, pickTile, type StackId, type Tile } from '../src/game/logic.ts';
import { countTypes, generateStage1, generateStage2, generateStage2Proof } from '../src/game/level.ts';
import { formatJstDateLabel, jstDateString } from '../shared/jst.ts';

function stacksOverlap(tiles: readonly Tile[], a: StackId, b: StackId): boolean {
  const left = tiles.filter((tile) => tile.stack === a);
  const right = tiles.filter((tile) => tile.stack === b);
  for (const one of left) {
    for (const other of right) {
      if (overlaps(one, other)) return true;
    }
  }
  return false;
}

test('JST date rolls over at midnight Tokyo time', () => {
  assert.equal(jstDateString(new Date('2026-12-10T14:59:59.000Z')), '2026-12-10');
  assert.equal(jstDateString(new Date('2026-12-10T15:00:00.000Z')), '2026-12-11');
  assert.equal(formatJstDateLabel('2026-12-11'), '12月11日（金）');
});

test('stage 1 is a short tutorial with six triples and a covered lesson', () => {
  const tiles = generateStage1();
  assert.equal(tiles.length, 18);
  const counts = countTypes(tiles);
  assert.equal(counts.size, 6);
  for (const count of counts.values()) assert.equal(count, 3);
  const free = tiles.filter((tile) => !isBlocked(tile, tiles));
  const blocked = tiles.length - free.length;
  assert.ok(blocked > 0 && blocked < 8);
  assert.equal(free.filter((tile) => tile.type === 0).length, 3);

  let state = createGame(tiles, 1, false);
  for (let guard = 0; guard < 40 && outcome(state) === 'playing'; guard += 1) {
    const open = state.tiles.filter((tile) => !tile.removed && !isBlocked(tile, state.tiles));
    const counts = new Map<number, number>();
    for (const item of state.tray) counts.set(item.type, (counts.get(item.type) ?? 0) + 1);
    const completers = open.filter((tile) => (counts.get(tile.type) ?? 0) >= 2);
    const triple = [...new Set(open.map((tile) => tile.type))].find(
      (type) => open.filter((tile) => tile.type === type).length + (counts.get(type) ?? 0) >= 3,
    );
    const choice = completers[0] ?? open.find((tile) => tile.type === triple) ?? open[0];
    state = pickTile(state, choice.id).state;
  }
  assert.equal(outcome(state), 'win');
});

test('stage 2 daily board is deterministic, solvable, and not a free win', { timeout: 30_000 }, () => {
  const first = generateStage2Proof('2026-12-11');
  const again = generateStage2('2026-12-11');
  const other = generateStage2Proof('2026-04-01');

  assert.equal(first.tiles.length, 120);
  assert.equal(first.tiles.length % 3, 0);
  const counts = countTypes(first.tiles);
  assert.equal(counts.size, 16);
  for (const count of counts.values()) {
    assert.equal(count % 3, 0);
    assert.ok(count >= 3);
  }

  const signature = (tiles: readonly Tile[]) => tiles.map((tile) => `${tile.id}:${tile.type}`).join(',');
  assert.equal(signature(first.tiles), signature(again));
  assert.notEqual(signature(first.tiles), signature(other.tiles));

  for (const proof of [first, other]) {
    assert.ok(proof.greedyWins <= Math.ceil(proof.greedyTrials * 0.5), JSON.stringify({
      date: proof.date,
      pressure: proof.pressure,
      attempt: proof.attempt,
      greedyWins: proof.greedyWins,
      trials: proof.greedyTrials,
      peakTray: proof.peakTray,
    }));
    for (const pair of [
      ['left', 'center'],
      ['right', 'center'],
      ['bottomL', 'center'],
      ['bottomR', 'center'],
      ['left', 'right'],
      ['bottomL', 'bottomR'],
    ] as const) {
      assert.equal(stacksOverlap(proof.tiles, pair[0], pair[1]), false, pair.join('-'));
    }
    for (const stack of ['left', 'right', 'bottomL', 'bottomR'] as const) {
      const pile = proof.tiles.filter((tile) => tile.stack === stack);
      const free = pile.filter((tile) => !isBlocked(tile, proof.tiles));
      assert.equal(free.length, 1, stack);
      assert.equal(free[0].z, Math.max(...pile.map((tile) => tile.z)));
    }
  }

  console.log('stage2', {
    today: { pressure: first.pressure, attempt: first.attempt, greedy: `${first.greedyWins}/${first.greedyTrials}`, peak: first.peakTray },
    spring: { pressure: other.pressure, attempt: other.attempt, greedy: `${other.greedyWins}/${other.greedyTrials}`, peak: other.peakTray },
  });
});
