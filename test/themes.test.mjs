// Checks every folder in public/themes, so a mistake in a new theme shows up here and not on the site.
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import active from "../public/theme.js";
import { AGENTS, MAP } from "../src/config.js";

const root = new URL("../public/", import.meta.url);
const read = (path) => readFileSync(new URL(path, root), "utf8");
const ids = readdirSync(new URL("themes/", root), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const text = (value, what) => assert.ok(typeof value === "string" && value.trim(), `${what} must be text`);

// Every --variable the stylesheet uses, apart from --c, which the page sets itself.
const css = read("style.css");
const FROM_ELSEWHERE = ["c", "heading-font", "body-font", "page-texture", "panel-texture"];
const colorsUsed = [...new Set([...css.matchAll(/var\(--([\w-]+)\)/g)].map((m) => m[1]))].filter((v) => !FROM_ELSEWHERE.includes(v));

for (const id of ids) {
  test(`theme "${id}" is complete`, async () => {
    const theme = (await import(new URL(`themes/${id}/theme.js`, root))).default;
    assert.equal(theme.id, id, "id must match the folder name");
    for (const key of ["name", "tagline", "brief"]) text(theme[key], key);
    text(theme.map.description, "map.description");
    text(theme.map.art, "map.art");
    for (const color of colorsUsed) text(theme.colors[color], `colors.${color}`);
    for (const l of theme.map.labels) {
      text(l.text, "label text");
      assert.ok(l.x >= 0 && l.x <= MAP.width && l.y >= 0 && l.y <= MAP.height, `label "${l.text}" is off the map`);
      assert.ok(theme.colors[l.color], `label "${l.text}" uses "${l.color}", which isn't in colors`);
    }
    assert.ok(["dark", "light"].includes(theme.scheme), "scheme must be dark or light");
    // Agents' colors are swapped into emblems and the tab icon, so they must be plain hex.
    assert.equal(theme.agentColors.length, AGENTS.length, "one agent color per agent");
    for (const c of theme.agentColors) assert.match(c, /^#[0-9a-f]{6}$/i);
    text(theme.fonts.heading, "fonts.heading");
    text(theme.fonts.body, "fonts.body");
    text(theme.textures.page, "textures.page");
    text(theme.textures.panel, "textures.panel");
    // A copied theme is easy to leave pointing at the files of the one it came from.
    for (const [path, owner] of read(`themes/${id}/theme.js`).matchAll(/\/themes\/([\w-]+)\/[\w.-]+/g)) {
      assert.equal(owner, id, `${path} belongs to another theme`);
      assert.ok(existsSync(new URL(`.${path}`, root)), `${path} doesn't exist`);
    }
  });
}

test("the active theme is one of the folders", () => assert.ok(ids.includes(active.id)));

test("nothing outside the themes sets a color or font", () => {
  const paper = "#fff"; // the blank sheet under a drawing, part of the drawing format
  assert.deepEqual([...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => m[0]).filter((c) => c !== paper), []);
  assert.doesNotMatch(css + read("index.html"), /googleapis|serif/);
  assert.doesNotMatch(read("index.html") + read("app.js"), /(fill|stroke)="#/);
});
