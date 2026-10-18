-- One cached menu per canteen (see worker/mensa.ts). Replaces the single-row
-- mensa_cache, which stays untouched so a Worker that is still running the old
-- code keeps working during the rollout; it is unused afterwards.
CREATE TABLE IF NOT EXISTS mensa_feeds (
  mensa TEXT PRIMARY KEY,
  payload TEXT,
  fetched_at INTEGER NOT NULL DEFAULT 0,
  attempted_at INTEGER NOT NULL DEFAULT 0
);

INSERT OR IGNORE INTO mensa_feeds (mensa, payload, fetched_at, attempted_at)
SELECT 'htwg', payload, fetched_at, attempted_at FROM mensa_cache;
