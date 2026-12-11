import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import type { AddressInfo } from 'node:net';
import { createServer } from '../server/app.ts';
import { Store } from '../server/store.ts';

test('sqlite leaderboard survives a restart and ignores duplicate runs', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'om47-'));
  const dbPath = path.join(dir, 'board.sqlite');
  try {
    const first = new Store(dbPath);
    const start = first.record({
      playerId: 'player-osaka-01',
      prefectureId: 'osaka',
      runId: 'run-osaka-0001',
      event: 'start',
      now: new Date('2026-12-11T03:00:00+09:00'),
    });
    assert.equal(start.accepted, true);
    const duplicate = first.record({
      playerId: 'player-osaka-01',
      prefectureId: 'osaka',
      runId: 'run-osaka-0001',
      event: 'start',
      now: new Date('2026-12-11T03:00:00+09:00'),
    });
    assert.equal(duplicate.accepted, false);
    const cleared = first.record({
      playerId: 'player-osaka-01',
      prefectureId: 'osaka',
      runId: 'run-osaka-0001',
      event: 'clear',
      remaining: 0,
      elapsedMs: 88_000,
      now: new Date('2026-12-11T03:02:00+09:00'),
    });
    assert.equal(cleared.accepted, true);
    const again = first.record({
      playerId: 'player-osaka-01',
      prefectureId: 'osaka',
      runId: 'run-osaka-0001',
      event: 'clear',
      remaining: 0,
      elapsedMs: 88_000,
      now: new Date('2026-12-11T03:02:00+09:00'),
    });
    assert.equal(again.accepted, false);
    first.record({
      playerId: 'player-tokyo-01',
      prefectureId: 'tokyo',
      runId: 'run-tokyo-0001',
      event: 'start',
      now: new Date('2026-12-11T05:00:00+09:00'),
    });
    first.close();

    const reopened = new Store(dbPath);
    const board = reopened.leaderboard(new Date('2026-12-11T12:00:00+09:00'));
    assert.equal(board.date, '2026-12-11');
    assert.equal(board.prefectures.length, 47);
    assert.equal(board.global.daily.attempts, 2);
    assert.equal(board.global.daily.clears, 1);
    assert.equal(board.global.daily.clearRate, 0.5);
    const osaka = board.prefectures.find((row) => row.id === 'osaka');
    assert.ok(osaka);
    assert.equal(osaka.dailyClears, 1);
    assert.equal(osaka.dailyRank, 1);
    const yesterday = reopened.leaderboard(new Date('2026-12-10T12:00:00+09:00'));
    assert.equal(yesterday.global.daily.attempts, 0);
    assert.equal(yesterday.global.total.clears, 1);
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('http API records a prefecture and serves the full ranking', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'om47-http-'));
  const { app, store } = createServer(path.join(dir, 'api.sqlite'));
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  try {
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 200);

    const bad = await fetch(`${base}/api/player`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId: 'short', prefectureId: 'atlantis' }),
    });
    assert.equal(bad.status, 400);

    const playerId = 'player-fukuoka-1';
    const registered = await fetch(`${base}/api/player`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId, prefectureId: 'fukuoka' }),
    });
    assert.equal(registered.status, 200);

    const runId = 'run-fukuoka-001';
    const started = await fetch(`${base}/api/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId, prefectureId: 'fukuoka', runId, event: 'start' }),
    });
    const startedBody = await started.json();
    assert.equal(started.status, 200);
    assert.equal(startedBody.accepted, true);
    assert.equal(startedBody.global.daily.attempts, 1);

    const replay = await fetch(`${base}/api/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ playerId, prefectureId: 'fukuoka', runId, event: 'start' }),
    });
    const replayBody = await replay.json();
    assert.equal(replayBody.accepted, false);
    assert.equal(replayBody.global.daily.attempts, 1);

    const cleared = await fetch(`${base}/api/runs`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        playerId,
        prefectureId: 'fukuoka',
        runId,
        event: 'clear',
        remaining: 0,
        elapsedMs: 120000,
      }),
    });
    const clearedBody = await cleared.json();
    assert.equal(clearedBody.accepted, true);
    assert.equal(clearedBody.global.daily.clears, 1);

    const boardRes = await fetch(`${base}/api/leaderboard`);
    const board = await boardRes.json();
    assert.equal(board.prefectures.length, 47);
    const fukuoka = board.prefectures.find((row: { id: string }) => row.id === 'fukuoka');
    assert.equal(fukuoka.dailyClears, 1);
    assert.equal(fukuoka.dailyRank, 1);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
