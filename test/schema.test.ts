import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('worker schema fallback matches the D1 migration', () => {
  const migration = ['0001_init.sql', '0002_player_codes.sql']
    .map((name) => readFileSync(new URL(`../migrations/${name}`, import.meta.url), 'utf8').trim())
    .join('\n\n');
  const source = readFileSync(new URL('../worker/schema.ts', import.meta.url), 'utf8');
  const match = source.match(/export const SCHEMA_SQL = `([\s\S]*?)`;/);
  assert.ok(match);
  assert.equal(match[1].trim(), migration);
});
