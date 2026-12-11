import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('worker schema fallback matches the D1 migration', () => {
  const migration = readFileSync(new URL('../migrations/0001_init.sql', import.meta.url), 'utf8').trim();
  const source = readFileSync(new URL('../worker/schema.ts', import.meta.url), 'utf8');
  const match = source.match(/export const SCHEMA_SQL = `([\s\S]*?)`;/);
  assert.ok(match);
  assert.equal(match[1].trim(), migration);
});
