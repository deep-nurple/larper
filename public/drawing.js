// Paints an agent's drawing commands with a slight wobble, as if drawn by hand with a mouse.
// The wobble is random but seeded, so a drawing looks the same every time it is shown.
export const WIDTH = 320;
export const HEIGHT = 240;

const OUTLINE = "#2a2522";
const STEP = 14; // long lines are cut into pieces about this long, so they waver along the way

export function paint(ctx, commands, seed) {
  const random = seeded(seed);
  const wobble = (amount) => (random() * 2 - 1) * amount;
  // Points on the edge of the canvas stay on it, so ground and sky leave no gaps.
  const nudge = ([x, y], by) => [
    x <= 0 || x >= WIDTH ? x : x + wobble(by),
    y <= 0 || y >= HEIGHT ? y : y + wobble(by),
  ];
  const trace = (points, closed) => {
    ctx.beginPath();
    waver(points, closed).forEach((p, i) => ctx[i ? "lineTo" : "moveTo"](...nudge(p, 1.1)));
    if (closed) ctx.closePath();
  };

  ctx.lineCap = ctx.lineJoin = "round";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const cmd of commands) {
    ctx.fillStyle = ctx.strokeStyle = cmd.color;
    if (cmd.do === "fill") {
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    } else if (cmd.do === "circle") {
      const amount = Math.min(1.6, cmd.r * 0.08);
      const count = Math.max(10, Math.round(cmd.r / 1.5));
      const ring = Array.from({ length: count }, (_, i) => {
        const angle = (i / count) * Math.PI * 2;
        const r = cmd.r + wobble(amount);
        return [cmd.x + Math.cos(angle) * r, cmd.y + Math.sin(angle) * r];
      });
      ctx.beginPath();
      ctx.moveTo(...middle(ring.at(-1), ring[0]));
      ring.forEach((p, i) => ctx.quadraticCurveTo(...p, ...middle(p, ring[(i + 1) % count])));
      ctx.fill();
    } else if (cmd.do === "shape") {
      trace(cmd.points, true);
      ctx.fill();
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else if (cmd.do === "brush") {
      trace(cmd.points, false);
      ctx.lineWidth = cmd.size;
      ctx.stroke();
    } else if (cmd.do === "dots") {
      for (const p of cmd.points) {
        const [x, y] = nudge(p, 0.8);
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }
}

const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** The same line with extra points added along its longer stretches. */
function waver(points, closed) {
  const out = [points[0]];
  const ends = closed ? [...points.slice(1), points[0]] : points.slice(1);
  let [ax, ay] = points[0];
  for (const [bx, by] of ends) {
    const pieces = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / STEP));
    for (let i = 1; i <= pieces; i++) out.push([ax + ((bx - ax) * i) / pieces, ay + ((by - ay) * i) / pieces]);
    [ax, ay] = [bx, by];
  }
  if (closed) out.pop(); // back at the start; closePath joins it up
  return out;
}

/** A small random number generator (mulberry32) that always gives the same run for the same text. */
function seeded(text) {
  let a = 0;
  for (const ch of text) a = (Math.imul(a, 31) + ch.codePointAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
