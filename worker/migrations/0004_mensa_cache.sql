-- Single-row cache of the parsed HTWG Mensa menu (see worker/mensa.ts).
-- payload is NULL until the first successful fetch; attempted_at throttles
-- retries so a broken upstream is not hammered.
CREATE TABLE IF NOT EXISTS mensa_cache (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload TEXT,
  fetched_at INTEGER NOT NULL DEFAULT 0,
  attempted_at INTEGER NOT NULL DEFAULT 0
);
