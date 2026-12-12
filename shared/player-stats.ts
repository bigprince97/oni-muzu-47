export type RunSummary = {
  jstDate: string;
  cleared: number;
  elapsedMs: number | null;
};

export type PlayerStatsCore = {
  totalAttempts: number;
  totalClears: number;
  clearRate: number;
  bestClearMs: number | null;
  currentStreakDays: number;
  maxStreakDays: number;
  todayAttempts: number;
  todayCleared: boolean;
};

export type PlayerProfile = PlayerStatsCore & {
  playerId: string;
  prefectureId: string | null;
  transferCode: string;
};

function dayNumber(iso: string): number {
  const [year, month, day] = iso.split('-').map((part) => Number(part));
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function streakDays(clearDates: readonly string[], today: string): { current: number; max: number } {
  const unique = [...new Set(clearDates)].filter(Boolean).sort();
  if (unique.length === 0) return { current: 0, max: 0 };
  let max = 1;
  let run = 1;
  for (let index = 1; index < unique.length; index += 1) {
    const gap = dayNumber(unique[index]) - dayNumber(unique[index - 1]);
    run = gap === 1 ? run + 1 : 1;
    if (run > max) max = run;
  }
  const last = unique[unique.length - 1];
  const since = dayNumber(today) - dayNumber(last);
  if (since > 1) return { current: 0, max };
  let current = 1;
  for (let index = unique.length - 1; index > 0; index -= 1) {
    if (dayNumber(unique[index]) - dayNumber(unique[index - 1]) !== 1) break;
    current += 1;
  }
  return { current, max };
}

export function computePlayerStats(runs: readonly RunSummary[], today: string): PlayerStatsCore {
  let totalAttempts = 0;
  let totalClears = 0;
  let todayAttempts = 0;
  let todayClears = 0;
  let bestClearMs: number | null = null;
  const clearDates: string[] = [];
  for (const run of runs) {
    totalAttempts += 1;
    if (run.jstDate === today) todayAttempts += 1;
    if (run.cleared) {
      totalClears += 1;
      clearDates.push(run.jstDate);
      if (run.jstDate === today) todayClears += 1;
      if (run.elapsedMs != null && (bestClearMs == null || run.elapsedMs < bestClearMs)) bestClearMs = run.elapsedMs;
    }
  }
  const streaks = streakDays(clearDates, today);
  return {
    totalAttempts,
    totalClears,
    clearRate: totalAttempts > 0 ? totalClears / totalAttempts : 0,
    bestClearMs,
    currentStreakDays: streaks.current,
    maxStreakDays: streaks.max,
    todayAttempts,
    todayCleared: todayClears > 0,
  };
}
