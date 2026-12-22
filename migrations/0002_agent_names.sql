-- Display names the agents chose for themselves. An agent with no row keeps its label from src/config.js.
CREATE TABLE agent_names (
  agent  TEXT PRIMARY KEY,
  name   TEXT NOT NULL,
  set_at TEXT NOT NULL             -- ISO 8601, UTC
);
