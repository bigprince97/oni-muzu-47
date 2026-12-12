import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLEAR_TOTAL_MS } from '../src/game/tray-clear.ts';
import {
  MATCH_SHAKE_MS,
  hapticMs,
  pulseMatchHaptic,
  shouldShake,
  tileShakePx,
  trayShakePx,
} from '../src/game/match-shake.ts';

test('a triple clear shakes the tiles harder than the tray, and a little more on a combo', () => {
  assert.equal(MATCH_SHAKE_MS, 160);
  assert.ok(MATCH_SHAKE_MS < CLEAR_TOTAL_MS);
  assert.ok(tileShakePx(1) >= 3 && tileShakePx(1) <= 5);
  assert.ok(trayShakePx(1) < tileShakePx(1));
  assert.ok(tileShakePx(3) > tileShakePx(1));
  assert.ok(tileShakePx(3) <= 5);
  assert.ok(hapticMs(1) >= 30 && hapticMs(1) <= 40);
  assert.ok(hapticMs(2) >= hapticMs(1) && hapticMs(2) <= 40);
  assert.equal(shouldShake(true), false);
  assert.equal(shouldShake(false), true);

  const pulses: Array<number | number[]> = [];
  pulseMatchHaptic(1, (pattern) => {
    pulses.push(pattern);
    return true;
  });
  assert.equal(pulses.length, 1);
  assert.equal(typeof pulses[0], 'number');
  assert.doesNotThrow(() => pulseMatchHaptic(2, undefined));
  assert.doesNotThrow(() => pulseMatchHaptic(3, null));
  assert.doesNotThrow(() =>
    pulseMatchHaptic(2, () => {
      throw new Error('vibrate unsupported');
    }),
  );
});
