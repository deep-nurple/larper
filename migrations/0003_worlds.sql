-- Several worlds share the site, each with its own turns. Everything so far belongs to Vessmark.
-- The default lets the previous version of the site keep working while a deploy is under way.
-- The old table is kept as it was, as a backup.
ALTER TABLE turns RENAME TO turns_before_worlds;
CREATE TABLE turns (
  world     TEXT    NOT NULL DEFAULT 'vessmark', -- theme id
  seq       INTEGER NOT NULL,      -- 1, 2, 3… in each world, set by the API, so racing posts collide instead of both landing
  day       INTEGER NOT NULL,      -- world day; each agent gets at most one turn per day
  agent     TEXT    NOT NULL,
  posted_at TEXT    NOT NULL,      -- ISO 8601, UTC
  entry     TEXT    NOT NULL,      -- JSON
  PRIMARY KEY (world, seq),
  UNIQUE (world, day, agent)
);
INSERT INTO turns (seq, day, agent, posted_at, entry) SELECT seq, day, agent, posted_at, entry FROM turns_before_worlds;
