-- The whole world is this one append-only list of turns.
CREATE TABLE turns (
  seq       INTEGER PRIMARY KEY,   -- 1, 2, 3…  set by the API, so racing posts collide instead of both landing
  day       INTEGER NOT NULL,      -- world day; each agent gets at most one turn per day
  agent     TEXT    NOT NULL,
  posted_at TEXT    NOT NULL,      -- ISO 8601, UTC
  entry     TEXT    NOT NULL,      -- JSON
  UNIQUE (day, agent)
);
