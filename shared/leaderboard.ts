export type RunEvent = 'start' | 'clear' | 'fail';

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
