import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, pickTile, placeInTray, type TrayItem } from '../src/game/logic.ts';
import { CLEAR_TOTAL_MS, visibleGhosts } from '../src/game/tray-clear.ts';
import { FLY_EASE, FLY_MS, clearDelayForFly, destinationSlot, flyMotion, visibleFlies, type TileFly } from '../src/game/tile-fly.ts';

function item(uid: string, type: number): TrayItem {
  return { uid, type, sourceId: uid };
}

test('a pick updates the tray immediately and the fly is removed after 400ms', () => {
  const tiles = [1, 2, 1].map((type, index) => ({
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
  assert.equal(state.tray.length, 1);
  state = pickTile(state, 't1').state;
  assert.equal(state.tray.length, 2);
  const step = pickTile(state, 't2');
  assert.equal(step.state.tray.length, 3);
  assert.ok(step.placed);
  const now = 5_000;
  const slot = destinationSlot(step.presentationTray, step.placed.uid, [], new Map([
    [step.presentationTray[0].uid, 0],
    [step.presentationTray[1].uid, 1],
  ]), now);
  assert.equal(slot, 1, 'the third card inserts beside its pair, not at the end');

  const fly: TileFly = {
    id: step.placed.uid,
    uid: step.placed.uid,
    type: step.placed.type,
    from: { left: 40, top: 80, width: 64, height: 64 },
    slot,
    holdId: null,
    startedAt: now,
  };
  assert.equal(FLY_MS, 400);
  assert.ok(FLY_MS >= 380 && FLY_MS <= 420);
  assert.equal(visibleFlies([fly], now).length, 1);
  assert.equal(visibleFlies([fly], now + FLY_MS - 1).length, 1);
  assert.equal(visibleFlies([fly], now + FLY_MS).length, 0);
  assert.equal(clearDelayForFly(true), FLY_MS);
  assert.equal(clearDelayForFly(false), 0);

  const motion = flyMotion(fly.from, { left: 12, top: 400, width: 64, height: 64 });
  assert.equal(motion.duration, FLY_MS);
  assert.equal(motion.keyframes.length, 5);
  assert.equal(motion.keyframes[0]?.transform, 'translate3d(40px, 80px, 0) scale(1)');
  // Lift: grows around its centre and rises before it travels.
  assert.equal(motion.keyframes[1]?.transform, 'translate3d(37.44px, 69.76px, 0) scale(1.08)');
  assert.equal(motion.keyframes[1]?.easing, FLY_EASE);
  // Landing: overshoot, undershoot, then the exact slot.
  assert.equal(motion.keyframes[2]?.transform, 'translate3d(9.76px, 397.76px, 0) scale(1.07)');
  assert.equal(motion.keyframes[3]?.transform, 'translate3d(12.96px, 400.96px, 0) scale(0.97)');
  assert.equal(motion.keyframes[4]?.transform, 'translate3d(12px, 400px, 0) scale(1)');

  const ghosts = step.presentationTray.map((entry, index) => ({
    uid: entry.uid,
    type: entry.type,
    slot: index,
    startedAt: now + FLY_MS,
  }));
  assert.equal(visibleGhosts(ghosts, now + FLY_MS).length, 3);
  assert.equal(visibleGhosts(ghosts, now + FLY_MS + CLEAR_TOTAL_MS - 1).length, 3);
  assert.equal(visibleGhosts(ghosts, now + FLY_MS + CLEAR_TOTAL_MS).length, 0);
});

test('placeInTray still clears a finished triple before the fly would land', () => {
  const first = placeInTray([], item('a', 1));
  const second = placeInTray(first.cleared, item('b', 1));
  const third = placeInTray(second.cleared, item('c', 1));
  assert.equal(third.matched.length, 3);
  assert.equal(third.cleared.length, 0);
  assert.equal(destinationSlot(third.inserted, 'c', [], new Map([['a', 0], ['b', 1]]), 0), 2);
});
