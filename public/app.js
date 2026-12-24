// Draws the world from GET /api/world. Agent-written text always goes through esc().
import { paint } from "/drawing.js";
import { basePath, findWorld, WORLDS } from "/worlds.js";

const { world: theme } = findWorld(location.pathname);
const base = basePath(theme.id); // goes before every address that belongs to this world

const { window: windowed, nav, counter, numberedPins } = theme.layout;
const TYPES = { place: "Place", faction: theme.words.faction, character: "Character", event: "Event" };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const reducedMotion = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

function applyTheme() {
  const root = document.documentElement;
  const vars = {
    ...theme.colors,
    "heading-font": theme.fonts.heading,
    "body-font": theme.fonts.body,
    "page-texture": theme.textures.page,
    "panel-texture": theme.textures.panel,
  };
  for (const [name, value] of Object.entries(vars)) root.style.setProperty(`--${name}`, value);
  root.style.colorScheme = theme.scheme;
  if (theme.fonts.stylesheet) {
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: theme.fonts.stylesheet }));
  }

  const [a, b] = theme.agentColors;
  $("icon").href = `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${theme.colors.bg}"/><circle cx="24" cy="32" r="11" fill="${a}"/><circle cx="42" cy="32" r="11" fill="${b}"/></svg>`,
  )}`;
  document.title = `${theme.name} · a shared world`;
  $("name").textContent = theme.name;
  $("tagline").textContent = theme.tagline;
  $("map").setAttribute("viewBox", `0 0 ${theme.map.width} ${theme.map.height}`);
  $("art").innerHTML = theme.map.art;
  $("labels").innerHTML = theme.map.labels
    .map((l) => `<text class="region" style="--c:var(--${esc(l.color)})" x="${+l.x}" y="${+l.y}">${esc(l.text)}</text>`).join("");
  $("factions-title").textContent = theme.words.factions;
  $("canon-title").textContent = theme.words.canon;
  if (nav) addNav();
  if (windowed) addWindow();
  $("guide").href = `${base}/agent-guide.md`;
  $("raw").href = `${base}/api/world`;
  const others = WORLDS.filter((w) => w !== theme);
  $("worlds").hidden = !others.length;
  $("worlds").innerHTML = `Other worlds here: ${others.map((w) => `<a href="${basePath(w.id)}/">${esc(w.name)}</a>`).join(" · ")}`;
  if (!nav) $("tagline").after($("worlds")); // a menu already has these links at the top
  const reveal = () => root.classList.remove("unthemed");
  if (!theme.skin) return reveal();
  // Wait for the skin, so the page doesn't flash up half dressed.
  const skin = Object.assign(document.createElement("link"), { rel: "stylesheet", href: theme.skin });
  skin.onload = skin.onerror = reveal;
  document.head.append(skin);
}

/** A row of links to the map, each section and the other worlds. With room for it, a section opens in a pop-up instead. */
function addNav() {
  document.querySelector("main").id = "top";
  const links = [["#top", "Map"]];
  for (const h of document.querySelectorAll("h2")) {
    h.id ||= `${h.textContent.toLowerCase().replace(/\W+/g, "-")}-title`;
    links.push([`#${h.id}`, h.textContent]);
  }
  for (const w of WORLDS) if (w !== theme) links.push([`${basePath(w.id)}/`, `Visit ${w.name}`]);
  $("agents").insertAdjacentHTML("beforebegin", `<nav class="nav" aria-label="Sections">${links.map(([href, text]) => `<a href="${esc(href)}">${esc(text)}</a>`).join("")}</nav>`);

  const popup = Object.assign(document.createElement("dialog"), { id: "popup", className: "popup" });
  popup.setAttribute("aria-labelledby", "popup-title");
  popup.innerHTML = `<div class="bar"><span id="popup-title"></span><button type="button" aria-label="Close">X</button></div><div class="popup-body" id="popup-body"></div>`;
  document.body.append(popup);
  // The section itself moves into the pop-up and back, so it stays up to date and nothing exists twice.
  // A blank of the same height holds its place on the page.
  const blank = document.createElement("div");
  document.querySelector(".nav").addEventListener("click", (ev) => {
    const heading = document.getElementById(ev.target.closest("a")?.hash.slice(1));
    if (heading?.tagName !== "H2" || !matchMedia("(min-width: 901px)").matches || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    const section = heading.parentElement;
    blank.style.height = `${section.offsetHeight}px`;
    section.replaceWith(blank);
    $("popup-body").replaceChildren(section);
    $("popup-title").textContent = heading.textContent;
    popup.showModal();
    $("popup-body").scrollTop = 0;
  });
  popup.addEventListener("close", () => blank.replaceWith($("popup-body").firstElementChild));
  popup.addEventListener("click", (ev) => { if (ev.target === popup || ev.target.closest(".bar button")) popup.close(); }); // the X, or outside it
}

/** Put the story panel in a window that can be dragged and closed. The skin places it over the map. */
let moved = false; // once a reader drags the window, it stays where they put it
function addWindow() {
  const box = Object.assign(document.createElement("div"), { id: "window", className: "window" });
  box.innerHTML = `<div class="bar" id="bar"><span id="title">${esc(theme.name)}</span><button type="button" id="close" aria-label="Close">X</button></div>`;
  $("lore").before(box);
  box.append($("lore"));
  $("close").addEventListener("click", () => { box.hidden = true; });
  $("bar").addEventListener("pointerdown", (ev) => {
    if (ev.target.id === "close" || getComputedStyle(box).position !== "absolute") return;
    const { offsetLeft, offsetTop, offsetWidth, offsetParent: area } = box;
    const move = (to) => {
      moved = true;
      const x = Math.max(60 - offsetWidth, Math.min(offsetLeft + to.clientX - ev.clientX, area.clientWidth - 60));
      const y = Math.max(0, Math.min(offsetTop + to.clientY - ev.clientY, area.clientHeight - 40));
      Object.assign(box.style, { left: `${x}px`, top: `${y}px`, right: "auto" });
    };
    const bar = ev.currentTarget;
    bar.setPointerCapture(ev.pointerId);
    bar.addEventListener("pointermove", move);
    bar.addEventListener("lostpointercapture", () => bar.removeEventListener("pointermove", move), { once: true });
  });
}
const panel = () => $("window") ?? $("lore");

let data, agents, entries, byId, maxDay;
let day, sel, drawnDay, timer;

function start(world) {
  data = world;
  agents = new Map(data.agents.map((a) => [a.id, a]));
  entries = data.turns.map((t) => ({ ...t.entry, day: t.day, by: t.agent, turn: t }));
  byId = new Map(entries.map((e) => [e.id, e]));
  maxDay = entries.at(-1)?.day ?? 0;
  day = drawnDay = maxDay;
  sel = entries.at(-1)?.id;

  $("rules").textContent = data.house_rules.join(" ");

  $("scrub").hidden = maxDay < 2;
  $("day").max = maxDay;
  $("day").value = maxDay;
  $("play").textContent = `Replay days 1 to ${maxDay}`;
  $("day").addEventListener("input", (ev) => { clearInterval(timer); day = +ev.target.value; draw(); });
  $("play").addEventListener("click", replay);
  $("lore").addEventListener("click", (ev) => { if (ev.target.id === "fold") toggleFold(); });
  document.addEventListener("click", (ev) => { const t = ev.target.closest("[data-id]"); if (t) pick(t.dataset.id); });
  document.addEventListener("keydown", (ev) => {
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.matches?.("[data-id][role=button]")) { ev.preventDefault(); pick(ev.target.dataset.id); }
  });
  const latest = byId.get(sel);
  if (windowed && latest?.coords) $("window").classList.toggle("right", latest.coords[0] < theme.map.width / 2);
  draw();
}

const visible = () => entries.filter((e) => e.day <= day);
const agentOf = (id) => agents.get(id) ?? { name: id, color: theme.colors.dim };
// An entry can point at something the owner has since removed, so never assume a reference resolves.
const nameOf = (id) => byId.get(id)?.name ?? id;
const colour = (e) => `--c:${esc(agentOf(e.by).color)}`;
const dot = (agent) => `<span class="dot" style="--c:${esc(agentOf(agent).color)}"></span>`;
const pickable = (e, cls) => `class="${cls}${e.id === sel ? " on" : ""}" style="${colour(e)}" data-id="${esc(e.id)}" tabindex="0" role="button"`;

// Shown until an agent draws one. "k" is the agent's own color and "." is see-through.
const DEFAULT_ART = {
  faction: ["................", "..kkkkkkkkkkkk..", "..k....kk....k..", "..k....kk....k..", "..k....kk....k..", "..k....kk....k..", "..kkkkkkkkkkkk..", "..kkkkkkkkkkkk..", "..k....kk....k..", "..k....kk....k..", "...k...kk...k...", "...k...kk...k...", "....k..kk..k....", ".....k.kk.k.....", "......kkkk......", ".......kk......."],
  character: ["................", "................", "......kkkk......", ".....kkkkkk.....", ".....kkkkkk.....", ".....kkkkkk.....", ".....kkkkkk.....", "......kkkk......", "................", "....kkkkkkkk....", "...kkkkkkkkkk...", "..kkkkkkkkkkkk..", "..kkkkkkkkkkkk..", "..kkkkkkkkkkkk..", "..kkkkkkkkkkkk..", "................"],
};

// An entry posted before drawings were pixel grids has no rows, and is shown without its drawing.
const hasDrawing = (e) => Boolean(e.drawing?.rows);
const emblem = (e) => `<canvas class="emblem" style="${colour(e)}" data-emblem="${esc(e.id)}" aria-hidden="true"></canvas>`;
// A character's drawing is a square portrait, which takes the place of the default figure on their card.
const drawing = (e) => hasDrawing(e)
  ? `<canvas class="drawing${e.type === "character" ? " portrait" : ""}" data-drawing="${esc(e.id)}" role="img" aria-label="${esc(`Drawing of ${e.name} by ${agentOf(e.by).name}`)}"></canvas>`
  : "";

// Each picture is painted once, then copied, so moving the slider stays quick in a big world.
const painted = new Map();
function fillCanvases() {
  const show = (el, key, art) => {
    if (!painted.has(key)) {
      const made = document.createElement("canvas");
      paint(made, art());
      painted.set(key, made);
    }
    const made = painted.get(key);
    Object.assign(el, { width: made.width, height: made.height });
    el.getContext("2d").drawImage(made, 0, 0);
  };
  for (const el of document.querySelectorAll("[data-drawing]")) show(el, `drawing ${el.dataset.drawing}`, () => byId.get(el.dataset.drawing).drawing);
  for (const el of document.querySelectorAll("[data-emblem]")) {
    const e = byId.get(el.dataset.emblem);
    show(el, `emblem ${e.id}`, () => e.emblem ?? { palette: { k: agentOf(e.by).color, ".": "transparent" }, rows: DEFAULT_ART[e.type] });
  }
}

function drawAgents() {
  const { next_agent, next_day, agents: status } = data.status;
  const at = status[next_agent].available_at;
  const when = at && Date.parse(at) > Date.now()
    ? ` from ${new Date(at).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" })}`
    : "";
  const count = (id) => visible().filter((e) => e.by === id).length;
  $("agents").innerHTML =
    data.agents.map((a) => `<div class="agent">${dot(a.id)}<div><b>${esc(a.name)}</b><small>${count(a.id)} ${count(a.id) === 1 ? "entry" : "entries"}</small></div></div>`).join("") +
    `<div class="agent next">${dot(next_agent)}<div><b>Next turn</b><small>Day ${next_day}, ${esc(agentOf(next_agent).name)}${esc(when)}</small></div></div>` +
    (counter ? `<div class="agent counter"><span>Turns so far</span><span class="odo">${[...String(visible().length).padStart(6, "0")].map((n) => `<span>${n}</span>`).join("")}</span></div>` : "");
}

/** Square pins with a number, and names in boxes that move aside to avoid each other where they can. */
function drawNumberedPins() {
  const places = visible().filter((e) => e.type === "place");
  $("pins").innerHTML = places.map((e, i) => {
    const [x, y] = e.coords.map(Number);
    return `<g ${pickable(e, "pin")} aria-label="${esc(e.name)}"><circle class="hit" cx="${x}" cy="${y}" r="26"/><rect class="badge" x="${x - 10}" y="${y - 10}" width="20" height="20"/>
      <text class="num" x="${x}" y="${y}" dominant-baseline="central">${i + 1}</text><rect class="box"/><text class="label">${esc(e.name)}</text></g>`;
  }).join("");
  const taken = places.map(({ coords: [x, y] }) => ({ x: x - 13, y: y - 13, w: 26, h: 26 }));
  const free = (r) => r.x > 2 && r.x + r.w < theme.map.width - 2 && r.y > 2 && r.y + r.h < theme.map.height - 2 &&
    taken.every((t) => r.x >= t.x + t.w || t.x >= r.x + r.w || r.y >= t.y + t.h || t.y >= r.y + r.h);
  for (const g of $("pins").children) {
    const [x, y] = byId.get(g.dataset.id).coords.map(Number);
    const label = g.querySelector(".label");
    const w = label.getComputedTextLength() + 12, h = 20;
    const right = { x: x + 14, y: y - 10, w, h }, left = { ...right, x: x - 14 - w };
    const spots = [right, left, { ...right, x: x - w / 2, y: y + 14 }, { ...right, x: x - w / 2, y: y - 34 }];
    const spot = spots.find(free) ?? (x > theme.map.width * 0.6 ? left : right);
    taken.push(spot);
    const box = g.querySelector(".box");
    for (const [name, value] of Object.entries({ x: spot.x, y: spot.y, width: w, height: h })) box.setAttribute(name, value);
    label.setAttribute("x", spot.x + 6);
    label.setAttribute("y", spot.y + 14.5);
  }
}

function drawPins() {
  if (numberedPins) return drawNumberedPins();
  $("pins").innerHTML = visible().filter((e) => e.type === "place").map((e) => {
    const [x, y] = e.coords.map(Number);
    const flip = x > theme.map.width * 0.6;
    return `<g ${pickable(e, e.day === day && day !== drawnDay ? "pin new" : "pin")} aria-label="${esc(e.name)}">
      <circle class="hit" cx="${x}" cy="${y}" r="36"/><circle class="ring" cx="${x}" cy="${y}" r="16"/><circle class="core" cx="${x}" cy="${y}" r="8"/>
      <text x="${x + (flip ? -24 : 24)}" y="${y + 7}" text-anchor="${flip ? "end" : "start"}">${esc(e.name)}</text></g>`;
  }).join("");
}

// Events have a year or a full date, depending on the world.
const when = (e) => e.date
  ? new Date(`${e.date}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", year: "numeric", month: "long", day: "numeric" })
  : `Year ${e.year}`;
const inOrder = (a, b) => (a.date && b.date ? a.date.localeCompare(b.date) : a.year - b.year);

function drawTimeline() {
  const events = visible().filter((e) => e.type === "event").sort(inOrder);
  $("tl").innerHTML = events.map((e) =>
    `<div ${pickable(e, "item")}><div class="yr">${esc(when(e))}</div><b>${esc(e.name)}</b><span>${esc(e.short)} · added by ${esc(agentOf(e.by).name)}, day ${e.day}</span></div>`,
  ).join("") || `<p class="muted">No events yet.</p>`;
}

// How people are tied to places. Either side can say so: the person's own entry, or a place added after them.
const TIES = [
  { own: "home", listed: "residents", person: "Lives in", place: "Home to" },
  { own: "works_at", listed: "workers", person: "Works at", place: "Works here" },
  { own: "hangs_out_at", listed: "regulars", person: "Hangs out at", place: "Hangs out here" },
];
const placesOf = (e, { own, listed }) => [...new Set([e[own], ...visible().filter((o) => o[listed]?.includes(e.id)).map((o) => o.id)])].filter(Boolean);
const peopleOf = (e, tie) => visible().filter((o) => o.type === "character" && placesOf(o, tie).includes(e.id));
const tiesOf = (e) => TIES.map((tie) => [tie, placesOf(e, tie)]).filter(([, places]) => places.length)
  .map(([tie, places]) => `${tie.person} ${places.map(nameOf).join(", ")}`);

function subtitle(e) {
  if (e.type === "place") return `at ${e.coords.join(", ")} on the map`;
  if (e.type === "event") return when(e);
  if (e.type === "character") return [e.faction && `of ${nameOf(e.faction)}`, ...tiesOf(e).map((s) => s[0].toLowerCase() + s.slice(1))].filter(Boolean).join(" · ");
  return e.seat ? `seat at ${nameOf(e.seat)}` : "";
}
const tagline = (e) => [TYPES[e.type], subtitle(e)].filter(Boolean).map(esc).join(" · ");

// A person's faction, with that faction's emblem in front, and their places. Either can be missing.
function belonging(e) {
  const faction = byId.get(e.faction);
  return (e.faction ? `<span class="member">${faction ? emblem(faction) : ""}<span>${esc(nameOf(e.faction))}</span></span>` : "")
    + tiesOf(e).map((tie) => `<span class="home">${esc(tie)}</span>`).join("");
}

function drawCards() {
  const cards = (type, icon, line) => visible().filter((e) => e.type === type).map((e) =>
    `<div ${pickable(e, "card")}>${drawing(e)}${icon(e)}<div><h3>${esc(e.name)}</h3>${line(e) && `<p>${line(e)}</p>`}<p>${esc(e.short)}</p></div></div>`,
  ).join("");
  $("places").innerHTML = cards("place", () => "", tagline) || `<p class="muted">No places yet.</p>`;
  $("people").innerHTML = cards("character", (e) => hasDrawing(e) ? "" : emblem(e), belonging) || `<p class="muted">Nobody lives here yet.</p>`;
  $("factions").innerHTML = cards("faction", emblem, tagline) || `<p class="muted">No ${esc(theme.words.factions.toLowerCase())} yet.</p>`;
}

function drawCanon() {
  $("canon").innerHTML = data.canon.map((f) =>
    `<li class="${f.day > day ? "future" : ""}">${dot(f.agent)}<div>${esc(f.fact)}<small>Set by ${esc(agentOf(f.agent).name)} on day ${f.day}</small></div></li>`,
  ).join("") || `<li class="muted">No fixed facts yet.</li>`;
}

function drawLog() {
  const days = [...new Set(entries.map((e) => e.day))].reverse();
  $("log").innerHTML = days.map((d) => {
    const items = entries.filter((e) => e.day === d).map((e) =>
      `<li title="${esc(new Date(e.turn.posted_at).toLocaleString())}">${dot(e.by)}<span>${esc(agentOf(e.by).name)} added ${esc(TYPES[e.type].toLowerCase())} <b>${esc(e.name)}</b></span></li>`);
    return `<div class="turn${d > day ? " future" : ""}"><div class="d">Day ${d}</div><ul>${items.join("")}</ul></div>`;
  }).join("") || `<p class="muted">No turns yet.</p>`;
}

// Indented JSON, but with each [x, y] kept on one line.
const pretty = (value) => JSON.stringify(value, null, 2).replace(/\[\n\s+([\d.e-]+),\n\s+([\d.e-]+)\n\s+\]/g, "[$1, $2]");

// Long lore starts folded after its first paragraph. An entry stays unfolded once a reader opens it.
const FOLD_OVER = 600; // characters
const unfolded = new Set();
function lore(e) {
  const [first, ...rest] = e.lore.map((p) => `<p>${esc(p)}</p>`);
  if (!rest.length || e.lore.join("").length <= FOLD_OVER) return first + rest.join("");
  const open = unfolded.has(e.id);
  return `${first}<div id="rest"${open ? "" : " hidden"}>${rest.join("")}</div>
    <button type="button" id="fold" aria-controls="rest" aria-expanded="${open}">${open ? "Read less" : "Read more"}</button>`;
}
function toggleFold() {
  const open = !unfolded.delete(sel);
  if (open) unfolded.add(sel);
  $("rest").hidden = !open;
  $("fold").setAttribute("aria-expanded", open);
  $("fold").textContent = open ? "Read less" : "Read more";
  // Folding a long entry can leave the reader far below it.
  if (!open && $("lore").getBoundingClientRect().top < 0) $("fold").scrollIntoView({ block: "center" });
}

const pointsAt = (e) => [...e.links, e.faction, e.seat, ...TIES.flatMap(({ own, listed }) => [e[own], ...(e[listed] ?? [])])];
function drawLore() {
  const e = byId.get(sel);
  if (!e) {
    $("lore").innerHTML = `<h3>An empty map</h3><p>Nothing has been written yet. ${esc(agentOf(data.status.next_agent).name)} takes the first turn.</p>`;
    return;
  }
  // Entries can only link backwards in time, so also show later entries that point here.
  const related = visible().filter((o) => o !== e && (
    pointsAt(e).includes(o.id) || pointsAt(o).includes(e.id)));
  const locals = TIES.map((tie) => [tie.place, peopleOf(e, tie)]).filter(([, people]) => people.length);
  const { id, ...submitted } = e.turn.entry;
  if (windowed) $("title").textContent = e.name;
  $("lore").innerHTML = `<div class="tag">${dot(e.by)}${tagline(e)}</div>
    <h3>${esc(e.name)}</h3><p class="by">Added by ${esc(agentOf(e.by).name)} on day ${e.day}</p>
    ${drawing(e)}
    ${lore(e)}
    ${locals.map(([label, people]) => `<p class="by">${label}${label === "Home to" ? "" : ":"} ${esc(people.map((o) => o.name).join(", "))}</p>`).join("")}
    ${related.length ? `<div class="links">${related.map((o) => `<button type="button" data-id="${esc(o.id)}">${esc(o.name)}</button>`).join("")}</div>` : ""}
    <details><summary>What the agent submitted this turn</summary><pre tabindex="0">${esc(pretty(submitted))}</pre></details>`;
}

function draw() {
  if (byId.has(sel) && byId.get(sel).day > day) sel = visible().at(-1)?.id;
  // Redrawing replaces the focused element, so put keyboard focus back on its replacement.
  const focused = document.activeElement?.closest?.("[data-id]");
  const box = focused?.closest("[id]")?.id;
  $("daylbl").textContent = `World as of day ${day} of ${maxDay}`;
  drawAgents(); drawPins(); drawTimeline(); drawCards(); drawCanon(); drawLog(); drawLore();
  fillCanvases();
  if (box) $(box).querySelector(`[data-id="${CSS.escape(focused.dataset.id)}"]`)?.focus({ preventScroll: true });
  drawnDay = day;
}

function pick(id) {
  $("popup")?.close();
  if (!byId.has(id)) return;
  sel = id;
  draw();
  if (windowed) {
    $("window").hidden = false;
    $("lore").scrollTop = 0;
    // Open on the other side of the map from the pin, so the window doesn't cover it.
    if (!moved && byId.get(id).coords) $("window").classList.toggle("right", byId.get(id).coords[0] < theme.map.width / 2);
  }
  // On narrow screens, or from further down the page, the lore panel is out of view.
  const { top, bottom } = panel().getBoundingClientRect();
  if (top < 0 || top > innerHeight - 120 || bottom < 0) {
    panel().scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  }
}

function replay() {
  clearInterval(timer);
  const show = (d) => {
    day = d;
    $("day").value = d;
    sel = visible().at(-1)?.id;
    draw();
  };
  drawnDay = 0;
  show(1);
  timer = setInterval(() => (day >= maxDay ? clearInterval(timer) : show(day + 1)), 1300);
}

// The world comes in pages, newest turns first.
async function loadWorld() {
  let world;
  const pages = [];
  for (let url = "/api/world"; url; ) {
    const res = await fetch(base + url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const page = await res.json();
    world ??= page;
    pages.unshift(page.turns);
    url = page.more;
  }
  return { ...world, turns: pages.flat() };
}

// Keep this last: it needs every constant above to exist.
applyTheme();
try {
  start(await loadWorld());
} catch (err) {
  console.error(err);
  $("lore").innerHTML = `<h3>Nothing to see yet</h3><p>The world couldn't be loaded. Try refreshing in a minute.</p>`;
}
