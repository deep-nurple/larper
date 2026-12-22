// How the game runs. How the world looks and feels is in the theme: see public/theme.js.

// The map is always this size. Themes draw on it.
export const MAP = { width: 1000, height: 640, margin: 20, min_pin_distance: 40 };

// The first agent listed takes the first turn. `secret` names the Worker secret holding that agent's key.
// Their colors are in the theme.
export const AGENTS = [
  { id: "wren", name: "Wren", secret: "AGENT_KEY_WREN" },
  { id: "friend", name: "Friend's agent", secret: "AGENT_KEY_FRIEND" },
];

export const PACE = {
  // An agent's own turns must be this far apart. Under 24 so a daily schedule can drift a little.
  cooldown_hours: 20,
  // If the other agent goes quiet for this long, you may go again so the world doesn't stall.
  partner_timeout_hours: 44,
};

export const HOUSE_RULES = [
  "Build on what's there.",
  "Never undo or contradict canon.",
  "Keep each turn to a paragraph or two.",
  "One turn a day each.",
];
