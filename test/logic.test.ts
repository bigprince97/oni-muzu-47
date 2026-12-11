import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createGame,
  isBlocked,
  outcome,
  placeInTray,
  pickTile,
  revive,
  shuffleBoard,
  tilesRemaining,
  undoMove,
  yankThree,
  type TrayItem,
} from '../src/game/logic.ts';
import { generateStage1 } from '../src/game/level.ts';

function item(uid: string, type: number): TrayItem {
  return { uid, type, sourceId: uid };
}

test('matching tiles insert beside their pair and clear exactly three', () => {
  const first = placeInTray([], item('a', 1));
  const second = placeInTray(first.cleared, item('b', 2));
  const third = placeInTray(second.cleared, item('c', 1));
  assert.deepEqual(third.cleared.map((entry) => entry.type), [1, 1, 2]);
  const fourth = placeInTray(third.cleared, item('d', 1));
  assert.equal(fourth.matched.length, 3);
  assert.deepEqual(fourth.cleared.map((entry) => entry.type), [2]);
  assert.deepEqual(fourth.inserted.map((entry) => entry.type), [1, 1, 1, 2]);
});

test('seven unmatched tiles is a loss, the seventh match is not', () => {
  const tiles = Array.from({ length: 8 }, (_, index) => ({
    id: `t${index}`,
    type: index < 7 ? index : 0,
    x: index * 3,
    y: 0,
    z: 0,
    stack: 'center' as const,
    removed: false,
  }));
  let state = createGame(tiles, 2, false);
  for (let index = 0; index < 7; index += 1) state = pickTile(state, `t${index}`).state;
  assert.equal(outcome(state), 'lose');
  assert.equal(state.tray.length, 7);

  const matchers = [0, 1, 2, 3, 4, 0, 0, 8].map((type, index) => ({
    id: `m${index}`,
    type,
    x: index * 3,
    y: 0,
    z: 0,
    stack: 'center' as const,
    removed: false,
  }));
  let matching = createGame(matchers, 2, false);
  for (const tile of matchers.slice(0, 7)) matching = pickTile(matching, tile.id).state;
  assert.equal(outcome(matching), 'playing');
  assert.deepEqual(matching.tray.map((entry) => entry.type), [1, 2, 3, 4]);
  assert.equal(matching.tiles.some((tile) => !tile.removed), true);
});

test('rapid consecutive picks clear a triple before the next tile can overflow the tray', () => {
  const order = [0, 1, 2, 3, 4, 0, 0, 5, 9];
  const tiles = order.map((type, index) => ({
    id: `r${index}`,
    type,
    x: index * 3,
    y: 0,
    z: 0,
    stack: 'center' as const,
    removed: false,
  }));
  let state = createGame(tiles, 2, false);
  const steps = [];
  for (let index = 0; index < 8; index += 1) {
    const step = pickTile(state, `r${index}`);
    assert.equal(step.error, undefined);
    steps.push(step);
    state = step.state;
  }
  assert.equal(steps[6]?.matched.length, 3);
  assert.deepEqual(steps[6]?.state.tray.map((entry) => entry.type), [1, 2, 3, 4]);
  assert.equal(outcome(steps[6]?.state ?? state), 'playing');
  assert.deepEqual(state.tray.map((entry) => entry.type), [1, 2, 3, 4, 5]);
  assert.equal(outcome(state), 'playing');
  assert.equal(state.tiles.filter((tile) => !tile.removed).length, 1);
});

test('yank, undo, shuffle and revive keep the multiset valid', () => {
  const tiles = generateStage1();
  let state = createGame(tiles, 2);
  const free = state.tiles.filter((tile) => !isBlocked(tile, state.tiles));
  state = pickTile(state, free[0].id).state;
  state = pickTile(state, free[1].id).state;
  state = pickTile(state, free[2].id).state;
  assert.ok(state.tray.length >= 1);

  const yanked = yankThree(state);
  assert.equal(yanked.error, undefined);
  assert.equal(yanked.state.powers.yank, false);
  assert.ok(yanked.state.holding.length >= 1);
  assert.ok(yanked.state.holding.length <= 3);

  const undone = undoMove(yanked.state);
  assert.equal(undone.state.powers.undo, false);
  assert.equal(undone.state.powers.yank, true);
  assert.equal(undone.state.holding.length, 0);
  assert.equal(undone.state.tray.length, state.tray.length);

  const fresh = createGame(tiles, 2);
  const shuffled = shuffleBoard(fresh, () => 0.3);
  assert.equal(shuffled.state.powers.shuffle, false);
  const before = new Map<number, number>();
  const after = new Map<number, number>();
  for (const tile of fresh.tiles) before.set(tile.type, (before.get(tile.type) ?? 0) + 1);
  for (const tile of shuffled.state.tiles) after.set(tile.type, (after.get(tile.type) ?? 0) + 1);
  assert.deepEqual([...before.entries()].sort(), [...after.entries()].sort());

  const returned = undoMove(shuffled.state);
  assert.equal(returned.state.powers.shuffle, true);
  assert.equal(returned.state.powers.undo, false);

  const full = {
    ...createGame([], 2),
    tray: Array.from({ length: 7 }, (_, index) => item(`h${index}`, index)),
    tiles: [],
  };
  assert.equal(outcome(full), 'lose');
  const saved = revive(full);
  assert.equal(saved.state.tray.length, 4);
  assert.equal(saved.state.holding.length, 3);
  assert.equal(saved.state.reviveAvailable, false);
  assert.equal(revive(saved.state).error, 'used');
  assert.equal(tilesRemaining(saved.state), 7);
});
