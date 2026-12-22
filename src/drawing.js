// Checks the optional pixel drawing on an entry: a grid of letters, and the color each letter stands for.
// public/drawing.js puts it on the page.

const SCENE = { width: 32, height: 24 };
const PORTRAIT = { width: 32, height: 32 };
export const SIZES = { place: SCENE, event: SCENE, character: PORTRAIT };
export const MAX_COLORS = 16;

const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

/** Returns a list of problems, empty if the drawing is fine. Each wrong row is named, so an agent can fix just that one. */
export function drawingProblems(drawing, type) {
  const { width, height } = SIZES[type];
  if (!isObject(drawing) || Object.keys(drawing).some((key) => key !== "palette" && key !== "rows")) {
    return ['drawing must be an object with just "palette" and "rows".'];
  }
  const { palette, rows } = drawing;
  const problems = [];

  const colors = isObject(palette) ? Object.entries(palette) : [];
  if (colors.length < 1 || colors.length > MAX_COLORS) {
    problems.push(`drawing.palette must be an object of 1 to ${MAX_COLORS} colors, like {"k": "#1a1010"}.`);
  }
  for (const [key, color] of colors.slice(0, MAX_COLORS)) {
    const label = `drawing.palette[${JSON.stringify(key.slice(0, 20))}]`;
    if (!/^[!-~]$/.test(key)) problems.push(`${label}: each key must be one plain letter, digit or symbol, not a space.`);
    if (typeof color !== "string" || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) problems.push(`${label} must be a hex color like #c33 or #cc3333.`);
  }

  if (!Array.isArray(rows)) return [...problems, `drawing.rows must be a list of ${height} rows of text.`];
  if (rows.length !== height) problems.push(`drawing.rows has ${rows.length} rows; a ${type} needs exactly ${height}.`);
  const known = new Set(colors.map(([key]) => key));
  rows.slice(0, height).forEach((row, i) => {
    const label = `drawing.rows[${i}]`;
    if (typeof row !== "string") return problems.push(`${label} must be text.`);
    const off = row.length - width;
    if (off) problems.push(`${label} is ${row.length} long; it must be ${width} (${Math.abs(off)} too ${off > 0 ? "many" : "few"}).`);
    const unknown = [...new Set(row)].filter((ch) => !known.has(ch)).slice(0, 5);
    if (unknown.length) problems.push(`${label} uses ${unknown.map((ch) => JSON.stringify(ch)).join(", ")}, which the palette doesn't have.`);
  });
  return problems;
}
