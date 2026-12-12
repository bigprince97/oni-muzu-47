import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { BLIND_STACK_DOM_DEPTH, stackRemaining, visibleBoardTiles } from '../src/game/board-view.ts';
import { createGame, isBlocked, pickTile, type StackId } from '../src/game/logic.ts';
import { generateStage2 } from '../src/game/level.ts';

const BLINDS: StackId[] = ['left', 'right', 'bottomL', 'bottomR'];

test('blind-stack culling keeps the playable top and hides the count badge', { timeout: 60_000 }, () => {
  const tiles = generateStage2('2026-12-11');
  const visible = visibleBoardTiles(tiles);
  let hidden = 0;
  for (const stack of BLINDS) {
    const remaining = tiles.filter((tile) => tile.stack === stack && !tile.removed);
    const shown = visible.filter((tile) => tile.stack === stack);
    assert.ok(remaining.length > BLIND_STACK_DOM_DEPTH, stack);
    assert.equal(shown.length, BLIND_STACK_DOM_DEPTH, stack);
    assert.equal(stackRemaining(tiles, stack), remaining.length);
    const top = remaining.reduce((best, tile) => (tile.z > best.z ? tile : best));
    const under = remaining.filter((tile) => tile.id !== top.id).reduce((best, tile) => (tile.z > best.z ? tile : best));
    assert.ok(shown.some((tile) => tile.id === top.id));
    assert.ok(shown.some((tile) => tile.id === under.id));
    assert.equal(isBlocked(top, tiles), false);
    hidden += remaining.length - shown.length;
  }
  assert.ok(hidden >= 60);
  const center = tiles.filter((tile) => tile.stack === 'center' && !tile.removed);
  assert.equal(visible.filter((tile) => tile.stack === 'center').length, center.length);

  let state = createGame(tiles, 2, false);
  const leftShown = visible.filter((tile) => tile.stack === 'left');
  const leftTop = leftShown.reduce((best, tile) => (tile.z > best.z ? tile : best));
  const before = stackRemaining(state.tiles, 'left');
  const step = pickTile(state, leftTop.id);
  assert.equal(step.error, undefined);
  state = step.state;
  assert.equal(stackRemaining(state.tiles, 'left'), before - 1);
  const nextVisible = visibleBoardTiles(state.tiles);
  const nextTop = state.tiles
    .filter((tile) => tile.stack === 'left' && !tile.removed)
    .reduce((best, tile) => (tile.z > best.z ? tile : best));
  assert.equal(isBlocked(nextTop, state.tiles), false);
  assert.ok(nextVisible.some((tile) => tile.id === nextTop.id));
  assert.equal(nextVisible.filter((tile) => tile.stack === 'left').length, BLIND_STACK_DOM_DEPTH);

  const board = readFileSync(new URL('../src/components/Board.tsx', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.equal(board.includes('stack-badge'), false);
  assert.match(board, /data-depth=\{depth\}/);
  assert.match(board, /stack-under/);
  assert.equal(css.includes('.stack-badge'), false);
});
