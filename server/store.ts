import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { jstDateString } from '../shared/jst.ts';
import type { Leaderboard, RunEvent } from '../shared/leaderboard.ts';
import { computePlayerStats, type PlayerProfile } from '../shared/player-stats.ts';
import { PREFECTURES, isPrefectureId, prefectureById } from '../shared/prefectures.ts';
import { generateTransferCode, normalizeTransferCode } from '../shared/transfer.ts';

export type { Leaderboard, PrefectureRow, RunEvent, Stats } from '../shared/leaderboard.ts';
export type { PlayerProfile } from '../shared/player-stats.ts';

const DAILY_START_LIMIT = 40;

function rate(clears: number, attempts: number): number {
  if (attempts <= 0) return 0;
  return clears / attempts;
}

function asCount(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export class Store {
  private db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        prefecture TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        run_id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL,
        prefecture TEXT NOT NULL,
        jst_date TEXT NOT NULL,
        started INTEGER NOT NULL DEFAULT 0,
        cleared INTEGER NOT NULL DEFAULT 0,
        remaining INTEGER,
        elapsed_ms INTEGER,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_runs_date_pref ON runs (jst_date, prefecture);
      CREATE INDEX IF NOT EXISTS idx_runs_player_date ON runs (player_id, jst_date);
      CREATE TABLE IF NOT EXISTS player_codes (
        code TEXT PRIMARY KEY,
        player_id TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL
      );
    `);
  }

  close(): void {
    this.db.close();
  }

  private ensureTransferCode(playerId: string): string {
    const existing = this.db.prepare('SELECT code FROM player_codes WHERE player_id = ?').get(playerId) as
      | { code: string }
      | undefined;
    if (existing?.code) return existing.code;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = generateTransferCode();
      try {
        this.db
          .prepare('INSERT INTO player_codes (code, player_id, created_at) VALUES (?, ?, ?)')
          .run(code, playerId, new Date().toISOString());
        return code;
      } catch {
        const raced = this.db.prepare('SELECT code FROM player_codes WHERE player_id = ?').get(playerId) as
          | { code: string }
          | undefined;
        if (raced?.code) return raced.code;
      }
    }
    throw new Error('transfer-code');
  }

  playerStats(playerId: string, now = new Date()): PlayerProfile {
    const transferCode = this.ensureTransferCode(playerId);
    const player = this.db.prepare('SELECT prefecture FROM players WHERE id = ?').get(playerId) as
      | { prefecture: string }
      | undefined;
    const rows = this.db
      .prepare(
        `SELECT jst_date AS jstDate, cleared, elapsed_ms AS elapsedMs
         FROM runs WHERE player_id = ? AND started = 1`,
      )
      .all(playerId) as { jstDate: string; cleared: number; elapsedMs: number | null }[];
    return {
      playerId,
      prefectureId: player?.prefecture ?? null,
      transferCode,
      ...computePlayerStats(
        rows.map((row) => ({ jstDate: row.jstDate, cleared: row.cleared, elapsedMs: row.elapsedMs })),
        jstDateString(now),
      ),
    };
  }

  restoreTransfer(rawCode: string, now = new Date()): PlayerProfile | null {
    const code = normalizeTransferCode(rawCode);
    if (!code) return null;
    const row = this.db.prepare('SELECT player_id FROM player_codes WHERE code = ?').get(code) as
      | { player_id: string }
      | undefined;
    if (!row) return null;
    return this.playerStats(row.player_id, now);
  }

  upsertPlayer(playerId: string, prefectureId: string, now = Date.now()): void {
    this.db
      .prepare(
        `INSERT INTO players (id, prefecture, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET prefecture = excluded.prefecture, updated_at = excluded.updated_at`,
      )
      .run(playerId, prefectureId, now);
  }

  record(input: {
    playerId: string;
    prefectureId: string;
    runId: string;
    event: RunEvent;
    remaining?: number | null;
    elapsedMs?: number | null;
    now?: Date;
  }): { accepted: boolean; reason?: string } {
    const nowMs = (input.now ?? new Date()).getTime();
    const date = jstDateString(input.now ?? new Date());
    if (!isPrefectureId(input.prefectureId)) return { accepted: false, reason: 'bad-prefecture' };

    if (input.event === 'start') {
      const existing = this.db.prepare('SELECT run_id FROM runs WHERE run_id = ?').get(input.runId);
      if (existing) return { accepted: false, reason: 'duplicate' };
      const countRow = this.db
        .prepare('SELECT COUNT(*) AS c FROM runs WHERE player_id = ? AND jst_date = ? AND started = 1')
        .get(input.playerId, date) as { c?: number } | undefined;
      if (asCount(countRow?.c) >= DAILY_START_LIMIT) return { accepted: false, reason: 'limit' };
      this.db
        .prepare(
          `INSERT INTO runs (run_id, player_id, prefecture, jst_date, started, cleared, updated_at)
           VALUES (?, ?, ?, ?, 1, 0, ?)`,
        )
        .run(input.runId, input.playerId, input.prefectureId, date, nowMs);
      this.upsertPlayer(input.playerId, input.prefectureId, nowMs);
      return { accepted: true };
    }

    const remaining = input.remaining ?? null;
    const elapsed = input.elapsedMs ?? null;
    if (input.event === 'clear') {
      const result = this.db
        .prepare(
          `UPDATE runs
             SET cleared = 1, remaining = ?, elapsed_ms = ?, updated_at = ?
           WHERE run_id = ? AND started = 1 AND cleared = 0`,
        )
        .run(remaining, elapsed, nowMs, input.runId);
      if (result.changes === 0) return { accepted: false, reason: 'not-cleared' };
      return { accepted: true };
    }

    const result = this.db
      .prepare(
        `UPDATE runs
           SET remaining = ?, elapsed_ms = ?, updated_at = ?
         WHERE run_id = ? AND started = 1`,
      )
      .run(remaining, elapsed, nowMs, input.runId);
    if (result.changes === 0) return { accepted: false, reason: 'no-such-run' };
    return { accepted: true };
  }

  leaderboard(now = new Date()): Leaderboard {
    const date = jstDateString(now);
    const dailyRows = this.db
      .prepare(
        `SELECT prefecture AS id, COUNT(*) AS attempts, SUM(cleared) AS clears
         FROM runs WHERE jst_date = ? AND started = 1 GROUP BY prefecture`,
      )
      .all(date) as { id: string; attempts: number; clears: number }[];
    const totalRows = this.db
      .prepare(
        `SELECT prefecture AS id, COUNT(*) AS attempts, SUM(cleared) AS clears
         FROM runs WHERE started = 1 GROUP BY prefecture`,
      )
      .all() as { id: string; attempts: number; clears: number }[];

    const daily = new Map(dailyRows.map((row) => [row.id, { attempts: asCount(row.attempts), clears: asCount(row.clears) }]));
    const total = new Map(totalRows.map((row) => [row.id, { attempts: asCount(row.attempts), clears: asCount(row.clears) }]));

    const base = PREFECTURES.map((prefecture) => {
      const d = daily.get(prefecture.id) ?? { attempts: 0, clears: 0 };
      const t = total.get(prefecture.id) ?? { attempts: 0, clears: 0 };
      return {
        id: prefecture.id,
        name: prefecture.name,
        short: prefecture.short,
        region: prefecture.region,
        dailyAttempts: d.attempts,
        dailyClears: d.clears,
        dailyClearRate: rate(d.clears, d.attempts),
        totalAttempts: t.attempts,
        totalClears: t.clears,
        totalClearRate: rate(t.clears, t.attempts),
      };
    });

    const byDaily = [...base].sort(
      (a, b) => b.dailyClears - a.dailyClears || b.dailyClearRate - a.dailyClearRate || b.dailyAttempts - a.dailyAttempts || a.id.localeCompare(b.id),
    );
    const byTotal = [...base].sort(
      (a, b) =>
        b.totalClears - a.totalClears || b.totalClearRate - a.totalClearRate || b.totalAttempts - a.totalAttempts || a.id.localeCompare(b.id),
    );
    const dailyRank = new Map(byDaily.map((row, index) => [row.id, index + 1]));
    const totalRank = new Map(byTotal.map((row, index) => [row.id, index + 1]));

    const prefectures = byDaily.map((row) => ({
      ...row,
      dailyRank: dailyRank.get(row.id) ?? 47,
      totalRank: totalRank.get(row.id) ?? 47,
    }));

    const sum = (rows: { attempts: number; clears: number }[]) =>
      rows.reduce((acc, row) => ({ attempts: acc.attempts + row.attempts, clears: acc.clears + row.clears }), {
        attempts: 0,
        clears: 0,
      });
    const dailySum = sum([...daily.values()]);
    const totalSum = sum([...total.values()]);

    return {
      date,
      global: {
        daily: { ...dailySum, clearRate: rate(dailySum.clears, dailySum.attempts) },
        total: { ...totalSum, clearRate: rate(totalSum.clears, totalSum.attempts) },
      },
      prefectures,
    };
  }
}

export function defaultDbPath(): string {
  return path.join(process.cwd(), 'data', 'leaderboard.sqlite');
}

export function knownPrefecture(id: string): boolean {
  return Boolean(prefectureById(id));
}
