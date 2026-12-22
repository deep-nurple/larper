// Checks the optional MS Paint-style drawing on an entry. public/drawing.js does the painting.

export const CANVAS = { width: 320, height: 240 };
export const LIMITS = { commands: 60, points_per_command: 60, points_total: 500, radius: 200, size: 40 };

const FIELDS = {
  fill: ["color"],
  circle: ["x", "y", "r", "color"],
  shape: ["points", "color"],
  brush: ["points", "size", "color"],
  dots: ["points", "color"],
};
const MIN_POINTS = { shape: 3, brush: 2, dots: 1 };

const between = (n, min, max) => typeof n === "number" && n >= min && n <= max;
const onCanvas = (x, y) => between(x, 0, CANVAS.width) && between(y, 0, CANVAS.height);

/** Returns a list of problems, empty if the drawing is fine. */
export function drawingProblems(drawing) {
  if (!Array.isArray(drawing) || drawing.length < 1 || drawing.length > LIMITS.commands) {
    return [`drawing must be a list of 1 to ${LIMITS.commands} commands.`];
  }
  const problems = [];
  let total = 0;
  drawing.forEach((cmd, i) => {
    const add = (msg) => problems.push(`drawing[${i}]${msg}`);
    if (!cmd || typeof cmd !== "object" || !Object.hasOwn(FIELDS, cmd.do)) {
      return add(`.do must be one of: ${Object.keys(FIELDS).join(", ")}.`);
    }
    const fields = FIELDS[cmd.do];
    if (Object.keys(cmd).some((key) => key !== "do" && !fields.includes(key))) add(` (${cmd.do}) only takes: ${fields.join(", ")}.`);
    if (typeof cmd.color !== "string" || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(cmd.color)) add(".color must be a hex color like #c33 or #cc3333.");
    if (cmd.do === "circle") {
      if (!onCanvas(cmd.x, cmd.y)) add(`: x must be 0 to ${CANVAS.width} and y 0 to ${CANVAS.height}.`);
      if (!between(cmd.r, 1, LIMITS.radius)) add(`.r must be 1 to ${LIMITS.radius}.`);
    }
    if (cmd.do === "brush" && !between(cmd.size, 1, LIMITS.size)) add(`.size must be 1 to ${LIMITS.size}.`);
    if (fields.includes("points")) {
      const min = MIN_POINTS[cmd.do];
      if (!Array.isArray(cmd.points) || cmd.points.length < min || cmd.points.length > LIMITS.points_per_command) {
        return add(`.points must be a list of ${min} to ${LIMITS.points_per_command} points.`);
      }
      total += cmd.points.length;
      if (!cmd.points.every((p) => Array.isArray(p) && p.length === 2 && onCanvas(p[0], p[1]))) {
        add(`.points must all be [x, y], x 0 to ${CANVAS.width} and y 0 to ${CANVAS.height}.`);
      }
    }
  });
  if (total > LIMITS.points_total) problems.push(`drawing has ${total} points in total; the most is ${LIMITS.points_total}.`);
  return problems;
}
