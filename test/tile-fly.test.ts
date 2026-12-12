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

function visualCenter(
  pose: { x: number; y: number; scale: number },
  width: number,
  height: number,
): { x: number; y: number } {
  return { x: pose.x + (width * pose.scale) / 2, y: pose.y + (height * pose.scale) / 2 };
}

/** Distance from the straight center-to-center line. Sideways arcs show up here. */
function lineDistance(
  point: { x: number; y: number },
  from: { x: number; y: number },
  dest: { x: number; y: number },
): number {
  const dx = dest.x - from.x;
  const dy = dest.y - from.y;
  const length = Math.hypot(dx, dy);
  if (length < 1e-6) return Math.hypot(point.x - from.x, point.y - from.y);
  return Math.abs((point.x - from.x) * dy - (point.y - from.y) * dx) / length;
}

function assertStraightFlight(
  from: { left: number; top: number; width: number; height: number },
  dest: { left: number; top: number; width: number; height: number },
): void {
  const motion = flyMotion(from, dest);
  const destScale = dest.width / from.width;
  assert.equal(motion.duration, FLY_MS);
  assert.equal(motion.keyframes[0]?.easing, FLY_EASE);
  const poses = motion.keyframes.map((frame) => readPose(frame.transform));
  const offsets = motion.keyframes.map((frame) => frame.offset ?? 0);
  assert.deepEqual(offsets, [0, 0.15, 0.42, 0.7, 0.88, 1]);
  const centers = poses.map((pose) => visualCenter(pose, from.width, from.height));
  const fromCenter = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
  const destCenter = { x: dest.left + dest.width / 2, y: dest.top + dest.height / 2 };

  assert.equal(poses[0]?.x, from.left);
  assert.equal(poses[0]?.y, from.top);
  assert.equal(poses[0]?.scale, 1);
  assert.ok(Math.abs((centers[0]?.x ?? 0) - fromCenter.x) < 0.05);
  assert.ok(Math.abs((centers[0]?.y ?? 0) - fromCenter.y) < 0.05);

  const lift = poses[1];
  const liftCenter = centers[1];
  assert.ok(lift && liftCenter);
  assert.equal(lift.scale, 1.08);
  assert.ok(Math.abs(lift.x - (from.left - (from.width * (lift.scale - 1)) / 2)) < 0.05);
  assert.ok(Math.abs(lift.y - (from.top - (from.height * (lift.scale - 1)) / 2 - 5)) < 0.05);
  assert.ok(Math.abs(liftCenter.x - fromCenter.x) < 0.05, `lift drifted sideways to ${liftCenter.x}`);
  assert.ok(liftCenter.y <= fromCenter.y - 4 && liftCenter.y >= fromCenter.y - 6);

  for (const index of [2, 3, 4, 5]) {
    const center = centers[index];
    assert.ok(center);
    const gap = lineDistance(center, fromCenter, destCenter);
    assert.ok(gap < 0.75, `keyframe ${index} left the straight line by ${gap}px`);
  }

  const bounce = poses[4];
  const bounceCenter = centers[4];
  assert.ok(bounce && bounceCenter);
  assert.ok(Math.abs(bounce.scale - destScale * 1.06) < 0.002);
  assert.ok(Math.abs(bounceCenter.x - destCenter.x) < 0.05);
  assert.ok(Math.abs(bounceCenter.y - destCenter.y) < 0.05);

  const landed = poses[5];
  assert.ok(landed);
  assert.equal(landed.x, dest.left);
  assert.equal(landed.y, dest.top);
  assert.equal(landed.scale, Math.round(destScale * 1000) / 1000);
  assert.equal(motion.keyframes.at(-1)?.filter, 'drop-shadow(0 2px 2px rgba(48, 22, 8, 0.22))');
  const liftShadow = shadowOffset(motion.keyframes[1]?.filter);
  const settleShadow = shadowOffset(motion.keyframes[5]?.filter);
  assert.ok(liftShadow > settleShadow + 8);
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
  assertStraightFlight(fly.from, dest);

  const shrunkFrom = { left: 0, top: 0, width: 80, height: 80 };
  const shrunkDest = { left: 10, top: 20, width: 40, height: 40 };
  assertStraightFlight(shrunkFrom, shrunkDest);
  const shrunk = flyMotion(shrunkFrom, shrunkDest);
  const shrunkEnd = readPose(shrunk.keyframes.at(-1)?.transform);
  assert.equal(shrunkEnd.x, 10);
  assert.equal(shrunkEnd.y, 20);
  assert.equal(shrunkEnd.scale, 0.5);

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

test('a vertical drop does not arc sideways when dx changes sign', () => {
  assertStraightFlight(
    { left: 100, top: 30, width: 80, height: 80 },
    { left: 120, top: 360, width: 40, height: 40 },
  );
  assertStraightFlight(
    { left: 180, top: 24, width: 60, height: 60 },
    { left: 20, top: 340, width: 60, height: 60 },
  );
});

test('placeInTray still clears a finished triple before the fly would land', () => {
  const first = placeInTray([], item('a', 1));
  const second = placeInTray(first.cleared, item('b', 1));
  const third = placeInTray(second.cleared, item('c', 1));
  assert.equal(third.matched.length, 3);
  assert.equal(third.cleared.length, 0);
  assert.equal(destinationSlot(third.inserted, 'c', [], new Map([['a', 0], ['b', 1]]), 0), 2);
});
