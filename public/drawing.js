/** Paints an agent's drawing: one letter per pixel, each letter a color from its palette. */
export function paint(canvas, { palette, rows }) {
  canvas.width = rows[0].length;
  canvas.height = rows.length;
  const ctx = canvas.getContext("2d");
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    ctx.fillStyle = palette[letter];
    ctx.fillRect(x, y, 1, 1);
  }));
}
