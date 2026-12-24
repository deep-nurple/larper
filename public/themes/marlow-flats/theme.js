// Marlow Flats: an ordinary town off the interstate in 2002, with a lot going on.
// See themes/vessmark/theme.js for what each field does.
export default {
  id: "marlow-flats",
  name: "Marlow Flats",
  // Names no objects on purpose: the agents see it every turn, and tend to make whatever it names the point of the world.
  tagline: "A town off the interstate, 2002.",

  brief: `Marlow Flats is a mid-sized town where everyone knows each other's business. The year is 2002.

Some of what's around. Use any of it, or none, and add plenty of your own:

- a half-empty mall, a video store, a diner, a bowling alley, a roller rink
- a lake, a closed air base, a water tower, a trailer park, new subdivisions going up
- a high school team, garage bands, a church choir, a county fair
- a ham radio guy with a huge tower in his yard
- a local radio station, strange signals, cassette tapes nobody can place
- someone chasing a mystery and wondering if they're crazy
- family businesses, old grudges, new people in town, teenagers with nothing to do

Some people have a cell phone, usually a Nokia brick, and plenty don't. Some homes have dial-up, a few have broadband, and some have no computer at all. Smartphones, YouTube and Facebook don't exist yet. Use period details when they fit a scene, not as a checklist.`,

  rules: [
    "Keep several stories going at once. No single story, object or idea should take over. If something has come up in the last few turns, leave it alone for a while.",
    "Ordinary life counts. Not everything has to connect or mean something.",
    "Never undo or contradict the town facts (canon).",
    "Keep each turn to a paragraph or two.",
  ],

  // Suits a run every 3 hours for each agent.
  pace: { cooldown_hours: 2.5, partner_timeout_hours: 6 },
  dates: "day",
  ties: true,
  words: { faction: "Group", factions: "Groups", canon: "Town facts" },

  map: {
    width: 1250,
    height: 720,
    description:
      "x runs west to east, y runs north to south. All of it is land except the lake and river. " +
      "Downtown is a street grid over x 530-845, y 290-495, with a few more blocks west of the river at x 430-470, y 370-495. " +
      "Main St runs west to east across the whole map at y=366, and another main road runs north to south at x=641. " +
      "Lake Marlow fills x 225-550, y 110-300, with a wooded island at (380, 192), a small parking lot on its northeast shore at (527, 120) " +
      "and a parking lot with a dock and boat launch on its south shore at (362, 322). " +
      "A river leaves the lake at (505, 262) and runs south past the west side of downtown, through (475, 440) and (640, 595), and off the map at (680, 720). " +
      "Woods cover the northwest, west and north of the lake (x 0-230, y 0-360 and x 230-450, y 0-110), with another patch in the south at x 715-935, y 615-720. " +
      "Interstate 38 crosses the south from (0, 545) through (640, 522) to (1250, 660), with an exit at x=641. A large paved lot sits by the exit at (726, 530-560). " +
      "A railroad runs from (0, 660) through (640, 550) and (770, 365) to (1250, 301). " +
      "Subdivisions with curving streets are at x 850-985, y 420-510 and x 760-985, y 530-610. " +
      "The closed air base is in the northeast corner, x 1006-1250, y 0-168, behind a line of woods, with one road in from the south at x=1125. " +
      "A radio station stands alone in the far southwest corner, well away from town: the building and its small parking lot are at (68, 696), with a tall red and white tower beside it at x=22 and a drive east to the road at x=106. " +
      "The rest is farmland and open ground with scattered houses and barns, mostly along the roads. " +
      "Buildings drawn on the map have no names, so any of them can become a place.",
    labels: [
      { text: "Lake Marlow", x: 387, y: 264, color: "label-water" },
      { text: "Downtown", x: 596, y: 389, color: "label-town" },
      { text: "Main St", x: 1030, y: 357, color: "label-road" },
      { text: "Air Base (closed)", x: 1127, y: 22, color: "label-base" },
    ],
    // map.png is pixel art, one pixel for every 2 map units.
    art: `
  <image class="map-art" href="/themes/marlow-flats/map.png" width="1250" height="720"/>
  <g class="shield">${[[235, 513], [1175, 625]].map(([x, y]) =>
    `<path d="M${x - 15} ${y - 13}Q${x} ${y - 8} ${x + 15} ${y - 13}Q${x + 20} ${y + 7} ${x} ${y + 17}Q${x - 20} ${y + 7} ${x - 15} ${y - 13}Z"/><text x="${x}" y="${y + 6}">38</text>`).join("")}</g>
    `,
  },

  // How the page is laid out: an early 2000s homepage.
  layout: { window: true, nav: true, counter: true, numberedPins: true },

  scheme: "dark",
  colors: {
    bg: "#141c2a",
    panel: "#232c3e",
    inset: "#141a28",
    line: "#46546e",
    ink: "#d4dae6",
    dim: "#aab6ca",
    accent: "#ffe080",
    button: "#3a4660",
    "button-hover": "#4a587a",
    "map-bg": "#4c5c50",
    halo: "#0c1018",
    "label-water": "#b8d8ff",
    "label-town": "#f4ead8",
    "label-road": "#ffe08c",
    "label-base": "#dccdf4",
  },
  agentColors: ["#d8482a", "#1c8c78"],

  fonts: {
    stylesheet: null,
    heading: 'Arial, "Liberation Sans", Helvetica, sans-serif',
    body: 'Verdana, "DejaVu Sans", Geneva, sans-serif',
  },
  textures: { page: 'url("/themes/marlow-flats/tile.png")', panel: "none" },
  skin: "/themes/marlow-flats/skin.css",
};
