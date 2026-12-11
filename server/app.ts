import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isPrefectureId } from '../shared/prefectures.ts';
import { Store, defaultDbPath, type Leaderboard, type RunEvent } from './store.ts';

const ID_RE = /^[A-Za-z0-9_-]{8,80}$/;

function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

function asInt(value: unknown, max: number): number | null {
  if (value == null) return null;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > max) return null;
  return value;
}

export type ServerBundle = {
  app: express.Express;
  store: Store;
};

export function createServer(dbPath = defaultDbPath()): ServerBundle {
  const store = new Store(dbPath);
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req, res) => {
    const board = store.leaderboard();
    res.json({ ok: true, date: board.date });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.set('cache-control', 'no-store');
    res.json(store.leaderboard());
  });

  app.get('/api/player/:id/stats', (req, res) => {
    const playerId = req.params.id;
    if (!isId(playerId)) {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    res.set('cache-control', 'no-store');
    res.json(store.playerStats(playerId));
  });

  app.post('/api/transfer/restore', (req, res) => {
    const code = req.body?.code;
    if (typeof code !== 'string') {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    const profile = store.restoreTransfer(code);
    if (!profile) {
      res.status(404).json({ error: 'not-found' });
      return;
    }
    res.json(profile);
  });

  app.post('/api/player', (req, res) => {
    const playerId = req.body?.playerId;
    const prefectureId = req.body?.prefectureId;
    if (!isId(playerId) || typeof prefectureId !== 'string' || !isPrefectureId(prefectureId)) {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    store.upsertPlayer(playerId, prefectureId);
    res.json({ ok: true, playerId, prefectureId });
  });

  app.post('/api/runs', (req, res) => {
    const body = req.body ?? {};
    const playerId = body.playerId;
    const prefectureId = body.prefectureId;
    const runId = body.runId;
    const event = body.event as RunEvent;
    if (!isId(playerId) || !isId(runId) || typeof prefectureId !== 'string' || !isPrefectureId(prefectureId)) {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    if (event !== 'start' && event !== 'clear' && event !== 'fail') {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    const remaining = asInt(body.remaining, 999);
    const elapsedMs = asInt(body.elapsedMs, 24 * 60 * 60 * 1000);
    if (body.remaining != null && remaining == null) {
      res.status(400).json({ error: 'bad-request' });
      return;
    }
    if (body.elapsedMs != null && elapsedMs == null) {
      res.status(400).json({ error: 'bad-request' });
      return;
    }

    const recorded = store.record({
      playerId,
      prefectureId,
      runId,
      event,
      remaining,
      elapsedMs,
    });
    if (recorded.reason === 'limit') {
      res.status(429).json({ ...recorded, global: store.leaderboard().global });
      return;
    }
    const board: Leaderboard = store.leaderboard();
    res.json({ ...recorded, date: board.date, global: board.global });
  });

  if (process.env.NODE_ENV === 'production') {
    const root = path.dirname(fileURLToPath(import.meta.url));
    const dist = path.resolve(root, '../dist');
    app.use(express.static(dist, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.includes('.')) {
        res.status(404).json({ error: 'not-found' });
        return;
      }
      res.sendFile(path.join(dist, 'index.html'), (error) => {
        if (error) next(error);
      });
    });
  }

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 400;
    res.status(status || 400).json({ error: 'bad-request' });
  });

  return { app, store };
}
