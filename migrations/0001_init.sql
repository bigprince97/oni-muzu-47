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
