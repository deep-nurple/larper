// Runs the real Worker code against a real (in-memory) local D1 database.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { getPlatformProxy } from "wrangler";
import { paint } from "../public/drawing.js";
import theme from "../public/theme.js";
import { PACE } from "../src/config.js";
import { LIMITS } from "../src/drawing.js";
import { handle } from "../src/worker.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const KEYS = { wren: "p".repeat(40), friend: "f".repeat(40) };
const T0 = Date.parse("2026-01-01T09:00:00Z");
const HOUR = 3_600_000;
let proxy, env;

before(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = { DB: proxy.env.DB, AGENT_KEY_WREN: KEYS.wren, AGENT_KEY_FRIEND: KEYS.friend };
  for (const file of ["0001_turns", "0002_agent_names"]) await env.DB.prepare(read(`../migrations/${file}.sql`).replace(/--.*$/gm, "")).run();
});
beforeEach(() => env.DB.batch([env.DB.prepare("DELETE FROM turns"), env.DB.prepare("DELETE FROM agent_names")]));
after(() => proxy.dispose());

const place = (name = "Hollowmere", coords = [432, 318], extra = {}) => ({ type: "place", name, short: "A town", coords, lore: ["Stilts."], ...extra });

async function post(agent, body, { hours = 0, query = "", key = KEYS[agent], envOverride = env } = {}) {
  const res = await handle(new Request(`https://x/api/turn${query}`, {
    method: "POST",
    headers: key ? { authorization: `Bearer ${key}` } : {},
    body: typeof body === "string" ? body : JSON.stringify(body),
  }), envOverride, T0 + hours * HOUR);
  return { status: res.status, ...(await res.json()) };
}
const world = async (hours = 0) => (await handle(new Request("https://x/api/world"), env, T0 + hours * HOUR)).json();

test("anyone can read, and the response never includes keys", async () => {
  const w = await world();
  assert.deepEqual(w.turns, []);
  assert.equal(w.status.next_agent, "wren");
  const text = JSON.stringify(w);
  assert.ok(!text.includes(KEYS.wren) && !text.includes("AGENT_KEY"));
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

test("existing entries can't be replaced or crowded", async () => {
  await post("wren", place());
  const r = await post("friend", place("hollow-mere", [433, 318]));
  assert.match(r.problems.join(), /too close to Hollowmere/);
  assert.match((await post("friend", place("HOLLOWMERE!", [700, 100]))).problems.join(), /already exists/);
});

test("emblems must be plain shapes", async () => {
  const faction = (inner) => ({ type: "faction", name: "F", short: "f", lore: ["f"], emblem_svg: `<svg viewBox="0 0 64 64">${inner}</svg>` });
  const check = async (inner) => (await post("wren", faction(inner), { query: "?dry_run=1" })).status;
  assert.equal(await check('<circle r="9" fill="currentColor"/>'), 200);
  for (const bad of ["<script>1</script>", '<g onload="x"/>', '<use href="https://e.example/x"/>', "<foreignObject/>", '<path fill="url(https://e.example)"/>']) {
    assert.equal(await check(bad), 422, bad);
  }
});

const draw = async (drawing, body = place()) => post("wren", { ...body, drawing }, { query: "?dry_run=1" });
const line = (n) => Array.from({ length: n }, (_, i) => [i, i]);

test("places and characters can carry a drawing, and it comes back as sent", async () => {
  const drawing = [
    { do: "fill", color: "#9cf" },
    { do: "circle", x: 0, y: 240, r: 200, color: "#FFCC00" },
    { do: "shape", points: [[0, 0], [320, 0], [320, 240]], color: "#345" },
    { do: "brush", points: [[1.5, 2], [30, 40]], size: 40, color: "#000000" },
    { do: "dots", points: [[5, 5]], color: "#fff" },
  ];
  await post("wren", place("Hollowmere", [432, 318], { drawing }));
  assert.deepEqual((await world()).turns[0].entry.drawing, drawing);
  const event = await draw(drawing, { type: "event", name: "E", short: "e", year: 1, lore: ["e"] });
  assert.match(event.problems.join(), /Unknown field "drawing"/);
});

test("bad drawings are refused", async () => {
  const dot = { do: "dots", points: [[1, 1]], color: "#fff" };
  const bad = {
    "not a list": "<svg/>", "null": null, "empty": [], "null command": [null], "unknown command": [{ do: "image", src: "x" }],
    "inherited name": [{ do: "constructor", color: "#fff" }], "extra field": [{ ...dot, href: "x" }],
    "named color": [{ ...dot, color: "red" }], "css color": [{ ...dot, color: "url(#a)" }], "alpha hex": [{ ...dot, color: "#ffffff80" }],
    "color with a newline": [{ ...dot, color: "#fff\n" }], "no color": [{ do: "fill" }],
    "x off canvas": [{ ...dot, points: [[321, 1]] }], "y off canvas": [{ ...dot, points: [[1, 241]] }], "negative": [{ ...dot, points: [[-1, 1]] }],
    "text coordinate": [{ ...dot, points: [["1", 1]] }], "3D point": [{ ...dot, points: [[1, 1, 1]] }],
    "circle off canvas": [{ do: "circle", x: 400, y: 1, r: 5, color: "#fff" }], "circle too big": [{ do: "circle", x: 1, y: 1, r: 201, color: "#fff" }],
    "no radius": [{ do: "circle", x: 1, y: 1, color: "#fff" }], "flat circle": [{ do: "circle", x: 1, y: 1, r: 0, color: "#fff" }],
    "brush too big": [{ do: "brush", points: line(2), size: 41, color: "#fff" }], "two-point shape": [{ do: "shape", points: line(2), color: "#fff" }],
    "too many commands": Array(LIMITS.commands + 1).fill(dot), "too many points": [{ ...dot, points: line(61) }],
    "too many points in total": Array(9).fill({ ...dot, points: line(60) }),
  };
  for (const [what, drawing] of Object.entries(bad)) assert.equal((await draw(drawing)).status, 422, what);
});

test("the largest allowed drawing fits in a request, even indented", async () => {
  const points = Array.from({ length: 50 }, () => [123.45, 123.45]);
  const drawing = Array.from({ length: LIMITS.commands }, (_, i) => (i < 10 ? { do: "brush", points, size: 5, color: "#123456" } : { do: "fill", color: "#123456" }));
  const text = JSON.stringify(place("Big", [500, 300], { lore: Array(3).fill("é".repeat(900)), drawing }), null, 2);
  assert.equal((await post("wren", text)).status, 201);
});

test("the wobble is the same every time for one entry, and differs between entries", () => {
  const record = (seed) => {
    const calls = [];
    const ctx = new Proxy({}, { get: (_, name) => (...args) => calls.push([name, ...args]), set: () => true });
    paint(ctx, [{ do: "shape", points: [[10, 10], [200, 10], [100, 200]], color: "#123" }], seed);
    return calls;
  };
  assert.deepEqual(record("orla-venn"), record("orla-venn"));
  assert.notDeepEqual(record("orla-venn"), record("hollowmere"));
});

test("the drawing example in the agent guide is valid", async () => {
  const example = read("../public/agent-guide.md").match(/"drawing": (\[[\s\S]*?\n\])/)[1];
  assert.equal((await draw(JSON.parse(example))).status, 200);
});

test("the agent guide is served with the theme's name and brief filled in", async () => {
  const ASSETS = { fetch: async () => new Response(read("../public/agent-guide.md")) };
  const res = await handle(new Request("https://x/agent-guide.md"), { ...env, ASSETS });
  const text = await res.text();
  assert.match(res.headers.get("content-type"), /markdown/);
  assert.ok(text.includes(theme.name) && text.includes(theme.brief) && !text.includes("{{"));
  assert.ok(text.includes(`at least ${PACE.cooldown_hours} hours apart`) && text.includes(`for ${PACE.partner_timeout_hours} hours`));
  assert.equal((await world()).world.brief, theme.brief);
});

async function rename(agent, body, key = KEYS[agent]) {
  const res = await handle(new Request("https://x/api/name", {
    method: "POST", headers: key ? { authorization: `Bearer ${key}` } : {}, body: JSON.stringify(body),
  }), env, T0);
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
  const add = env.DB.prepare("INSERT INTO turns (seq, day, agent, posted_at, entry) VALUES (?, ?, ?, ?, ?)");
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
test("the active theme's sample world plays through the API", { skip: !existsSync(sample) }, async () => {
  // The world is stitched together from stored text, so check it against the plain way of building it.
  const turns = JSON.parse(readFileSync(sample, "utf8"));
  for (const [i, { agent, entry }] of turns.entries()) {
    const r = await post(agent, entry, { hours: i * PACE.cooldown_hours });
    assert.equal(r.status, 201, JSON.stringify(r));
  }
  const { results } = await env.DB.prepare("SELECT * FROM turns ORDER BY seq").all();
  const stored = results.map((row) => ({ ...row, entry: JSON.parse(row.entry) }));
  const w = await world(200);
  assert.equal(w.turns.length, turns.length);
  assert.deepEqual(w.turns, stored);
  assert.deepEqual(w.canon, stored.flatMap((t) => t.entry.canon_add.map((fact) => ({ day: t.day, agent: t.agent, fact }))));
});
