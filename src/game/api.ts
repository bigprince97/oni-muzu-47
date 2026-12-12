import { apiBase } from './platform.ts';

export type Stats = {
  attempts: number;
  clears: number;
  clearRate: number;
};

export type PrefectureRow = {
  id: string;
  name: string;
  short: string;
  region: string;
  dailyAttempts: number;
  dailyClears: number;
  dailyClearRate: number;
  totalAttempts: number;
  totalClears: number;
  totalClearRate: number;
  dailyRank: number;
  totalRank: number;
};

export type Leaderboard = {
  date: string;
  global: { daily: Stats; total: Stats };
  prefectures: PrefectureRow[];
};

export type RunResponse = {
  accepted: boolean;
  reason?: string;
  date: string;
  global: { daily: Stats; total: Stats };
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiBase()}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok && response.status !== 429) {
    throw new Error(`api ${response.status}`);
  }
  return (await response.json()) as T;
}

export function fetchLeaderboard(): Promise<Leaderboard> {
  return request<Leaderboard>('/api/leaderboard');
}

export function savePlayer(playerId: string, prefectureId: string): Promise<{ ok: boolean }> {
  return request('/api/player', {
    method: 'POST',
    body: JSON.stringify({ playerId, prefectureId }),
  });
}

export type PlayerProfile = {
  playerId: string;
  prefectureId: string | null;
  transferCode: string;
  totalAttempts: number;
  totalClears: number;
  clearRate: number;
  bestClearMs: number | null;
  currentStreakDays: number;
  maxStreakDays: number;
  todayAttempts: number;
  todayCleared: boolean;
};

export function fetchPlayerStats(playerId: string): Promise<PlayerProfile> {
  return request<PlayerProfile>(`/api/player/${encodeURIComponent(playerId)}/stats`);
}

export function restoreTransfer(code: string): Promise<PlayerProfile> {
  return request<PlayerProfile>('/api/transfer/restore', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
}

export function postRun(body: {
  playerId: string;
  prefectureId: string;
  runId: string;
  event: 'start' | 'clear' | 'fail';
  remaining?: number;
  elapsedMs?: number;
}): Promise<RunResponse> {
  return request<RunResponse>('/api/runs', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}
