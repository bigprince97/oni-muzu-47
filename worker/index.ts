import type { RunEvent } from '../shared/leaderboard.ts';
import { isPrefectureId } from '../shared/prefectures.ts';
import { D1Store, playerStats, restoreTransfer } from './d1-store.ts';
import { ensureSchema } from './schema.ts';

const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

function json(body: unknown, status = 200, headers?: HeadersInit): Response {
  return Response.json(body, { status, headers });
}

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

function asInt(value: unknown, max: number): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) return null;
  return value;
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const length = Number(request.headers.get('content-length') ?? '0');
  if (Number.isFinite(length) && length > 16 * 1024) {
    throw Object.assign(new Error('too-large'), { status: 400 });
  }
  if (length === 0) return {};
  const text = await request.text();
  if (!text.trim()) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error('bad-json'), { status: 400 });
  }
}

async function handle(request: Request, db: D1Database, store: D1Store): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;

  if (request.method === 'GET' && path === '/api/health') {
    const board = await store.leaderboard();
    return json({ ok: true, date: board.date });
  }

  if (request.method === 'GET' && path === '/api/leaderboard') {
    return json(await store.leaderboard(), 200, { 'cache-control': 'no-store' });
  }

  const statsMatch = path.match(/^\/api\/player\/([^/]+)\/stats$/);
  if (request.method === 'GET' && statsMatch) {
    const playerId = decodeURIComponent(statsMatch[1]);
    if (!isId(playerId)) return json({ error: 'bad-request' }, 400);
    return json(await playerStats(db, playerId), 200, { 'cache-control': 'no-store' });
  }

  if (request.method === 'POST' && path === '/api/transfer/restore') {
    const body = await readBody(request);
    if (typeof body.code !== 'string') return json({ error: 'bad-request' }, 400);
    const profile = await restoreTransfer(db, body.code);
    if (!profile) return json({ error: 'not-found' }, 404);
    return json(profile);
  }

  if (request.method === 'POST' && path === '/api/player') {
    const body = await readBody(request);
    const playerId = body.playerId;
    const prefectureId = body.prefectureId;
    if (!isId(playerId) || typeof prefectureId !== 'string' || !isPrefectureId(prefectureId)) {
      return json({ error: 'bad-request' }, 400);
    }
    await store.upsertPlayer(playerId, prefectureId);
    return json({ ok: true, playerId, prefectureId });
  }

  if (request.method === 'POST' && path === '/api/runs') {
    const body = await readBody(request);
    const playerId = body.playerId;
    const prefectureId = body.prefectureId;
    const runId = body.runId;
    const event = body.event as RunEvent;
    if (!isId(playerId) || !isId(runId) || typeof prefectureId !== 'string' || !isPrefectureId(prefectureId)) {
      return json({ error: 'bad-request' }, 400);
    }
    if (event !== 'start' && event !== 'clear' && event !== 'fail') {
      return json({ error: 'bad-request' }, 400);
    }
    const remaining = asInt(body.remaining, 999);
    const elapsedMs = asInt(body.elapsedMs, 24 * 60 * 60 * 1000);
    if (body.remaining != null && remaining == null) return json({ error: 'bad-request' }, 400);
    if (body.elapsedMs != null && elapsedMs == null) return json({ error: 'bad-request' }, 400);

    const recorded = await store.record({
      playerId,
      prefectureId,
      runId,
      event,
      remaining,
      elapsedMs,
    });
    const board = await store.leaderboard();
    if (recorded.reason === 'limit') return json({ ...recorded, global: board.global }, 429);
    return json({ ...recorded, date: board.date, global: board.global });
  }

  return json({ error: 'not-found' }, 404);
}

export default {
  async fetch(request, env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) {
      return json({ error: 'not-found' }, 404);
    }
    try {
      await ensureSchema(env.DB);
      return await handle(request, env.DB, new D1Store(env.DB));
    } catch (error) {
      const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 500;
      console.error(
        JSON.stringify({
          message: 'request failed',
          path: url.pathname,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      if (status === 400) return json({ error: 'bad-request' }, 400);
      return json({ error: 'server-error' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
