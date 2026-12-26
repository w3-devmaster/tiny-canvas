// Black-and-white picture -> one compact SVG path that stays sharp at any zoom.
import sharp from 'sharp';
import { BOARDS } from './boards.mjs';

const GRID = 3; // traced pixels per board unit
const SPECK = 14; // blobs of ink or paper smaller than this (in traced pixels) are noise

/** Greyscale raster at tracing size; the picture covers the whole board, which trims at most a sliver. */
export async function rasterise(file, orientation) {
  const [W, H] = BOARDS[orientation].map((n) => n * GRID);
  const data = await sharp(file, { limitInputPixels: false }).flatten({ background: '#fff' }).greyscale().resize(W, H, { fit: 'cover', kernel: 'lanczos3' }).raw().toBuffer();
  return { data, W, H };
}

/** Marching squares at mid-grey with sub-pixel crossings. Ink is always on the same side, so loops can be filled with evenodd. */
export function contours({ data, W, H }) {
  // A white rim closes every loop.
  const w = W + 2, h = H + 2, at = (x, y) => (x < 1 || y < 1 || x > W || y > H ? 255 : data[(y - 1) * W + x - 1]);
  const cut = (a, b) => (127.5 - a) / (b - a);
  // Edge ids: horizontal edge (x,y)-(x+1,y) = 2*(y*w+x), vertical (x,y)-(x,y+1) = 2*(y*w+x)+1.
  const next = new Int32Array(2 * w * h).fill(-1), start = [];
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const a = at(x, y) < 127.5, b = at(x + 1, y) < 127.5, c = at(x + 1, y + 1) < 127.5, d = at(x, y + 1) < 127.5;
    const k = a | (b << 1) | (c << 2) | (d << 3); if (k === 0 || k === 15) continue;
    const T = 2 * (y * w + x), B = T + 2 * w, L = T + 1, R = T + 3;
    const go = (p, q) => { next[p] = q; start.push(p); };
    // Ink on the left-hand side of travel.
    switch (k) {
      case 1: go(T, L); break; case 2: go(R, T); break; case 3: go(R, L); break; case 4: go(B, R); break;
      case 5: go(T, R); go(B, L); break; case 6: go(B, T); break; case 7: go(B, L); break; case 8: go(L, B); break;
      case 9: go(T, B); break; case 10: go(L, T); go(R, B); break; case 11: go(R, B); break; case 12: go(L, R); break;
      case 13: go(T, R); break; case 14: go(L, T); break;
    }
  }
  const point = (e) => { const i = e >> 1, x = i % w, y = (i / w) | 0; return e & 1 ? [x - 1, y - 1 + cut(at(x, y), at(x, y + 1))] : [x - 1 + cut(at(x, y), at(x + 1, y)), y - 1]; };
  const loops = [];
  for (const s of start) {
    if (next[s] < 0) continue;
    const loop = []; let e = s;
    while (e >= 0 && next[e] >= 0) { loop.push(point(e)); const n = next[e]; next[e] = -1; e = n; }
    let area = 0; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) area += loop[j][0] * loop[i][1] - loop[i][0] * loop[j][1];
    if (Math.abs(area) / 2 >= SPECK) loops.push(loop);
  }
  return loops;
}

/** Douglas-Peucker on a closed loop. */
function simplify(loop, tolerance) {
  let far = 0, best = -1;
  for (let i = 1; i < loop.length; i++) { const d = (loop[i][0] - loop[0][0]) ** 2 + (loop[i][1] - loop[0][1]) ** 2; if (d > best) { best = d; far = i; } }
  const pts = [...loop, loop[0]], keep = new Uint8Array(pts.length); keep[0] = keep[far] = keep[pts.length - 1] = 1;
  const stack = [[0, far], [far, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(), [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay, len = Math.hypot(dx, dy) || 1; let m = tolerance, at = -1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((pts[i][0] - ax) * dy - (pts[i][1] - ay) * dx) / len; if (d > m) { m = d; at = i; } }
    if (at > 0) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.slice(0, -1).filter((_, i) => keep[i]);
}

/** Rounds the corners a pen would round: curves through the middles of the sides, sharp turns stay sharp. */
function draw(loop, S) {
  const n = loop.length, r = (v) => Math.round(v * S), P = loop.map(([x, y]) => [r(x), r(y)]);
  let out = '', cx = 0, cy = 0;
  const num = (v) => (v < 0 ? `${v}` : ` ${v}`), pair = (x, y, ox = cx, oy = cy) => num(x - ox) + num(y - oy);
  const mid = (a, b) => [Math.round((a[0] + b[0]) / 2), Math.round((a[1] + b[1]) / 2)];
  const first = mid(P[n - 1], P[0]);
  out = `M${first[0]} ${first[1]}`; [cx, cy] = first; let last = '';
  for (let i = 0; i < n; i++) {
    const p = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n], m = mid(p, b);
    const ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1], cos = (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1);
    const cmd = cos < 0.2 ? 'l' : 'q', body = cmd === 'q' ? pair(p[0], p[1]) + pair(m[0], m[1]) : pair(p[0], p[1]) + pair(m[0], m[1], p[0], p[1]);
    out += cmd === last ? body : cmd + body.trimStart(); last = cmd; [cx, cy] = m;
  }
  return out + 'z';
}

export async function trace(file, orientation, { tolerance = 0.45 } = {}) {
  const raster = await rasterise(file, orientation), [a, b] = BOARDS[orientation], S = 2;
  const d = contours(raster).map((l) => simplify(l, tolerance)).filter((l) => l.length > 2).map((l) => draw(l, S)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${a * 1.5}" height="${b * 1.5}" viewBox="0 0 ${raster.W * S} ${raster.H * S}"><rect width="100%" height="100%" fill="#fff"/><path fill-rule="evenodd" d="${d}"/></svg>`;
}
