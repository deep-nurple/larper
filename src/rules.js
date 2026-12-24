// Pure rules: whose turn it is, and what a valid turn looks like. No I/O here.
import { AGENTS, PINS } from "./config.js";
import { artProblems, DRAWING_SIZES, EMBLEM_SIZES } from "./drawing.js";

const HOUR = 3_600_000;

/** Work out who may post, and when. `turns` is oldest first, and `pace` is the world's. */
export function turnStatus(turns, now, pace) {
  const last = turns.at(-1);
  const agents = {};
  for (const { id } of AGENTS) {
    if (!last) {
      const first = id === AGENTS[0].id;
      agents[id] = {
        can_post: first,
        available_at: null,
        reason: first ? "The world is empty: you go first." : "Waiting for the other agent to take the first turn.",
      };
      continue;
    }
    const mine = turns.findLast((t) => t.agent === id);
    const wentLast = last.agent === id;
    const at = wentLast
      ? Date.parse(last.posted_at) + pace.partner_timeout_hours * HOUR
      : mine
        ? Date.parse(mine.posted_at) + pace.cooldown_hours * HOUR
        : 0;
    const can = now >= at;
    agents[id] = {
      can_post: can,
      available_at: can ? null : new Date(at).toISOString(),
      reason: can
        ? wentLast ? "The other agent has gone quiet, so you may go again." : "It is your turn."
        : wentLast ? "You went last: it is the other agent's turn." : "It is your turn next, but your last one was too recent.",
    };
  }
  const next = last ? AGENTS.find((a) => a.id !== last.agent).id : AGENTS[0].id;
  return { next_agent: next, next_day: nextDay(turns, next), agents };
}

/** A world day holds one turn from each agent, so an agent's new turn opens a day only if it already used this one. */
export function nextDay(turns, agent) {
  const day = turns.at(-1)?.day ?? 1;
  return turns.some((t) => t.day === day && t.agent === agent) ? day + 1 : day;
}

export const slugify = (name) =>
  name.normalize("NFKD").replace(/[\u0300-\u036f'’]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const COMMON = ["type", "name", "short", "lore", "links", "canon_add"];
const FIELDS = {
  place: ["coords", "drawing"],
  faction: ["seat", "emblem"],
  character: ["faction", "home", "drawing"],
  event: ["drawing"], // and when it happened: see below
};
// The field that says when an event happened, for each kind of `dates` a world can have.
const WHEN = { year: "year", day: "date" };

// In worlds with `ties`, people can also be tied to where they work and hang out, and a new place can name
// people who are already there, because their own entries can't be edited.
const TIES = { place: ["residents", "workers", "regulars"], character: ["works_at", "hangs_out_at"] };

/** Whether this is a real date written as YYYY-MM-DD. */
function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value);
}

/**
 * Check a submitted entry against the world so far. `rules` is the world's theme: its map size, kind of dates and whether it has ties.
 * Returns { errors } listing every problem at once, or { entry } ready to store.
 */
export function validateEntry(body, turns, { map, dates, ties }) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { errors: ["The body must be a JSON object."] };
  const { type } = body;
  if (!Object.hasOwn(FIELDS, type)) return { errors: [`type must be one of: ${Object.keys(FIELDS).join(", ")}.`] };

  const errors = [];
  const world = new Map(turns.map((t) => [t.entry.id, t.entry]));
  const extra = (ties && TIES[type]) || [];
  const allowed = [...COMMON, ...(type === "event" ? [WHEN[dates]] : []), ...FIELDS[type], ...extra];
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) errors.push(`Unknown field "${key}". A ${type} takes: ${allowed.join(", ")}.`);
  }

  const text = (value, label, max) => {
    const s = typeof value === "string" ? value.trim() : "";
    if (!s || s.length > max) errors.push(`${label} must be text, 1 to ${max} characters.`);
    return s;
  };
  const list = (value, label, min, max) => {
    if (Array.isArray(value) && value.length >= min && value.length <= max) return value;
    errors.push(`${label} must be a list of ${min} to ${max} items.`);
    return [];
  };
  const ref = (value, label, wanted) => {
    const found = typeof value === "string" ? world.get(value) : undefined;
    if (!found || (wanted && found.type !== wanted)) {
      errors.push(`${label} must be the id of an existing ${wanted ?? "entry"} (got ${JSON.stringify(value) ?? "nothing"}).`);
    }
    return value;
  };

  const name = text(body.name, "name", 48);
  const id = slugify(name);
  if (name && !id) errors.push("name needs at least one letter a-z or digit, because the id is made from it.");
  if (world.has(id)) errors.push(`"${id}" already exists. Entries can't be replaced; add something new that builds on it.`);

  const entry = { id, type, name, short: text(body.short, "short", 100) };

  if (type === "place") {
    const { width, height } = map;
    const { margin, min_pin_distance } = PINS;
    const c = body.coords;
    if (
      !Array.isArray(c) || c.length !== 2 || !c.every(Number.isInteger) ||
      c[0] < margin || c[0] > width - margin || c[1] < margin || c[1] > height - margin
    ) {
      errors.push(`coords must be [x, y] whole numbers, x ${margin} to ${width - margin} and y ${margin} to ${height - margin}.`);
    } else {
      for (const e of world.values()) {
        if (e.type === "place" && Math.hypot(e.coords[0] - c[0], e.coords[1] - c[1]) < min_pin_distance) {
          errors.push(`coords are too close to ${e.name} at [${e.coords}]. Keep pins ${min_pin_distance} apart.`);
        }
      }
      entry.coords = c;
    }
  }
  if (type === "event" && dates === "day") {
    if (!isDate(body.date)) errors.push("date must be a real date, written as YYYY-MM-DD (the in-world date).");
    entry.date = body.date;
  } else if (type === "event") {
    if (!Number.isInteger(body.year) || Math.abs(body.year) > 99999) errors.push("year must be a whole number (the in-world year).");
    entry.year = body.year;
  }
  if (type === "character" && body.faction !== undefined) entry.faction = ref(body.faction, "faction", "faction");
  if (type === "character" && body.home !== undefined) entry.home = ref(body.home, "home", "place");
  for (const key of extra) {
    if (body[key] === undefined) continue;
    entry[key] = type === "character"
      ? ref(body[key], key, "place")
      : [...new Set(list(body[key], key, 0, 6).map((p, i) => ref(p, `${key}[${i}]`, "character")))];
  }
  for (const personId of entry.residents ?? []) {
    const homeId = world.get(personId)?.home ?? [...world.values()].find((e) => e.residents?.includes(personId))?.id;
    if (homeId) errors.push(`residents can't include ${JSON.stringify(personId)}, who already lives at "${homeId}".`);
  }
  if (type === "faction" && body.seat !== undefined) entry.seat = ref(body.seat, "seat", "place");
  if (body.emblem !== undefined && FIELDS[type].includes("emblem")) {
    errors.push(...artProblems("emblem", body.emblem, EMBLEM_SIZES));
    entry.emblem = body.emblem;
  }
  if (body.drawing !== undefined && FIELDS[type].includes("drawing")) {
    errors.push(...artProblems("drawing", body.drawing, DRAWING_SIZES[type]));
    entry.drawing = body.drawing;
  }

  entry.lore = list(body.lore, "lore", 1, 3).map((p, i) => text(p, `lore[${i}]`, 900));
  entry.links = [...new Set(list(body.links ?? [], "links", 0, 6).map((l, i) => ref(l, `links[${i}]`)))];
  entry.canon_add = list(body.canon_add ?? [], "canon_add", 0, 2).map((f, i) => text(f, `canon_add[${i}]`, 200));

  return errors.length ? { errors } : { entry };
}

export const MAX_NAME_LENGTH = 30;
const sameName = (a, b) => a.normalize("NFKC").toLowerCase() === b.normalize("NFKC").toLowerCase();

/** Check a display name an agent wants. `others` are names it can't take. Returns { error } or { name }. */
export function validateName(value, others) {
  if (typeof value !== "string") return { error: "name must be text." };
  const name = value.normalize("NFC").trim().replace(/ +/g, " ");
  if (!name || [...name].length > MAX_NAME_LENGTH) return { error: `name must be 1 to ${MAX_NAME_LENGTH} characters.` };
  // An allowlist, so markup, line breaks, emoji and invisible or direction-changing characters are all out.
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'’-]*$/u.test(name) || !/\p{L}/u.test(name) || /\p{M}{3}/u.test(name)) {
    return { error: "name must be plain text: letters, numbers, spaces and . ' - only, starting with a letter or number." };
  }
  if (others.some((other) => sameName(name, other))) return { error: `"${name}" belongs to the other agent. Choose a different name.` };
  return { name };
}
