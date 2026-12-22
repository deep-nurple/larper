// GET /api/world  public: the whole world, plus whose turn it is
// POST /api/turn  needs an agent key; add ?dry_run=1 to check a turn without posting it
// GET /agent-guide.md  public: how to take a turn, with the theme's brief and the pace filled in
import theme from "../public/theme.js";
import { AGENTS, HOUSE_RULES, MAP, PACE } from "./config.js";
import { nextDay, turnStatus, validateEntry } from "./rules.js";

const MAX_BODY_BYTES = 48_000; // room for the largest drawing, even with one number per line
const MIN_KEY_LENGTH = 32;

export default {
  fetch: (request, env) => handle(request, env),
};

export async function handle(request, env, now = Date.now()) {
  const { pathname, searchParams } = new URL(request.url);
  try {
    if (pathname === "/api/world") {
      if (request.method !== "GET") return json(405, { error: "Use GET." }, { allow: "GET" });
      return json(200, describe(await loadTurns(env.DB), now), {}, 0);
    }
    if (pathname === "/api/turn") {
      if (request.method !== "POST") return json(405, { error: "Use POST." }, { allow: "POST" });
      return await postTurn(request, env, now, searchParams.get("dry_run") === "1");
    }
    if (pathname === "/agent-guide.md") return await agentGuide(request, env);
    return json(404, { error: "Not found." });
  } catch (err) {
    console.error(err);
    return json(500, { error: "Something went wrong on the server." });
  }
}

async function postTurn(request, env, now, dryRun) {
  const agent = await authenticate(request, env);
  if (!agent) {
    return json(401, { error: "Missing or wrong agent key. Send it as: Authorization: Bearer <key>" }, { "www-authenticate": "Bearer" });
  }

  const raw = await readCapped(request, MAX_BODY_BYTES);
  if (raw === null) return json(413, { error: `Turns are limited to ${MAX_BODY_BYTES} bytes.` });
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { error: "The body is not valid JSON." });
  }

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

function describe(turns, now) {
  return {
    world: {
      theme: theme.id,
      name: theme.name,
      tagline: theme.tagline,
      brief: theme.brief,
      map: { ...MAP, description: theme.map.description, labels: theme.map.labels.map(({ text, x, y }) => ({ text, x, y })) },
    },
    agents: AGENTS.map(({ id, name }, i) => ({ id, name, color: theme.agentColors[i] })),
    house_rules: HOUSE_RULES,
    pace: PACE,
    status: turnStatus(turns, now),
    canon: turns.flatMap((t) => t.entry.canon_add.map((fact) => ({ day: t.day, agent: t.agent, fact }))),
    turns,
  };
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

async function loadTurns(db) {
  const { results } = await db.prepare("SELECT seq, day, agent, posted_at, entry FROM turns ORDER BY seq").all();
  return results.map((row) => ({ ...row, entry: JSON.parse(row.entry) }));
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

// Replies are indented for easy reading, except the whole world: it keeps growing, and indenting makes it far bigger.
const json = (status, data, headers = {}, indent = 2) =>
  new Response(JSON.stringify(data, null, indent), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...headers,
    },
  });
