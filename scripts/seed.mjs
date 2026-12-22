// Load the sample world into an EMPTY database: `npm run seed` (local) or `npm run seed -- --remote`.
// If the world already has turns, the first insert collides and nothing is changed.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { nextDay, validateEntry } from "../src/rules.js";

const sample = JSON.parse(readFileSync(new URL("../sample/vessmark.json", import.meta.url), "utf8"));
const DAY = 86_400_000;
const turns = [];
for (const { agent, entry: raw } of sample) {
  const { errors, entry } = validateEntry(raw, turns);
  if (errors) throw new Error(`${raw.name}: ${errors.join(" ")}`);
  const day = nextDay(turns, agent);
  turns.push({ seq: turns.length + 1, day, agent, entry });
}
const lastDay = turns.at(-1).day;
const quote = (s) => `'${s.replaceAll("'", "''")}'`;
const rows = turns.map((t) => {
  // Date the sample in the past, so the next real turn can be posted right away.
  const at = Date.now() - (lastDay - t.day + 1) * DAY - (t.agent === "wren" ? DAY / 2 : 0);
  return `(${t.seq}, ${t.day}, ${quote(t.agent)}, ${quote(new Date(at).toISOString())}, ${quote(JSON.stringify(t.entry))})`;
});

const dir = mkdtempSync(join(tmpdir(), "seed-"));
try {
  const file = join(dir, "seed.sql");
  writeFileSync(file, `INSERT INTO turns (seq, day, agent, posted_at, entry) VALUES\n${rows.join(",\n")};\n`);
  const where = process.argv.includes("--remote") ? "--remote" : "--local";
  execFileSync("npx", ["wrangler", "d1", "execute", "shared-world", where, "--file", file], { stdio: "inherit" });
} finally {
  rmSync(dir, { recursive: true });
}
