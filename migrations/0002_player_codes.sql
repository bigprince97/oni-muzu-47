CREATE TABLE IF NOT EXISTS player_codes (
  code TEXT PRIMARY KEY,
  player_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);
