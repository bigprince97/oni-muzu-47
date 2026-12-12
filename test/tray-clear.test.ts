import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, pickTile } from '../src/game/logic.ts';
import {
  CLEAR_FADE_MS,
  CLEAR_HOLD_MS,
  CLEAR_TOTAL_MS,
  arrangeTray,
  ghostsForMatch,
  visibleGhosts,
  type TrayGhost,
} from '../src/game/tray-clear.ts';

test('a triple drops out of the logical tray immediately and ghosts last 380ms', () => {
  const tiles = [0, 0, 0].map((type, index) => ({
    id: `t${index}`,
    type,
    x: index * 3,
    y: 0,
    z: 0,
    stack: 'center' as const,
    removed: false,
  }));
  let state = createGame(tiles, 1, false);
  state = pickTile(state, 't0').state;
  state = pickTile(state, 't1').state;
  assert.equal(state.tray.length, 2);
  const before = state.tray.length;
  const step = pickTile(state, 't2');
  assert.equal(step.matched.length, 3);
  assert.equal(step.state.tray.length, before - 2);
  assert.equal(step.state.tray.length, 0);

  const now = 1_000;
  const previous = new Map([
    [step.presentationTray[0].uid, 0],
    [step.presentationTray[1].uid, 1],
  ]);
  const ghosts = ghostsForMatch(step.presentationTray, step.matched, [], previous, now);
  assert.equal(CLEAR_HOLD_MS, 120);
  assert.equal(CLEAR_FADE_MS, 260);
  assert.equal(CLEAR_TOTAL_MS, 380);
  assert.equal(ghosts.length, 3);
  assert.deepEqual(ghosts.map((ghost) => ghost.slot).sort(), [0, 1, 2]);
  assert.equal(visibleGhosts(ghosts, now + CLEAR_HOLD_MS).length, 3);
  assert.equal(visibleGhosts(ghosts, now + CLEAR_TOTAL_MS - 1).length, 3);
  assert.equal(visibleGhosts(ghosts, now + CLEAR_TOTAL_MS).length, 0);

  const survivor = arrangeTray(step.state.tray, ghosts, now + 100, previous);
  for (const ghost of ghosts) assert.equal(survivor.slotOf.has(ghost.uid), false);
});

test('tiles picked during a clear stay off the ghost slots, and a second triple keeps its own ghosts', () => {
  const now = 5_000;
  const first: TrayGhost[] = [
    { uid: 'b1', type: 1, slot: 1, startedAt: now },
    { uid: 'b2', type: 1, slot: 2, startedAt: now },
    { uid: 'b3', type: 1, slot: 3, startedAt: now },
  ];
  const items = [
    { uid: 'a', type: 0, sourceId: 'a' },
    { uid: 'c', type: 2, sourceId: 'c' },
    { uid: 'd', type: 3, sourceId: 'd' },
  ];
  const previous = new Map([
    ['a', 0],
    ['c', 4],
  ]);
  const laid = arrangeTray(items, first, now + 80, previous);
  assert.equal(laid.slotOf.get('a'), 0);
  assert.equal(laid.slotOf.get('c'), 4);
  assert.equal(laid.slotOf.get('d'), 5);
  for (const slot of laid.slotOf.values()) assert.equal(laid.reserved.has(slot), false);
  assert.equal(laid.raised.size, 0);

  const presentation = [...items, { uid: 'd2', type: 3, sourceId: 'd2' }, { uid: 'd3', type: 3, sourceId: 'd3' }];
  const matched = presentation.filter((item) => item.type === 3);
  const second = ghostsForMatch(presentation, matched, first, laid.slotOf, now + 200);
  assert.equal(second.length, 3);
  const still = visibleGhosts([...first, ...second], now + 200);
  assert.equal(still.length, 6);
  assert.equal(visibleGhosts(first, now + CLEAR_TOTAL_MS).length, 0);
  assert.equal(visibleGhosts(second, now + 200 + CLEAR_TOTAL_MS - 1).length, 3);
});
