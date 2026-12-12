import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, pickTile, placeInTray, type TrayItem } from '../src/game/logic.ts';
import { CLEAR_TOTAL_MS, visibleGhosts } from '../src/game/tray-clear.ts';
import { FLY_EASE, FLY_MS, clearDelayForFly, destinationSlot, flyMotion, visibleFlies, type TileFly } from '../src/game/tile-fly.ts';

function item(uid: string, type: number): TrayItem {
  return { uid, type, sourceId: uid };
}

function readPose(transform: string | undefined): { x: number; y: number; scale: number } {
  const match = transform?.match(/translate3d\(([-\d.]+)px, ([-\d.]+)px, 0\) scale\(([-\d.]+)\)/);
  assert.ok(match, transform);
  return { x: Number(match[1]), y: Number(match[2]), scale: Number(match[3]) };
}

function shadowOffset(filter: string | undefined): number {
  const match = filter?.match(/drop-shadow\(0 (-?\d+(?:\.\d+)?)px/);
  assert.ok(match, filter);
  return Number(match[1]);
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

  const dest = { left: 12, top: 400, width: 64, height: 64 };
  const motion = flyMotion(fly.from, dest);
  assert.equal(motion.duration, FLY_MS);
  assert.equal(motion.keyframes.length, 6);
  const poses = motion.keyframes.map((frame) => readPose(frame.transform));
  const offsets = motion.keyframes.map((frame) => frame.offset ?? 0);
  assert.deepEqual(offsets, [0, 0.15, 0.48, 0.74, 0.88, 1]);
  assert.equal(motion.keyframes[0]?.easing, FLY_EASE);
  assert.equal(poses[0]?.x, fly.from.left);
  assert.equal(poses[0]?.y, fly.from.top);
  assert.equal(poses[0]?.scale, 1);
  const lift = poses[1];
  assert.ok(lift);
  assert.ok(lift.scale >= 1.04 && lift.scale <= 1.08);
  assert.ok(lift.y < fly.from.top);
  const apex = poses[2];
  assert.ok(apex);
  const straightY = fly.from.top + (dest.top - fly.from.top) * 0.48;
  assert.ok(apex.y < straightY - 8, `arc should lift above the straight line, got ${apex.y} vs ${straightY}`);
  const bounce = poses[4];
  const landed = poses[5];
  assert.ok(bounce && landed);
  assert.ok(bounce.scale > landed.scale);
  assert.ok(bounce.scale < landed.scale * 1.06);
  assert.ok(bounce.y < dest.top);
  assert.equal(landed.x, dest.left);
  assert.equal(landed.y, dest.top);
  assert.equal(landed.scale, 1);
  const liftShadow = shadowOffset(motion.keyframes[1]?.filter);
  const settleShadow = shadowOffset(motion.keyframes[5]?.filter);
  assert.ok(liftShadow > settleShadow + 8);

  const shrunk = flyMotion(
    { left: 0, top: 0, width: 80, height: 80 },
    { left: 10, top: 20, width: 40, height: 40 },
  );
  const shrunkEnd = readPose(shrunk.keyframes.at(-1)?.transform);
  assert.equal(shrunkEnd.x, 10);
  assert.equal(shrunkEnd.y, 20);
  assert.equal(shrunkEnd.scale, 0.5);
  const shrunkBounce = readPose(shrunk.keyframes.at(-2)?.transform);
  assert.ok(shrunkBounce.scale > 0.5 && shrunkBounce.scale < 0.55);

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
