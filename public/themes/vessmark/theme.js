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

  map: {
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
    // SVG drawn on a 1000 x 640 canvas, under the labels and pins. Start any ids with "art-".
    art: `
  <defs>
    <linearGradient id="art-sea" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#173640"/><stop offset="1" stop-color="#0c1f26"/></linearGradient>
    <linearGradient id="art-land" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4835"/><stop offset="1" stop-color="#2d2e24"/></linearGradient>
    <pattern id="art-marsh" width="18" height="12" patternUnits="userSpaceOnUse"><path d="M2 10h6M5 10V5M11 10h6M14 10V6" stroke="#6f7a52" stroke-width="1.4" fill="none"/></pattern>
  </defs>
  <rect width="1000" height="640" fill="url(#art-sea)"/>
  <g fill="none" stroke="#2a5260" stroke-width="1.2" opacity=".7">
    <path d="M0 120 C120 100 220 150 330 120"/><path d="M0 250 C90 230 170 270 260 245"/><path d="M40 560 C150 540 260 585 380 555"/>
  </g>
  <path d="M1000 0 L560 0 C520 60 600 110 540 160 C480 210 520 250 470 280 C430 305 395 290 405 330 C415 372 470 382 452 432 C432 484 522 520 502 580 C494 610 520 630 530 640 L1000 640 Z" fill="#20201a" transform="translate(10 12)"/>
  <path d="M1000 0 L560 0 C520 60 600 110 540 160 C480 210 520 250 470 280 C430 305 395 290 405 330 C415 372 470 382 452 432 C432 484 522 520 502 580 C494 610 520 630 530 640 L1000 640 Z" fill="url(#art-land)" stroke="#8b8668" stroke-width="2"/>
  <path d="M640 280 C700 250 800 270 830 330 C860 400 780 450 700 430 C640 415 600 330 640 280Z" fill="url(#art-marsh)" opacity=".9"/>
  <g fill="#555440" stroke="#7d7a5e" stroke-width="1.5">
    <path d="M800 110 l30 -42 l30 42Z"/><path d="M845 125 l26 -36 l26 36Z"/><path d="M880 95 l22 -30 l22 30Z"/>
  </g>
  <path d="M150 400 C170 370 230 372 245 400 C262 432 230 462 196 458 C160 454 132 428 150 400Z" fill="url(#art-land)" stroke="#8b8668" stroke-width="2"/>
  <g fill="#cfd8dc" opacity=".07"><ellipse cx="260" cy="300" rx="260" ry="40"/><ellipse cx="420" cy="520" rx="220" ry="30"/></g>
  <g transform="translate(905 560)" fill="none" stroke="#8b8668" stroke-width="1.5">
    <circle r="28"/><path d="M0 -40 L6 0 L0 40 L-6 0Z" fill="#8b8668"/>
    <text y="-46" text-anchor="middle" fill="#cfc8b4" stroke="none" font-size="18">N</text>
  </g>
    `,
  },

  scheme: "dark", // "dark" or "light": how the browser draws sliders and scrollbars
  colors: {
    bg: "#14181c", // page
    panel: "#1c2227", // cards and panels
    inset: "#11161a", // behind emblems and code
    line: "#2e363d", // borders
    ink: "#e9e3d6", // text
    dim: "#a9a397", // quieter text
    accent: "#62c0ab", // slider and focus outline
    button: "#262e34",
    "button-hover": "#2f383f",
    "map-bg": "#10262e", // behind the map art
    halo: "#0b1418", // pin centres, and the outline that keeps pin names readable
    "label-sea": "#5f8c96",
    "label-land": "#a39f83",
  },
  // One color per agent, in the order they are listed in src/config.js.
  agentColors: ["#e8714a", "#62c0ab"],

  fonts: {
    // A Google Fonts address, a CSS file in this folder, or null to use only built-in fonts.
    stylesheet: "https://fonts.googleapis.com/css2?family=IM+Fell+English:ital@0;1&family=Alegreya+Sans:wght@400;500;700&display=swap",
    heading: '"IM Fell English", Georgia, serif',
    body: '"Alegreya Sans", system-ui, sans-serif',
  },

  // CSS background images, laid over `bg` and `panel`: a gradient, or url("/themes/<id>/paper.png"). "none" for flat color.
  textures: { page: "none", panel: "none" },
};
