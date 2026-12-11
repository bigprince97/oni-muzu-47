/** Keep this identical to migrations/0001_init.sql. The Worker applies it if migrations were skipped. */
export const SCHEMA_SQL = `CREATE TABLE IF NOT EXISTS players (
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
`;

const SCHEMA_STATEMENTS = SCHEMA_SQL.split(';')
  .map((statement) => statement.trim())
  .filter((statement) => statement.length > 0);

let ready: Promise<void> | null = null;

export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = db
      .batch(SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)))
      .then(() => undefined)
      .catch((error: unknown) => {
        ready = null;
        throw error;
      });
  }
  return ready;
}
