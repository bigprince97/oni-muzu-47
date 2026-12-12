import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLEAR_HOLD_MS, CLEAR_TOTAL_MS } from '../src/game/tray-clear.ts';
import { REVEAL_MS, newlyPlayableIds, type RevealTile } from '../src/game/tile-reveal.ts';

const tiles: RevealTile[] = [
  { id: 'a', removed: false },
  { id: 'b', removed: false },
  { id: 'c', removed: false },
];

test('covered tiles fade in over 220ms only after they become playable mid-game', () => {
  assert.equal(REVEAL_MS, 220);
  const opening = new Set(['b', 'c']);
  assert.deepEqual(newlyPlayableIds(null, opening, tiles), []);

  const uncovered = newlyPlayableIds(opening, new Set(['c']), tiles);
  assert.deepEqual(uncovered, ['b']);

  assert.deepEqual(newlyPlayableIds(new Set(['c']), opening, tiles), []);
  assert.deepEqual(newlyPlayableIds(opening, opening, tiles), []);
});

test('a tile that leaves the board does not play the reveal pop', () => {
  const board: RevealTile[] = [
    { id: 'a', removed: true },
    { id: 'b', removed: false },
  ];
  assert.deepEqual(newlyPlayableIds(new Set(['a', 'b']), new Set(), board), ['b']);
});

test('clear, shake, and reveal timings in CSS match the runtime constants', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/styles.css'), 'utf8');
  assert.equal(CLEAR_HOLD_MS, 120);
  assert.equal(CLEAR_TOTAL_MS, 380);
  assert.match(css, /animation: match-clear var\(--clear-ms, 380ms\)/);
  assert.match(css, /animation: ghost-flash var\(--clear-ms, 380ms\)/);
  assert.match(css, /0%, 31\.58%/);
  assert.match(css, /animation: match-thud var\(--shake-ms, 160ms\)/);
  assert.match(css, /animation: tile-reveal var\(--reveal-ms, 220ms\)/);
  assert.match(css, /transition: opacity var\(--reveal-ms, 220ms\)/);
  assert.match(css, /transition: box-shadow var\(--reveal-ms, 220ms\)/);
  assert.doesNotMatch(css, /match-clear 650ms/);
  assert.doesNotMatch(css, /ghost-flash 650ms/);
});
