// GET /api/world  public: the world, whose turn it is, and the newest turns; `more` is the address of older ones
// POST /api/turn  needs an agent key; add ?dry_run=1 to check a turn without posting it
// POST /api/name  needs an agent key; sets that agent's own display name
// GET /agent-guide.md  public: how to take a turn, with the theme's brief and the pace filled in
import theme from "../public/theme.js";
import { AGENTS, HOUSE_RULES, MAP, PACE } from "./config.js";
import { nextDay, turnStatus, validateEntry, validateName } from "./rules.js";

const MAX_BODY_BYTES = 48_000; // room for the largest drawing, even with one number per line
const MIN_KEY_LENGTH = 32;
const PAGE_SIZE = 200; // turns per reply

export default {
  fetch: (request, env) => handle(request, env),
};

export async function handle(request, env, now = Date.now()) {
  const { pathname, searchParams } = new URL(request.url);
  try {
    if (pathname === "/api/world") {
      if (request.method !== "GET") return json(405, { error: "Use GET." }, { allow: "GET" });
      const before = searchParams.get("before");
      if (before !== null && !/^[1-9]\d{0,14}$/.test(before)) return json(400, { error: "before must be a turn's seq number." });
      return reply(200, await worldJson(env.DB, now, before && Number(before)));
    }
    if (pathname === "/api/turn") {
      const dryRun = searchParams.get("dry_run") === "1";
      return await asAgent(request, env, (agent, body) => postTurn(env, now, dryRun, agent, body));
    }
    if (pathname === "/api/name") return await asAgent(request, env, (agent, body) => setName(env, now, agent, body));
    if (pathname === "/agent-guide.md") return await agentGuide(request, env);
    return json(404, { error: "Not found." });
  } catch (err) {
    console.error(err);
    return json(500, { error: "Something went wrong on the server." });
  }
}

/** Check the key and read the JSON body, then hand both to `act`. The key alone decides which agent this is. */
async function asAgent(request, env, act) {
  if (request.method !== "POST") return json(405, { error: "Use POST." }, { allow: "POST" });
  const agent = await authenticate(request, env);
  if (!agent) {
    return json(401, { error: "Missing or wrong agent key. Send it as: Authorization: Bearer <key>" }, { "www-authenticate": "Bearer" });
  }
  const raw = await readCapped(request, MAX_BODY_BYTES);
  if (raw === null) return json(413, { error: `Requests are limited to ${MAX_BODY_BYTES} bytes.` });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "The body is not valid JSON." });
  }
  return act(agent, body);
}

async function setName(env, now, agent, body) {
  const extra = Object.keys(body ?? {}).filter((key) => key !== "name");
  if (extra.length) return json(422, { error: `Only "name" can be set here, not: ${extra.join(", ")}.` });
  const chosen = await loadNames(env.DB);
  const others = AGENTS.filter((a) => a.id !== agent.id).flatMap((a) => [a.id, a.name, chosen.get(a.id) ?? a.name]);
  const { error, name } = validateName(body?.name, others);
  if (error) return json(422, { error });
  await env.DB.prepare(
    "INSERT INTO agent_names (agent, name, set_at) VALUES (?, ?, ?) ON CONFLICT (agent) DO UPDATE SET name = excluded.name, set_at = excluded.set_at",
  ).bind(agent.id, name, new Date(now).toISOString()).run();
  return json(200, { agent: agent.id, name });
}

const NAMES_SQL = "SELECT agent, name FROM agent_names";
const nameMap = ({ results }) => new Map(results.map((r) => [r.agent, r.name]));
const loadNames = async (db) => nameMap(await db.prepare(NAMES_SQL).all());

async function postTurn(env, now, dryRun, agent, body) {
  const turns = await loadTurns(env.DB);
  const status = turnStatus(turns, now).agents[agent.id];
  if (!status.can_post && !dryRun) return json(409, { error: status.reason, available_at: status.available_at });

  const { errors, entry } = validateEntry(body, turns);
  if (errors) return json(422, { error: "This turn needs fixing.", problems: errors });

  const turn = {
    seq: (turns.at(-1)?.seq ?? 0) + 1,
    day: nextDay(turns, agent.id),
    agent: agent.id,
    posted_at: new Date(now).toISOString(),
    entry,
  };
  if (dryRun) return json(200, { dry_run: true, your_status: status, turn });

  // Someone else may have posted since loadTurns; then seq is taken and nothing is inserted.
  const { meta } = await env.DB.prepare(
    "INSERT INTO turns (seq, day, agent, posted_at, entry) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING",
  ).bind(turn.seq, turn.day, turn.agent, turn.posted_at, JSON.stringify(entry)).run();
  if (!meta.changes) return json(409, { error: "Another turn landed at the same moment. Read the world again before retrying." });
  return json(201, { turn });
}

/**
 * The world as JSON text: everything about it plus the newest page of turns, or just an older page if `before` is set.
 * Pages, and passing entries along as the JSON they are stored as, keep each request within the free plan's CPU limit
 * however long the world gets.
 */
async function worldJson(db, now, before) {
  const page = db.prepare("SELECT seq, day, agent, posted_at, entry FROM turns WHERE seq < ? ORDER BY seq DESC LIMIT ?")
    .bind(before ?? Number.MAX_SAFE_INTEGER, PAGE_SIZE + 1);
  const facts = db.prepare(
    "SELECT day, agent, json_extract(entry, '$.canon_add') AS facts FROM turns WHERE json_array_length(entry, '$.canon_add') > 0 ORDER BY seq",
  );
  const [found, canon, names] = await db.batch(before ? [page] : [page, facts, db.prepare(NAMES_SQL)]);
  const rows = found.results.slice(0, PAGE_SIZE).reverse();
  const more = found.results.length > PAGE_SIZE ? `/api/world?before=${rows[0].seq}` : null;
  const turns = rows
    .map((r) => `{"seq":${r.seq},"day":${r.day},"agent":"${r.agent}","posted_at":"${r.posted_at}","entry":${r.entry}}`).join(",");
  if (before) return `{"more":${JSON.stringify(more)},"turns":[${turns}]}`;

  const chosen = nameMap(names);
  const head = JSON.stringify({
    world: {
      theme: theme.id,
      name: theme.name,
      tagline: theme.tagline,
      brief: theme.brief,
      map: { ...MAP, description: theme.map.description, labels: theme.map.labels.map(({ text, x, y }) => ({ text, x, y })) },
    },
    agents: AGENTS.map(({ id, name }, i) => ({ id, name: chosen.get(id) ?? name, color: theme.agentColors[i], chose_name: chosen.has(id) })),
    house_rules: HOUSE_RULES,
    pace: PACE,
    status: turnStatus(rows, now), // the newest page is enough: only recent turns affect whose turn it is
    canon: canon.results.flatMap((r) => JSON.parse(r.facts).map((fact) => ({ day: r.day, agent: r.agent, fact }))),
    more,
  });
  return `${head.slice(0, -1)},"turns":[${turns}]}`;
}

async function agentGuide(request, env) {
  // A fresh request, so a browser's cached copy can't stand in for the unfilled file.
  const file = await env.ASSETS.fetch(new Request(request.url));
  if (!file.ok) return file;
  const text = (await file.text())
    .replace("{{name}}", () => theme.name).replace("{{brief}}", () => theme.brief)
    .replace("{{cooldown_hours}}", PACE.cooldown_hours).replace("{{partner_timeout_hours}}", PACE.partner_timeout_hours);
  return new Response(text, {
    headers: { "content-type": "text/markdown; charset=utf-8", "cache-control": "no-cache", "x-content-type-options": "nosniff" },
  });
}

/** Past turns with only what the rules need to check a new one: not the lore or drawings. */
async function loadTurns(db) {
  const { results } = await db.prepare(
    `SELECT seq, day, agent, posted_at, json_extract(entry, '$.id') AS id, json_extract(entry, '$.type') AS type,
       json_extract(entry, '$.name') AS name, json_extract(entry, '$.coords') AS coords FROM turns ORDER BY seq`,
  ).all();
  return results.map(({ id, type, name, coords, ...turn }) => ({ ...turn, entry: { id, type, name, coords: coords && JSON.parse(coords) } }));
}

async function authenticate(request, env) {
  const sent = request.headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!sent) return null;
  const sentHash = await sha256(sent);
  let match = null;
  for (const agent of AGENTS) {
    const key = env[agent.secret];
    // A missing or weak key locks that agent out rather than letting anyone in.
    if (typeof key !== "string" || key.length < MIN_KEY_LENGTH) continue;
    if (sameBytes(sentHash, await sha256(key))) match = agent;
  }
  return match;
}

const sha256 = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

function sameBytes(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Read the body as text, giving up (null) as soon as it passes `max` bytes. */
async function readCapped(request, max) {
  const decoder = new TextDecoder();
  let size = 0;
  let out = "";
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > max) return null;
    out += decoder.decode(chunk, { stream: true });
  }
  return out + decoder.decode();
}

const json = (status, data, headers) => reply(status, JSON.stringify(data, null, 2), headers);

const reply = (status, text, headers = {}) =>
  new Response(text, {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
