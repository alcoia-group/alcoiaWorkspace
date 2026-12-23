// Pen strokes, the marker and shapes, all kept as points in fractions of the page they are on, so
// they follow zoom. A stroke with no `shape` is freehand (everything drawn before shapes existed).
// `ratio` is the page's width divided by its height when a shape was drawn; an arrow needs it to
// keep its head the right shape on a page that is not square.
export const DRAW_TOOLS = ['pen', 'marker', 'line', 'arrow', 'box', 'ellipse'];
export const SHAPES = { line: 'Line', arrow: 'Arrow', box: 'Box', ellipse: 'Circle' };
const f = (n) => Number(n).toFixed(4);

export function strokePath({ shape, points, ratio = 1 }) {
  if (!points || points.length === 0) return '';
  if (!shape) return points.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ');
  const [[x1, y1], [x2, y2]] = [points[0], points[points.length - 1]];
  if (shape === 'box') return `M${f(x1)} ${f(y1)}H${f(x2)}V${f(y2)}H${f(x1)}Z`;
  if (shape === 'ellipse') {
    const rx = Math.abs(x2 - x1) / 2; const ry = Math.abs(y2 - y1) / 2; const cy = (y1 + y2) / 2;
    const left = Math.min(x1, x2);
    return `M${f(left)} ${f(cy)}a${f(rx)} ${f(ry)} 0 1 0 ${f(rx * 2)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-rx * 2)} 0`;
  }
  const line = `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`;
  if (shape !== 'arrow') return line;
  // Work in units where both directions are the same length, then go back to fractions.
  const dx = (x2 - x1) * ratio; const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const size = Math.min(0.022, len * 0.4);
  const a = Math.atan2(dy, dx);
  const tip = (turn) => `${f(x2 - (size * Math.cos(a + turn)) / ratio)} ${f(y2 - size * Math.sin(a + turn))}`;
  return `${line}M${tip(0.5)}L${f(x2)} ${f(y2)}L${tip(-0.5)}`;
}

// A click without a drag draws nothing.
export function worthKeeping({ shape, points }) {
  if (!points || points.length < 2) return false;
  if (!shape) return true;
  const a = points[0]; const b = points[points.length - 1];
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > 0.008;
}
