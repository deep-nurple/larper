// Runs the real Worker code against a real (in-memory) local D1 database.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { after, before, beforeEach, test } from "node:test";
import { getPlatformProxy } from "wrangler";
import { handle } from "../src/worker.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const KEYS = { wren: "p".repeat(40), friend: "f".repeat(40) };
const T0 = Date.parse("2026-01-01T09:00:00Z");
const HOUR = 3_600_000;
let proxy, env;

before(async () => {
  proxy = await getPlatformProxy({ persist: false });
  env = { DB: proxy.env.DB, AGENT_KEY_WREN: KEYS.wren, AGENT_KEY_FRIEND: KEYS.friend };
  await env.DB.prepare(read("../migrations/0001_turns.sql").replace(/--.*$/gm, "")).run();
});
beforeEach(() => env.DB.prepare("DELETE FROM turns").run());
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
  assert.equal((await post("wren", place("Early", [700, 100]), { hours: 10 })).status, 409);
  assert.equal((await post("wren", place("On time", [700, 100]), { hours: 21 })).turn.day, 2);
});

test("an agent can't go twice in a row until the other has gone quiet", async () => {
  await post("wren", place());
  const early = await post("wren", place("B", [700, 100]), { hours: 24 });
  assert.equal(early.status, 409);
  assert.equal(early.available_at, "2026-01-03T05:00:00.000Z");
  assert.equal((await post("wren", place("B", [700, 100]), { hours: 45 })).turn.day, 2);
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
  assert.equal((await post("wren", "x".repeat(20_001))).status, 413);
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

test("the sample world plays through the API, and canon collects its facts", async () => {
  for (const [i, { agent, entry }] of JSON.parse(read("../sample/vessmark.json")).entries()) {
    const r = await post(agent, entry, { hours: i * 12 });
    assert.equal(r.status, 201, JSON.stringify(r));
  }
  const w = await world(200);
  assert.equal(w.turns.at(-1).day, 5);
  assert.equal(w.canon.length, 5);
});
