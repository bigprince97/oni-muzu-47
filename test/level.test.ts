import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, isBlocked, outcome, overlaps, pickTile, type StackId, type Tile } from '../src/game/logic.ts';
import { countTypes, generateStage1, generateStage2, generateStage2Proof, isMercyDay } from '../src/game/level.ts';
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

test('stage 1 is a short tutorial with three types and a covered lesson', () => {
  const tiles = generateStage1();
  assert.equal(tiles.length, 9);
  const counts = countTypes(tiles);
  assert.equal(counts.size, 3);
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

test('stage 2 is a solvable sheep curve, hell today and mercy every seventh day', { timeout: 60_000 }, () => {
  assert.equal(isMercyDay('2026-12-11'), false);
  assert.equal(isMercyDay('2026-12-14'), true);

  const hell = generateStage2Proof('2026-12-11');
  const again = generateStage2('2026-12-11');
  const mercy = generateStage2Proof('2026-12-14');

  assert.equal(hell.mercy, false);
  assert.ok(hell.tileCount >= 240 && hell.tileCount <= 270);
  assert.equal(hell.tileCount % 3, 0);
  assert.equal(hell.typeCount, 16);
  assert.ok(hell.layers >= 8 && hell.layers <= 12);
  const hellCounts = countTypes(hell.tiles);
  assert.equal(hellCounts.size, 16);
  for (const count of hellCounts.values()) {
    assert.equal(count % 3, 0);
    assert.ok(count >= 3);
  }
  assert.ok(hell.greedyWins / hell.greedyTrials < 0.01);
  const hellStrategy = hell.strategyWins / hell.strategyTrials;
  assert.ok(hellStrategy >= 0.05 && hellStrategy <= 0.12, `${hell.strategyWins}/${hell.strategyTrials}`);

  assert.equal(mercy.mercy, true);
  assert.ok(mercy.typeCount >= 11 && mercy.typeCount <= 12);
  assert.ok(mercy.layers < hell.layers);
  assert.equal(mercy.tileCount % 3, 0);
  for (const count of countTypes(mercy.tiles).values()) assert.equal(count % 3, 0);
  const mercyStrategy = mercy.strategyWins / mercy.strategyTrials;
  assert.ok(mercyStrategy >= 0.25 && mercyStrategy <= 0.4, `${mercy.strategyWins}/${mercy.strategyTrials}`);

  const signature = (tiles: readonly Tile[]) => tiles.map((tile) => `${tile.id}:${tile.type}`).join(',');
  assert.equal(signature(hell.tiles), signature(again));
  assert.notEqual(signature(hell.tiles), signature(mercy.tiles));

  let state = createGame(hell.tiles, 2, false);
  for (const id of hell.solution) {
    const step = pickTile(state, id);
    assert.equal(step.error, undefined, id);
    state = step.state;
  }
  assert.equal(outcome(state), 'win');

  for (const proof of [hell, mercy]) {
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
      assert.ok(pile.length >= 9, stack);
    }
  }
});
