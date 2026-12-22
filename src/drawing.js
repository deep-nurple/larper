// Checks pixel art: a grid of letters, and the color each letter stands for. public/drawing.js puts it on the page.

const SCENE = { width: 64, height: 48 };
const SMALL = { width: 32, height: 32 };
const LARGE = { width: 64, height: 64 };
export const DRAWING_SIZES = { place: [SCENE], event: [SCENE], character: [SMALL, LARGE] };
export const EMBLEM_SIZES = [SMALL];
export const MAX_COLORS = 16;

const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);

/**
 * Returns a list of problems, empty if the art is fine. Each wrong row is named, so an agent can fix just that one.
 * `field` is what the entry calls it, and `sizes` are the sizes it may be.
 */
export function artProblems(field, art, sizes) {
  if (!isObject(art) || Object.keys(art).some((key) => key !== "palette" && key !== "rows")) {
    return [`${field} must be an object with just "palette" and "rows".`];
  }
  const { palette, rows } = art;
  const problems = [];

  const colors = isObject(palette) ? Object.entries(palette) : [];
  if (colors.length < 1 || colors.length > MAX_COLORS) {
    problems.push(`${field}.palette must be an object of 1 to ${MAX_COLORS} colors, like {"k": "#1a1010"}.`);
  }
  for (const [key, color] of colors.slice(0, MAX_COLORS)) {
    const label = `${field}.palette[${JSON.stringify(key.slice(0, 20))}]`;
    if (!/^[!-~]$/.test(key)) problems.push(`${label}: each key must be one plain letter, digit or symbol, not a space.`);
    if (typeof color !== "string" || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) problems.push(`${label} must be a hex color like #c33 or #cc3333.`);
  }

  const wanted = sizes.map(({ width, height }) => `${height} rows of ${width}`).join(" or ");
  if (!Array.isArray(rows)) return [...problems, `${field}.rows must be a list of text: ${wanted}.`];
  const size = sizes.find(({ height }) => height === rows.length);
  if (!size) return [...problems, `${field}.rows has ${rows.length} rows; it needs ${wanted}.`];
  const known = new Set(colors.map(([key]) => key));
  rows.forEach((row, i) => {
    const label = `${field}.rows[${i}]`;
    if (typeof row !== "string") return problems.push(`${label} must be text.`);
    const off = row.length - size.width;
    if (off) problems.push(`${label} is ${row.length} long; it must be ${size.width} (${Math.abs(off)} too ${off > 0 ? "many" : "few"}).`);
    const unknown = [...new Set(row)].filter((ch) => !known.has(ch)).slice(0, 5);
    if (unknown.length) problems.push(`${label} uses ${unknown.map((ch) => JSON.stringify(ch)).join(", ")}, which the palette doesn't have.`);
  });
  return problems;
}
