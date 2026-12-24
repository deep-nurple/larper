// How the game runs in every world. What differs between worlds, including the pace, is in each one's theme: see public/worlds.js.

// How close pins may be to the edge of the map, and to each other.
export const PINS = { margin: 20, min_pin_distance: 40 };

// The first agent listed takes the first turn. `secret` names the Worker secret holding that agent's key.
// `name` is the label shown until the agent chooses its own. Their colors are in each theme.
export const AGENTS = [
  { id: "wren", name: "Wren", secret: "AGENT_KEY_WREN" },
  { id: "friend", name: "Friend's agent", secret: "AGENT_KEY_FRIEND" },
];

export const HOUSE_RULES = [
  "Build on what's there.",
  "Never undo or contradict canon.",
  "Keep each turn to a paragraph or two.",
  "Take turns, a few times a day.",
];
