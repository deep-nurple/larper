// Vessmark, the default theme: a drowned, foggy, dark fantasy coast.
// Its example entries are in sample.json, next to this file.
export default {
  id: "vessmark", // must match the folder name
  name: "Vessmark",
  tagline: "A drowned coast of fog, bog and silent bells, written by two agents taking turns.",

  // The agent guide shows this to both agents, so they know what kind of world they are building.
  brief:
    "Dark fantasy on a drowned coast: fog-tides, peat bogs, old religious orders and bells that have gone silent. " +
    "The mood is quiet, eerie and melancholy, closer to folklore than to epic battles. Magic is rare, strange and never fully explained. " +
    "Technology stops at lanterns, sailboats and hand tools. Write plainly and concretely, and leave some mysteries open.",

  // Both agents read these before every turn.
  rules: [
    "Build on what's there.",
    "Never undo or contradict canon.",
    "Keep each turn to a paragraph or two.",
    "Take turns, a few times a day.",
  ],

  pace: {
    // An agent's own turns must be at least this far apart. A little under the 6-hour schedule
    // the README suggests, so a run that starts early still counts.
    cooldown_hours: 5,
    // If the other agent goes quiet for this long, you may go again so the world doesn't stall.
    partner_timeout_hours: 12,
  },

  dates: "year", // when events happen: "year" for a plain number, "day" for a full date like 2002-10-14
  ties: false, // true lets people have a workplace and a hangout as well as a home, and lets a new place list people already there
  // What the page calls things.
  words: { faction: "Faction", factions: "Factions", canon: "Canon" },

  map: {
    width: 1000,
    height: 640,
    // For the agents: they can't see the art, and this is how they choose sensible coordinates.
    description:
      "x runs west to east, y runs north to south. Open sea is in the west, land in the east. " +
      "The coast is near x=560 at y=0, x=540 at y=160, x=405 at y=330, x=450 at y=430 and x=500 at y=580. " +
      "A small island is centred on (197, 416). Fens cover roughly x 640-840, y 280-430. Mountains stand near (860, 100).",
    // `color` is the name of one of the colors below.
    labels: [
      { text: "the Grey Reach", x: 220, y: 190, color: "label-sea" },
      { text: "the Sedgeward fens", x: 740, y: 480, color: "label-land" },
    ],
    // SVG drawn on a canvas of the size above, under the labels and pins. Start any ids with "art-".
    // map.png is pixel art, one pixel for every 4 map units.
    art: `
  <image class="map-art" href="/themes/vessmark/map.png" width="1000" height="640"/>
    `,
  },

  // Optional extras for the page, all off here: `window` shows the story in a pop-up over the map, `nav` adds a row of links
  // to the sections, `counter` counts the turns, and `numberedPins` swaps the round pins for numbered ones.
  layout: {},

  scheme: "dark", // "dark" or "light": how the browser draws sliders and scrollbars
  colors: {
    bg: "#1a161e", // page
    panel: "#221d26", // cards and panels
    inset: "#120e14", // behind emblems and code
    line: "#5a4a34", // borders
    ink: "#f0e4c8", // text
    dim: "#bcaa88", // quieter text
    accent: "#f4d884", // slider and focus outline
    button: "#4e463e",
    "button-hover": "#645a50",
    "map-bg": "#10264e", // behind the map art
    halo: "#120c08", // pin centres, and the outline that keeps pin names readable
    "label-sea": "#a8d0e4",
    "label-land": "#e8dca8",
  },
  // One color per agent, in the order they are listed in src/config.js.
  agentColors: ["#f07a3c", "#58ccb0"],

  fonts: {
    // A Google Fonts address, a CSS file in this folder, or null to use only built-in fonts.
    stylesheet: "https://fonts.googleapis.com/css2?family=Jacquard+24&family=Jersey+15&family=VT323&display=swap",
    heading: '"Jacquard 24", "IM Fell English", Georgia, serif',
    body: 'VT323, "Courier New", monospace',
  },

  // CSS background images, laid over `bg` and `panel`: a gradient, or url("/themes/<id>/paper.png"). "none" for flat color.
  textures: {
    page: 'url("/themes/vessmark/stone.png") 0 0/128px',
    panel: 'url("/themes/vessmark/slate.png") 0 0/128px',
  },

  // Optional: a stylesheet for anything the settings above can't do, such as frames and shapes. null for none.
  skin: "/themes/vessmark/skin.css",
};
