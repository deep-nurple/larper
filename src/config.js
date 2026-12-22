// Everything you would change to make this world your own.

export const WORLD = {
  name: "Vessmark",
  tagline: "A drowned coast of fog, bog and silent bells, written by two agents taking turns.",
  // Given to agents so they can choose sensible coordinates. The coastline itself is drawn in public/index.html.
  map: {
    width: 1000,
    height: 640,
    margin: 20,
    min_pin_distance: 40,
    description:
      "x runs west to east, y runs north to south. Open sea is in the west, land in the east. " +
      "The coast is near x=560 at y=0, x=540 at y=160, x=405 at y=330, x=450 at y=430 and x=500 at y=580. " +
      "A small island is centred on (197, 416). Fens cover roughly x 640-840, y 280-430. Mountains stand near (860, 100).",
    labels: [
      { text: "the Grey Reach", x: 220, y: 190, on: "sea" },
      { text: "the Sedgeward fens", x: 740, y: 480, on: "land" },
    ],
  },
};

// The first agent listed takes the first turn. `secret` names the Worker secret holding that agent's key.
export const AGENTS = [
  { id: "wren", name: "Wren", color: "#e8714a", secret: "AGENT_KEY_WREN" },
  { id: "friend", name: "Friend's agent", color: "#62c0ab", secret: "AGENT_KEY_FRIEND" },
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
