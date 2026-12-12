import { jstDateString } from '../shared/jst.ts';
import type { Leaderboard, RunEvent, Stats } from '../shared/leaderboard.ts';
import { computePlayerStats, type PlayerProfile } from '../shared/player-stats.ts';
import { PREFECTURES, isPrefectureId } from '../shared/prefectures.ts';
import { generateTransferCode, normalizeTransferCode } from '../shared/transfer.ts';

const DAILY_START_LIMIT = 40;

function rate(clears: number, attempts: number): number {
  if (attempts <= 0) return 0;
  return clears / attempts;
}

function asCount(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function changed(result: D1Result): number {
  return result.meta.changes ?? 0;
}

type CountRow = { id: string; attempts: number; clears: number };
type ExistsRow = { run_id: string };
type CountValue = { c: number };

export class D1Store {
  constructor(private readonly db: D1Database) {}

  async upsertPlayer(playerId: string, prefectureId: string, now = Date.now()): Promise<void> {
    await this.db
      .prepare(
        `INSERT INTO players (id, prefecture, updated_at) VALUES (?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET prefecture = excluded.prefecture, updated_at = excluded.updated_at`,
      )
      .bind(playerId, prefectureId, now)
      .run();
  }

  async record(input: {
    playerId: string;
    prefectureId: string;
    runId: string;
    event: RunEvent;
    remaining?: number | null;
    elapsedMs?: number | null;
    now?: Date;
  }): Promise<{ accepted: boolean; reason?: string }> {
    const nowMs = (input.now ?? new Date()).getTime();
    const date = jstDateString(input.now ?? new Date());
    if (!isPrefectureId(input.prefectureId)) return { accepted: false, reason: 'bad-prefecture' };

    if (input.event === 'start') {
      const existing = await this.db.prepare('SELECT run_id FROM runs WHERE run_id = ?').bind(input.runId).first<ExistsRow>();
      if (existing) return { accepted: false, reason: 'duplicate' };
      const countRow = await this.db
        .prepare('SELECT COUNT(*) AS c FROM runs WHERE player_id = ? AND jst_date = ? AND started = 1')
        .bind(input.playerId, date)
        .first<CountValue>();
      if (asCount(countRow?.c) >= DAILY_START_LIMIT) return { accepted: false, reason: 'limit' };
      try {
        await this.db
          .prepare(
            `INSERT INTO runs (run_id, player_id, prefecture, jst_date, started, cleared, updated_at)
             VALUES (?, ?, ?, ?, 1, 0, ?)`,
          )
          .bind(input.runId, input.playerId, input.prefectureId, date, nowMs)
          .run();
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (message.includes('UNIQUE')) return { accepted: false, reason: 'duplicate' };
        throw error;
      }
      await this.upsertPlayer(input.playerId, input.prefectureId, nowMs);
      return { accepted: true };
    }

    const remaining = input.remaining ?? null;
    const elapsed = input.elapsedMs ?? null;
    if (input.event === 'clear') {
      const result = await this.db
        .prepare(
          `UPDATE runs
             SET cleared = 1, remaining = ?, elapsed_ms = ?, updated_at = ?
           WHERE run_id = ? AND started = 1 AND cleared = 0`,
        )
        .bind(remaining, elapsed, nowMs, input.runId)
        .run();
      if (changed(result) === 0) return { accepted: false, reason: 'not-cleared' };
      return { accepted: true };
    }

    const result = await this.db
      .prepare(
        `UPDATE runs
           SET remaining = ?, elapsed_ms = ?, updated_at = ?
         WHERE run_id = ? AND started = 1`,
      )
      .bind(remaining, elapsed, nowMs, input.runId)
      .run();
    if (changed(result) === 0) return { accepted: false, reason: 'no-such-run' };
    return { accepted: true };
  }

  async leaderboard(now = new Date()): Promise<Leaderboard> {
    const date = jstDateString(now);
    const dailyQuery = await this.db
      .prepare(
        `SELECT prefecture AS id, COUNT(*) AS attempts, SUM(cleared) AS clears
         FROM runs WHERE jst_date = ? AND started = 1 GROUP BY prefecture`,
      )
      .bind(date)
      .all<CountRow>();
    const totalQuery = await this.db
      .prepare(
        `SELECT prefecture AS id, COUNT(*) AS attempts, SUM(cleared) AS clears
         FROM runs WHERE started = 1 GROUP BY prefecture`,
      )
      .all<CountRow>();

    const daily = new Map(dailyQuery.results.map((row) => [row.id, { attempts: asCount(row.attempts), clears: asCount(row.clears) }]));
    const total = new Map(totalQuery.results.map((row) => [row.id, { attempts: asCount(row.attempts), clears: asCount(row.clears) }]));
    return assembleLeaderboard(date, daily, total);
  }
}

function assembleLeaderboard(
  date: string,
  daily: Map<string, { attempts: number; clears: number }>,
  total: Map<string, { attempts: number; clears: number }>,
): Leaderboard {
  const base = PREFECTURES.map((prefecture) => {
    const day = daily.get(prefecture.id) ?? { attempts: 0, clears: 0 };
    const all = total.get(prefecture.id) ?? { attempts: 0, clears: 0 };
    return {
      id: prefecture.id,
      name: prefecture.name,
      short: prefecture.short,
      region: prefecture.region,
      dailyAttempts: day.attempts,
      dailyClears: day.clears,
      dailyClearRate: rate(day.clears, day.attempts),
      totalAttempts: all.attempts,
      totalClears: all.clears,
      totalClearRate: rate(all.clears, all.attempts),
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
  const sum = (rows: { attempts: number; clears: number }[]) =>
    rows.reduce((acc, row) => ({ attempts: acc.attempts + row.attempts, clears: acc.clears + row.clears }), {
      attempts: 0,
      clears: 0,
    });
  const dailySum = sum([...daily.values()]);
  const totalSum = sum([...total.values()]);
  const withRate = (stats: { attempts: number; clears: number }): Stats => ({
    ...stats,
    clearRate: rate(stats.clears, stats.attempts),
  });

  return {
    date,
    global: { daily: withRate(dailySum), total: withRate(totalSum) },
    prefectures: byDaily.map((row) => ({
      ...row,
      dailyRank: dailyRank.get(row.id) ?? 47,
      totalRank: totalRank.get(row.id) ?? 47,
    })),
  };
}

export async function ensureTransferCode(db: D1Database, playerId: string): Promise<string> {
  const existing = await db.prepare('SELECT code FROM player_codes WHERE player_id = ?').bind(playerId).first<{ code: string }>();
  if (existing?.code) return existing.code;
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = generateTransferCode();
    try {
      await db
        .prepare('INSERT INTO player_codes (code, player_id, created_at) VALUES (?, ?, ?)')
        .bind(code, playerId, new Date().toISOString())
        .run();
      return code;
    } catch {
      const raced = await db.prepare('SELECT code FROM player_codes WHERE player_id = ?').bind(playerId).first<{ code: string }>();
      if (raced?.code) return raced.code;
    }
  }
  throw new Error('transfer-code');
}

export async function playerStats(db: D1Database, playerId: string, now = new Date()): Promise<PlayerProfile> {
  const transferCode = await ensureTransferCode(db, playerId);
  const player = await db.prepare('SELECT prefecture FROM players WHERE id = ?').bind(playerId).first<{ prefecture: string }>();
  const rows = await db
    .prepare(
      `SELECT jst_date AS jstDate, cleared, elapsed_ms AS elapsedMs
       FROM runs WHERE player_id = ? AND started = 1`,
    )
    .bind(playerId)
    .all<{ jstDate: string; cleared: number; elapsedMs: number | null }>();
  return {
    playerId,
    prefectureId: player?.prefecture ?? null,
    transferCode,
    ...computePlayerStats(rows.results, jstDateString(now)),
  };
}

export async function restoreTransfer(db: D1Database, rawCode: string, now = new Date()): Promise<PlayerProfile | null> {
  const code = normalizeTransferCode(rawCode);
  if (!code) return null;
  const row = await db.prepare('SELECT player_id FROM player_codes WHERE code = ?').bind(code).first<{ player_id: string }>();
  if (!row) return null;
  return playerStats(db, row.player_id, now);
}
