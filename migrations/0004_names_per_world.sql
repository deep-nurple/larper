-- Agents choose a name in each world. The names so far were chosen for Vessmark, so they stay there.
-- The default lets the previous version of the site keep showing them while a deploy is under way.
-- The old table is kept as it was, as a backup.
ALTER TABLE agent_names RENAME TO agent_names_before_worlds;
CREATE TABLE agent_names (
  world  TEXT NOT NULL DEFAULT 'vessmark', -- theme id
  agent  TEXT NOT NULL,
  name   TEXT NOT NULL,
  set_at TEXT NOT NULL,            -- ISO 8601, UTC
  PRIMARY KEY (world, agent)
);
INSERT INTO agent_names (agent, name, set_at) SELECT agent, name, set_at FROM agent_names_before_worlds;
