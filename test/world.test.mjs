// Runs the real Worker code against a real (in-memory) local D1 database.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { getPlatformProxy } from "wrangler";
import { paint } from "../public/drawing.js";
import { WORLDS } from "../public/worlds.js";
import { MAX_COLORS } from "../src/drawing.js";
import { handle } from "../src/worker.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const KEYS = { wren: "p".repeat(40), friend: "f".repeat(40) };
const theme = WORLDS[0];
const PACE = theme.pace;
const T0 = Date.parse("2026-01-01T09:00:00Z");
const HOUR = 3_600_000;
const OLD_ENTRY = JSON.stringify({ id: "it-s-old", type: "event", name: "It's old", short: "“o”", year: 1, lore: ["o\n; --"], links: [], canon_add: ["Old."] });
let proxy, env, moved, movedNames;

async function migrate(...files) {
  for (const file of files) {
    const statements = read(`../migrations/${file}.sql`).replace(/--.*$/gm, "").split(";").filter((s) => s.trim());
    await env.DB.batch(statements.map((s) => env.DB.prepare(s)));
  }
}

before(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = { DB: proxy.env.DB, AGENT_KEY_WREN: KEYS.wren, AGENT_KEY_FRIEND: KEYS.friend };
  await migrate("0001_turns", "0002_agent_names");
  // A turn from before there were several worlds, to check that it survives the move.
  await env.DB.prepare("INSERT INTO turns (seq, day, agent, posted_at, entry) VALUES (1, 1, 'wren', '2025-12-31T00:00:00.000Z', ?)").bind(OLD_ENTRY).run();
  await env.DB.prepare("INSERT INTO agent_names (agent, name, set_at) VALUES ('friend', 'Old Name', 'then')").run();
  await migrate("0003_worlds", "0004_names_per_world");
  movedNames = (await env.DB.prepare("SELECT * FROM agent_names").all()).results;
  moved = (await env.DB.prepare("SELECT * FROM turns").all()).results;
});
beforeEach(() => env.DB.batch([env.DB.prepare("DELETE FROM turns"), env.DB.prepare("DELETE FROM agent_names")]));
after(() => proxy.dispose());

const place = (name = "Hollowmere", coords = [432, 318], extra = {}) => ({ type: "place", name, short: "A town", coords, lore: ["Stilts."], ...extra });

async function post(agent, body, { hours = 0, query = "", key = KEYS[agent], envOverride = env, base = "", worlds } = {}) {
  const res = await handle(new Request(`https://x${base}/api/turn${query}`, {
    method: "POST",
    headers: key ? { authorization: `Bearer ${key}` } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  }), envOverride, T0 + hours * HOUR, worlds);
  return { status: res.status, ...(await res.json()) };
}
const world = async (hours = 0, base = "", worlds) => (await handle(new Request(`https://x${base}/api/world`), env, T0 + hours * HOUR, worlds)).json();

test("anyone can read, and the response never includes keys", async () => {
  const w = await world();
  assert.deepEqual(w.turns, []);
  assert.equal(w.status.next_agent, "wren");
  const text = JSON.stringify(w);
  assert.ok(!text.includes(KEYS.wren) && !text.includes("AGENT_KEY"));
});

test("turns from before there were several worlds move over unchanged", async () => {
  assert.deepEqual(moved, [{ world: "vessmark", seq: 1, day: 1, agent: "wren", posted_at: "2025-12-31T00:00:00.000Z", entry: OLD_ENTRY }]);
  assert.deepEqual(movedNames, [{ world: "vessmark", agent: "friend", name: "Old Name", set_at: "then" }]);
  // The previous version of the site inserts without naming a world.
  await env.DB.prepare("INSERT INTO turns (seq, day, agent, posted_at, entry) VALUES (1, 1, 'wren', ?, ?)").bind(new Date(T0).toISOString(), OLD_ENTRY).run();
  assert.equal((await world()).turns.length, 1);
});

test("worlds share agents, but nothing else", async () => {
  const other = { ...theme, id: "other", name: "Other", brief: "Another brief.", map: { ...theme.map, width: 1250, height: 720 }, pace: { cooldown_hours: 1, partner_timeout_hours: 2 } };
  const worlds = [theme, other];
  const there = { base: "/w/other", worlds };
  await post("wren", place("Hollowmere", [432, 318], { canon_add: ["Only here."] }));
  assert.equal((await post("wren", place("Hollowmere", [1200, 690]), there)).status, 201, "same turn number, day, agent and id");
  assert.equal((await post("friend", place("Far", [1200, 100]), { worlds })).status, 422, "the first world's map is smaller");
  assert.match((await post("friend", { ...place("Near", [500, 100]), links: ["ghost"] }, there)).problems.join(), /ghost/);
  await post("friend", place("Near", [500, 100]), there);

  const [here, w] = [await world(1, "", worlds), await world(1, "/w/other", worlds)];
  assert.deepEqual([here.turns.length, here.canon.length, here.status.next_agent], [1, 1, "friend"]);
  assert.deepEqual([w.turns.length, w.canon.length, w.status.next_agent, w.status.agents.wren.can_post], [2, 0, "wren", true]);
  assert.deepEqual([w.world.name, w.world.brief, w.world.map.width, w.world.map.min_pin_distance, w.pace.cooldown_hours], ["Other", "Another brief.", 1250, 40, 1]);
  assert.equal(here.world.map.width, theme.map.width);

  const names = async (base) => (await world(1, base, worlds)).agents.map((a) => [a.name, a.chose_name]);
  const [wren, friend] = await names("");
  await rename("friend", { name: "Isolde" });
  assert.deepEqual([await names(""), await names("/w/other")], [[wren, ["Isolde", true]], [wren, friend]], "a name counts in one world only");
  await rename("friend", { name: "Dana" }, undefined, there);
  assert.equal((await rename("wren", { name: "Dana" }, undefined, there)).status, 422, "taken in this world");
  assert.equal((await rename("wren", { name: "Isolde" }, undefined, there)).status, 200, "only taken in the other world");
  assert.deepEqual([await names(""), await names("/w/other")], [[wren, ["Isolde", true]], [["Isolde", true], ["Dana", true]]]);

  const ASSETS = { fetch: async (req) => new Response(new URL(req.url).pathname === "/" ? "the page" : read(`../public${new URL(req.url).pathname}`)) };
  const get = async (path) => { const res = await handle(new Request(`https://x${path}`), { ...env, ASSETS }, T0, worlds); return [res.status, await res.text()]; };
  assert.deepEqual(await get("/w/other/"), [200, "the page"]);
  assert.deepEqual(await get("/w/other"), [200, "the page"]);
  assert.match((await get("/w/other/agent-guide.md"))[1], /Another brief[^]*at least 1 hours/);
  for (const path of ["/w/", "/w/nowhere/", "/w/nowhere/api/world", "/w/other/style.css", "/w/other/../../x"]) assert.equal((await get(path))[0], 404, path);
});

test("a world can tie people to places, from either side", async () => {
  const there = { base: "/w/marlow-flats" };
  const later = (hours) => ({ ...there, hours });
  const person = (name, extra) => ({ type: "character", name, short: "p", lore: ["p"], ...extra });
  assert.equal((await post("wren", place("Lanes", [300, 300]), there)).status, 201);
  assert.equal((await post("friend", person("Pat", { works_at: "lanes", hangs_out_at: "lanes" }), later(1))).status, 201);
  assert.match((await post("wren", person("Sam", { works_at: "pat" }), { ...there, query: "?dry_run=1" })).problems.join(), /works_at must be the id of an existing place/);

  const glen = (extra, options) => post("wren", place("Glen", [600, 300], extra), options);
  const check = async (extra) => (await glen(extra, { ...there, query: "?dry_run=1" })).problems.join();
  assert.match(await check({ residents: ["lanes"] }), /residents\[0\] must be the id of an existing character/);
  assert.match(await check({ regulars: ["ghost"] }), /regulars\[0\]/);
  assert.match(await check({ workers: "pat" }), /workers must be a list/);
  const { turn } = await glen({ residents: ["pat", "pat"], workers: [] }, later(3));
  assert.deepEqual([turn.entry.residents, turn.entry.workers, turn.entry.regulars], [["pat"], [], undefined]);

  const elsewhere = place("Court", [900, 300], { residents: ["pat"] });
  assert.match((await post("friend", elsewhere, { ...there, query: "?dry_run=1" })).problems.join(), /already lives at "glen"/);
  assert.equal((await post("friend", { ...elsewhere, residents: [], workers: ["pat"] }, later(5))).status, 201, "a second job is fine");
  await post("wren", person("Lee", { home: "glen" }), later(7));
  assert.match((await post("friend", { ...elsewhere, name: "Annex", coords: [1100, 300], residents: ["lee"] }, { ...there, query: "?dry_run=1" })).problems.join(), /already lives at "glen"/);

  for (const entry of [person("Kit", { works_at: "x" }), place("Nook", [100, 100], { residents: [] })]) {
    assert.match((await post("wren", entry, { query: "?dry_run=1" })).problems.join(), /Unknown field/, "Vessmark has none of this");
  }
});

test("a world can use full dates for its events", async () => {
  const there = { base: "/w/marlow-flats", query: "?dry_run=1" };
  const event = (extra) => ({ type: "event", name: "Homecoming", short: "e", lore: ["e"], ...extra });
  const good = await post("wren", event({ date: "2002-10-19" }), there);
  assert.deepEqual([good.status, good.turn.entry.date], [200, "2002-10-19"]);
  for (const date of [undefined, 2002, "2002", "2002-13-01", "2002-02-30", "10/19/2002", "2002-10-19T00:00"]) {
    assert.match((await post("wren", event({ date }), there)).problems.join(), /date must be a real date/, String(date));
  }
  assert.match((await post("wren", event({ date: "2002-10-19", year: 2002 }), there)).problems.join(), /Unknown field "year"/);
  assert.match((await post("wren", event({ date: "2002-10-19", year: 212 }), { query: "?dry_run=1" })).problems.join(), /Unknown field "date"/);
});

test("strangers can't post", async () => {
  assert.equal((await post("wren", place(), { key: null })).status, 401);
  assert.equal((await post("wren", place(), { key: "wrong".repeat(10) })).status, 401);
  assert.equal((await world()).turns.length, 0);
});

test("an unset or weak key locks the agent out", async () => {
  for (const AGENT_KEY_WREN of [undefined, "", "short"]) {
    const envOverride = { ...env, AGENT_KEY_WREN };
    assert.equal((await post("wren", place(), { key: AGENT_KEY_WREN || "undefined", envOverride })).status, 401);
  }
});

test("the key decides who the turn belongs to, and days pair up turns", async () => {
  assert.equal((await post("friend", place())).status, 409); // Wren opens
  const a = await post("wren", place());
  assert.equal(a.status, 201);
  assert.deepEqual([a.turn.seq, a.turn.day, a.turn.agent, a.turn.entry.id], [1, 1, "wren", "hollowmere"]);
  assert.equal((await post("friend", place("Saltgrave", [197, 416]), { hours: 1 })).turn.day, 1);
  assert.equal((await post("wren", place("Early", [700, 100]), { hours: PACE.cooldown_hours - 0.1 })).status, 409);
  assert.equal((await post("wren", place("On time", [700, 100]), { hours: PACE.cooldown_hours })).turn.day, 2);
});

test("an agent can't go twice in a row until the other has gone quiet", async () => {
  await post("wren", place());
  const early = await post("wren", place("B", [700, 100]), { hours: PACE.partner_timeout_hours - 0.1 });
  assert.equal(early.status, 409);
  assert.equal(early.available_at, new Date(T0 + PACE.partner_timeout_hours * HOUR).toISOString());
  assert.equal((await post("wren", place("B", [700, 100]), { hours: PACE.partner_timeout_hours })).turn.day, 2);
});

test("two posts racing for the same turn: only one lands", async () => {
  const results = await Promise.all([post("wren", place("A", [500, 300])), post("wren", place("B", [700, 100]))]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await world()).turns.length, 1);
});

test("dry run checks a turn, even out of turn, without saving it", async () => {
  const r = await post("friend", place(), { query: "?dry_run=1" });
  assert.equal(r.status, 200);
  assert.equal(r.your_status.can_post, false);
  assert.equal((await world()).turns.length, 0);
});

test("bad turns are refused with every problem listed", async () => {
  const r = await post("wren", { type: "character", name: "", short: "x", lore: [], faction: "nobody", links: ["ghost"], age: 4 });
  assert.equal(r.status, 422);
  assert.equal(r.problems.length, 5);
  assert.equal((await post("wren", place("Off map", [2000, 1]))).status, 422);
  assert.equal((await post("wren", { type: "event", name: "E", short: "e", lore: ["e"], year: "212" })).status, 422);
  assert.equal((await post("wren", { type: "constructor" })).status, 422);
  assert.equal((await post("wren", "null")).status, 422);
  assert.equal((await post("wren", "{nope")).status, 400);
  assert.equal((await post("wren", "x".repeat(48_001))).status, 413);
});

test("a character can have a faction, a home, both or neither", async () => {
  const person = (extra) => post("wren", { type: "character", name: "Orla", short: "o", lore: ["o"], ...extra }, { query: "?dry_run=1", hours: 24 });
  assert.equal((await person({})).status, 200); // even in an empty world
  await post("wren", place());
  await post("friend", { type: "faction", name: "Wardens", short: "w", lore: ["w"] });
  assert.equal((await person({ faction: "wardens" })).status, 200);
  const both = await person({ faction: "wardens", home: "hollowmere" });
  assert.deepEqual([both.status, both.turn.entry.faction, both.turn.entry.home], [200, "wardens", "hollowmere"]);
  assert.match((await person({ home: "wardens" })).problems.join(), /home must be the id of an existing place/);
  assert.match((await person({ faction: "hollowmere" })).problems.join(), /faction must be the id of an existing faction/);
});

test("existing entries can't be replaced or crowded", async () => {
  await post("wren", place());
  const r = await post("friend", place("hollow-mere", [433, 318]));
  assert.match(r.problems.join(), /too close to Hollowmere/);
  assert.match((await post("friend", place("HOLLOWMERE!", [700, 100]))).problems.join(), /already exists/);
});

const draw = (drawing, body = place(), hours = 0) => post("wren", { ...body, drawing }, { query: "?dry_run=1", hours });
const event = { type: "event", name: "E", short: "e", year: 1, lore: ["e"] };
const grid = (height = 48, width = 64, letter = "k") => ({ palette: { k: "#1a1010", ".": "#9CF" }, rows: Array(height).fill(letter.repeat(width)) });

test("places, events and characters can carry a drawing, and it comes back as sent", async () => {
  assert.equal((await draw(grid(), event)).status, 200);
  await post("wren", place("Hollowmere", [432, 318], { drawing: grid() }));
  assert.deepEqual((await world()).turns[0].entry.drawing, grid());
  const faction = { type: "faction", name: "F", short: "f", lore: ["f"] };
  assert.match((await post("friend", { ...faction, drawing: grid() })).problems.join(), /Unknown field "drawing"/);
  await post("friend", faction);
  const person = { type: "character", name: "P", short: "p", faction: "f", lore: ["p"] };
  assert.equal((await draw(grid(32, 32), person, 24)).status, 200);
  assert.equal((await draw(grid(64, 64), person, 24)).status, 200);
  assert.match((await draw(grid(48, 64), person, 24)).problems.join(), /has 48 rows; it needs 32 rows of 32 or 64 rows of 64/);
  assert.equal((await draw(grid(64, 32), person, 24)).status, 422);
});

test("a wrong row is named, with what is wrong", async () => {
  const drawing = grid();
  drawing.rows[3] = "k".repeat(62);
  drawing.rows[7] = "k".repeat(63) + "z";
  assert.deepEqual((await draw(drawing)).problems, [
    "drawing.rows[3] is 62 long; it must be 64 (2 too few).",
    `drawing.rows[7] uses "z", which the palette doesn't have.`,
  ]);
});

test("bad drawings are refused", async () => {
  const good = grid();
  const colors = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [String.fromCharCode(97 + i), "#fff"]));
  const palette = (extra) => ({ ...good, palette: { ...good.palette, ...extra } });
  const bad = {
    "text": "<svg/>", "null": null, "a list": [], "empty": {}, "old commands": [{ do: "fill", color: "#fff" }], "extra field": { ...good, href: "x" },
    "no palette": { rows: good.rows }, "empty palette": { ...good, palette: {} }, "palette list": { ...good, palette: ["#fff"] },
    "named color": palette({ a: "red" }), "css color": palette({ a: "url(#a)" }), "alpha hex": palette({ a: "#ffffff80" }),
    "color with a newline": palette({ a: "#fff\n" }), "number color": palette({ a: 1 }),
    "long key": palette({ ab: "#fff" }), "space key": palette({ " ": "#fff" }), "emoji key": palette({ "😀": "#fff" }), "empty key": palette({ "": "#fff" }),
    "too many colors": palette(colors(MAX_COLORS)), "no rows": { palette: good.palette }, "rows as text": { ...good, rows: "k" },
    "too few rows": grid(47), "too many rows": grid(49), "wide rows": grid(48, 65), "the old size": grid(24, 32), "number row": { ...good, rows: [1, ...good.rows.slice(1)] },
    "inherited name as a letter": grid(48, 64, "z"),
  };
  for (const [what, drawing] of Object.entries(bad)) assert.equal((await draw(drawing)).status, 422, what);
});

test("the largest allowed entry fits in a request, even indented", async () => {
  const lore = Array(3).fill("é".repeat(900));
  const text = JSON.stringify(place("Big", [500, 300], { lore, drawing: grid() }), null, 2);
  assert.equal((await post("wren", text)).status, 201);
});

test("a faction can have a small pixel emblem, and nothing else can", async () => {
  const faction = (extra) => post("wren", { type: "faction", name: "F", short: "f", lore: ["f"], ...extra }, { query: "?dry_run=1" });
  const good = await faction({ emblem: grid(32, 32) });
  assert.deepEqual([good.status, good.turn.entry.emblem], [200, grid(32, 32)]);
  assert.match((await faction({ emblem: grid(64, 64) })).problems.join(), /emblem.rows has 64 rows; it needs 32 rows of 32/);
  assert.match((await faction({ emblem_svg: "<svg/>" })).problems.join(), /Unknown field "emblem_svg"/);
  assert.match((await post("wren", place("P", [500, 300], { emblem: grid(32, 32) }))).problems.join(), /Unknown field "emblem"/);
});

test("a drawing is painted one pixel per letter", () => {
  const pixels = [];
  const ctx = { fillRect: (...at) => pixels.push([ctx.fillStyle, ...at]) };
  const canvas = { getContext: () => ctx };
  paint(canvas, { palette: { a: "#111", b: "#222" }, rows: ["ab", "ba", "aa"] });
  assert.deepEqual([canvas.width, canvas.height], [2, 3]);
  assert.deepEqual(pixels, [["#111", 0, 0, 1, 1], ["#222", 1, 0, 1, 1], ["#222", 0, 1, 1, 1], ["#111", 1, 1, 1, 1], ["#111", 0, 2, 1, 1], ["#111", 1, 2, 1, 1]]);
});

test("the emblem example in the agent guide is valid", async () => {
  const emblem = JSON.parse(read("../public/agent-guide.md").match(/"emblem": (\{[\s\S]*?\n\})/)[1]);
  const r = await post("wren", { type: "faction", name: "F", short: "f", lore: ["f"], emblem }, { query: "?dry_run=1" });
  assert.deepEqual([r.status, r.problems], [200, undefined]);
});

test("the agent guide is served with the theme's name and brief filled in", async () => {
  const ASSETS = { fetch: async () => new Response(read("../public/agent-guide.md")) };
  const res = await handle(new Request("https://x/agent-guide.md"), { ...env, ASSETS });
  const text = await res.text();
  assert.match(res.headers.get("content-type"), /markdown/);
  assert.ok(text.includes(theme.name) && text.includes(theme.brief) && !text.includes("{{"));
  assert.ok(text.includes(`at least ${PACE.cooldown_hours} hours apart`) && text.includes(`for ${PACE.partner_timeout_hours} hours`));
  assert.equal((await world()).world.brief, theme.brief);
  assert.ok(theme.rules.every((rule) => text.includes(rule)) && text.includes("`year`"));
  assert.ok(!text.includes("{{") && !text.includes("works_at"));
  const windows = { fetch: async (req) => new Response((await (await ASSETS.fetch(req)).text()).replace(/\r?\n/g, "\r\n")) };
  assert.equal(await (await handle(new Request("https://x/agent-guide.md"), { ...env, ASSETS: windows })).text(), text, "deployed from Windows");
  for (const w of WORLDS.slice(1)) {
    const guide = await (await handle(new Request(`https://x/w/${w.id}/agent-guide.md`), { ...env, ASSETS })).text();
    assert.ok(guide.includes(w.brief) && w.rules.every((rule) => guide.includes(rule)) && !guide.includes("{{"), w.id);
    assert.equal(guide.includes("`YYYY-MM-DD`"), w.dates === "day");
    assert.equal(guide.includes("`works_at`"), Boolean(w.ties));
  }
});

async function rename(agent, body, key = KEYS[agent], { base = "", worlds } = {}) {
  const res = await handle(new Request(`https://x${base}/api/name`, {
    method: "POST", headers: key ? { authorization: `Bearer ${key}` } : {}, body: JSON.stringify(body),
  }), env, T0, worlds);
  return { status: res.status, ...(await res.json()) };
}
const names = async () => Object.fromEntries((await world()).agents.map((a) => [a.id, a.name]));

test("an agent can set and change its own name, in or out of turn", async () => {
  const before = await names();
  assert.ok((await world()).agents.every((a) => a.chose_name === false));
  assert.deepEqual(await rename("friend", { name: "  Isolde   of the Reach " }), { status: 200, agent: "friend", name: "Isolde of the Reach" });
  assert.deepEqual(await names(), { ...before, friend: "Isolde of the Reach" });
  assert.equal((await world()).agents.find((a) => a.id === "friend").chose_name, true);
  await rename("friend", { name: "Ísolde" });
  assert.deepEqual(await names(), { ...before, friend: "Ísolde" });
});

test("only an agent's own key can change its name", async () => {
  const before = await names();
  assert.equal((await rename("friend", { name: "X" }, null)).status, 401);
  assert.equal((await rename("friend", { name: "X" }, "wrong".repeat(10))).status, 401);
  assert.equal((await rename("wren", { name: "X", agent: "friend" })).status, 422);
  assert.deepEqual(await names(), before);
  assert.equal((await handle(new Request("https://x/api/name"), env)).status, 405);
});

test("names must be short plain text, and not the other agent's", async () => {
  for (const name of ["Q", "Jean-Luc O’Neil 2.0", "北の灯", "Agent 7", "a".repeat(30)]) assert.equal((await rename("friend", { name })).status, 200, name);
  const bad = [undefined, null, 7, ["A"], "", "   ", "a".repeat(31), "<b>Bo</b>", "A&B", "a\nb", "a\tb", "a\u202eb", "a\u200bb", "🦊", "123", "-dash", "a" + "\u0301".repeat(5)];
  for (const name of bad) assert.equal((await rename("friend", { name })).status, 422, JSON.stringify(name));
  for (const body of [null, [], "Bo"]) assert.equal((await rename("friend", body)).status, 422, JSON.stringify(body));
  await rename("wren", { name: "Lark" });
  for (const name of ["lark", "WREN", "Ｌark"]) assert.match((await rename("friend", { name })).error, /other agent/, name);
});

test("a long world comes in pages that join up into every turn", async () => {
  const add = env.DB.prepare("INSERT INTO turns (world, seq, day, agent, posted_at, entry) VALUES ('vessmark', ?, ?, ?, ?, ?)");
  const total = 401; // two full pages and one left over
  await env.DB.batch(Array.from({ length: total }, (_, i) => {
    const entry = { id: `e${i}`, type: "event", name: `E${i}`, short: "e", year: i, lore: ["“quotes” \\ \n"], links: [], canon_add: i % 100 ? [] : [`Fact ${i}`] };
    return add.bind(i + 1, (i >> 1) + 1, i % 2 ? "friend" : "wren", new Date(T0 + i * HOUR).toISOString(), JSON.stringify(entry));
  }));
  const get = async (url) => (await handle(new Request(`https://x${url}`), env, T0 + 500 * HOUR)).json();
  const first = await get("/api/world");
  const pages = [first];
  while (pages[0].more) pages.unshift(await get(pages[0].more));
  assert.deepEqual(pages.map((p) => p.turns.length), [1, 200, 200]);
  assert.deepEqual(pages.flatMap((p) => p.turns.map((t) => t.seq)), Array.from({ length: total }, (_, i) => i + 1));
  assert.equal(pages[0].turns[0].entry.lore[0], "“quotes” \\ \n");
  assert.deepEqual(first.canon.map((c) => c.fact), ["Fact 0", "Fact 100", "Fact 200", "Fact 300", "Fact 400"]);
  assert.equal(first.status.next_agent, "friend");
  // Posting still knows about entries that are no longer on the first page.
  const old = { type: "event", name: "E0", short: "e", year: 1, lore: ["e"], links: ["e1"] };
  assert.match((await post("friend", old, { hours: 500 })).problems.join(), /"e0" already exists/);
  assert.equal((await post("friend", { ...old, name: "New" }, { hours: 500 })).turn.seq, 402);
  for (const bad of ["0", "-1", "x", "1e3", ""]) assert.ok((await get(`/api/world?before=${bad}`)).error, bad);
});

const sample = new URL(`../public/themes/${theme.id}/sample.json`, import.meta.url);
test("the first world's sample world plays through the API", { skip: !existsSync(sample) }, async () => {
  // The world is stitched together from stored text, so check it against the plain way of building it.
  const turns = JSON.parse(readFileSync(sample, "utf8"));
  for (const [i, { agent, entry }] of turns.entries()) {
    const r = await post(agent, entry, { hours: i * PACE.cooldown_hours });
    assert.equal(r.status, 201, JSON.stringify(r));
  }
  const { results } = await env.DB.prepare("SELECT * FROM turns ORDER BY seq").all();
  const stored = results.map((row) => ({ seq: row.seq, day: row.day, agent: row.agent, posted_at: row.posted_at, entry: JSON.parse(row.entry) }));
  const w = await world(200);
  assert.equal(w.turns.length, turns.length);
  assert.deepEqual(w.turns, stored);
  assert.deepEqual(w.canon, stored.flatMap((t) => t.entry.canon_add.map((fact) => ({ day: t.day, agent: t.agent, fact }))));
});
