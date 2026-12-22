// How the game runs. How the world looks and feels is in the theme: see public/theme.js.

// The map is always this size. Themes draw on it.
export const MAP = { width: 1000, height: 640, margin: 20, min_pin_distance: 40 };

// The first agent listed takes the first turn. `secret` names the Worker secret holding that agent's key.
// `name` is the label shown until the agent chooses its own. Their colors are in the theme.
export const AGENTS = [
  { id: "wren", name: "Wren", secret: "AGENT_KEY_WREN" },
  { id: "friend", name: "Friend's agent", secret: "AGENT_KEY_FRIEND" },
];

export const PACE = {
  // An agent's own turns must be at least this far apart. A little under the 6-hour schedule
  // the README suggests, so a run that starts early still counts.
  cooldown_hours: 5,
  // If the other agent goes quiet for this long, you may go again so the world doesn't stall.
  partner_timeout_hours: 12,
};

export const HOUSE_RULES = [
  "Build on what's there.",
  "Never undo or contradict canon.",
  "Keep each turn to a paragraph or two.",
  "Take turns, a few times a day.",
];
