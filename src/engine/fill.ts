/**
 * Bucket fill on plain typed arrays (no canvas), so it can be unit tested.
 *
 * Region growing is an iterative scanline flood. Memory is bounded: one byte per pixel plus a stack
 * holding at most one entry per horizontal run.
 *
 * What stops the flood:
 *  - line art: pixels whose outline alpha is >= BARRIER_ALPHA, whatever is painted there;
 *  - in detailed pictures: the border of the area (see areas.ts), also where the lines leave a gap;
 *  - user artwork: pixels whose visible colour (paint over white paper) differs from the tapped one.
 *
 * What hides seams afterwards:
 *  - under line art, the fill creeps a few px "uphill" (towards more opaque outline). It covers the
 *    anti-aliased slope on its own side and stops before the slope of the neighbouring region;
 *  - next to user artwork, the 2 px anti-aliased rim is re-tinted: the share of the old colour in
 *    each blended pixel is replaced by the new colour.
 */
import type { RGB } from "./color";
import type { Rect } from "./rect";

export const BARRIER_ALPHA = 128;
/** Largest per-channel difference still regarded as the same colour. */
export const FILL_TOLERANCE = 32;
const SAME_COLOR = 3;
const SEEK_RADIUS = 6;
const UNDER_OUTLINE_PX = 4;
const RIM_PX = 2;

const REGION = 1;
const UNDER_OUTLINE = 2;
const RIM = 3;

export interface FillInput {
  /** Straight-alpha RGBA of the paint layer. Modified in place on success. */
  paint: Uint8ClampedArray;
  width: number;
  height: number;
  x: number;
  y: number;
  color: RGB;
  /** Alpha channel of the rasterised outline, one byte per pixel. */
  outline?: Uint8Array | null;
  /** Area number per pixel, from findAreas; the fill stays inside the tapped one. */
  areas?: Int32Array | null;
}

/** Returns the changed rectangle, or null (paint untouched) when there is nothing to fill. */
export function floodFill(input: FillInput): Rect | null {
  const { paint, width, height, color, outline, areas } = input;
  const seed = findSeed(input);
  if (seed < 0) return null;

  const pixels = new Uint32Array(paint.buffer, paint.byteOffset, width * height);
  const over = (offset: number, alpha: number) => 255 + ((paint[offset] - 255) * alpha) / 255;

  const seedAlpha = paint[seed * 4 + 3];
  const sr = over(seed * 4, seedAlpha);
  const sg = over(seed * 4 + 1, seedAlpha);
  const sb = over(seed * 4 + 2, seedAlpha);
  const [fr, fg, fb] = color;
  if (Math.max(Math.abs(sr - fr), Math.abs(sg - fg), Math.abs(sb - fb)) <= SAME_COLOR) return null;

  let lastPixel = pixels[seed];
  let lastMatch = true;
  const matches = (i: number): boolean => {
    const value = pixels[i];
    if (value === lastPixel) return lastMatch;
    const o = i * 4;
    const a = paint[o + 3];
    lastPixel = value;
    lastMatch =
      Math.abs(over(o, a) - sr) <= FILL_TOLERANCE &&
      Math.abs(over(o + 1, a) - sg) <= FILL_TOLERANCE &&
      Math.abs(over(o + 2, a) - sb) <= FILL_TOLERANCE;
    return lastMatch;
  };

  const mask = new Uint8Array(width * height);
  const open = (i: number) =>
    mask[i] === 0 && (!outline || outline[i] < BARRIER_ALPHA) && (!areas || areas[i] === areas[seed]) && matches(i);

  // 1. Flood.
  const stack: number[] = [seed];
  let minX = width;
  let maxX = 0;
  let minY = height;
  let maxY = 0;
  while (stack.length > 0) {
    const start = stack.pop() as number;
    if (!open(start)) continue;
    const y = (start / width) | 0;
    const rowStart = y * width;
    const rowEnd = rowStart + width;
    let left = start;
    while (left > rowStart && open(left - 1)) left--;
    let right = start + 1;
    while (right < rowEnd && open(right)) right++;
    mask.fill(REGION, left, right);
    if (left - rowStart < minX) minX = left - rowStart;
    if (right - rowStart > maxX) maxX = right - rowStart;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    for (let side = -1; side <= 1; side += 2) {
      const ny = y + side;
      if (ny < 0 || ny >= height) continue;
      const shift = side * width;
      let inRun = false;
      for (let i = left + shift; i < right + shift; i++) {
        const isOpen = open(i);
        if (isOpen && !inRun) stack.push(i);
        inRun = isOpen;
      }
    }
  }

  // 2. Grow the seams from the region's border.
  let frontier: number[] = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x < maxX; x++) {
      const i = y * width + x;
      if (mask[i] !== REGION) continue;
      if (
        (x > 0 && mask[i - 1] === 0) ||
        (x < width - 1 && mask[i + 1] === 0) ||
        (y > 0 && mask[i - width] === 0) ||
        (y < height - 1 && mask[i + width] === 0)
      ) {
        frontier.push(i);
      }
    }
  }
  const rim: number[] = [];
  for (let step = 1; step <= UNDER_OUTLINE_PX && frontier.length > 0; step++) {
    const next: number[] = [];
    for (const i of frontier) {
      const x = i % width;
      const y = (i / width) | 0;
      const from = mask[i];
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const n = ny * width + nx;
          if (mask[n] !== 0) continue;
          if (outline && outline[n] >= BARRIER_ALPHA) {
            if (from === RIM || outline[n] < outline[i]) continue;
            mask[n] = UNDER_OUTLINE;
          } else {
            if (from === UNDER_OUTLINE || step > RIM_PX || matches(n)) continue;
            mask[n] = RIM;
            rim.push(n);
          }
          next.push(n);
        }
      }
    }
    frontier = next;
  }

  // 3. Work out every rim pixel from the untouched artwork before writing anything.
  const rimColors = new Uint8ClampedArray(rim.length * 3);
  const rimChanged = new Uint8Array(rim.length);
  rim.forEach((i, k) => {
    const x = i % width;
    const y = (i / width) | 0;
    // The artwork's own colour: the neighbour that differs most from the colour being replaced.
    let best = -1;
    let or = 0;
    let og = 0;
    let ob = 0;
    for (let ny = Math.max(0, y - 2); ny <= Math.min(height - 1, y + 2); ny++) {
      for (let nx = Math.max(0, x - 2); nx <= Math.min(width - 1, x + 2); nx++) {
        const n = ny * width + nx;
        if (outline && outline[n] >= BARRIER_ALPHA) continue;
        const a = paint[n * 4 + 3];
        const dr = over(n * 4, a) - sr;
        const dg = over(n * 4 + 1, a) - sg;
        const db = over(n * 4 + 2, a) - sb;
        const distance = dr * dr + dg * dg + db * db;
        if (distance > best) {
          best = distance;
          or = dr;
          og = dg;
          ob = db;
        }
      }
    }
    const a = paint[i * 4 + 3];
    const pr = over(i * 4, a);
    const pg = over(i * 4 + 1, a);
    const pb = over(i * 4 + 2, a);
    const share = ((pr - sr) * or + (pg - sg) * og + (pb - sb) * ob) / Math.max(1, best);
    if (share > 0.97) return;
    const old = 1 - Math.max(0, share);
    rimColors[k * 3] = pr + (fr - sr) * old;
    rimColors[k * 3 + 1] = pg + (fg - sg) * old;
    rimColors[k * 3 + 2] = pb + (fb - sb) * old;
    rimChanged[k] = 1;
  });

  // 4. Write.
  const x0 = Math.max(0, minX - UNDER_OUTLINE_PX);
  const x1 = Math.min(width, maxX + UNDER_OUTLINE_PX);
  const y0 = Math.max(0, minY - UNDER_OUTLINE_PX);
  const y1 = Math.min(height, maxY + 1 + UNDER_OUTLINE_PX);
  const solid = new Uint32Array(new Uint8Array([fr, fg, fb, 255]).buffer)[0];
  for (let y = y0; y < y1; y++) {
    for (let i = y * width + x0, end = y * width + x1; i < end; i++) {
      if (mask[i] === REGION || mask[i] === UNDER_OUTLINE) pixels[i] = solid;
    }
  }
  rim.forEach((i, k) => {
    if (!rimChanged[k]) return;
    paint[i * 4] = rimColors[k * 3];
    paint[i * 4 + 1] = rimColors[k * 3 + 1];
    paint[i * 4 + 2] = rimColors[k * 3 + 2];
    paint[i * 4 + 3] = 255;
  });
  return { x0, y0, x1, y1 };
}

/** The tapped pixel, or the closest one off the outline within a few px; -1 if there is none. */
function findSeed({ width, height, x, y, outline }: FillInput): number {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  if (!(cx >= 0 && cy >= 0 && cx < width && cy < height)) return -1;
  if (!outline || outline[cy * width + cx] < BARRIER_ALPHA) return cy * width + cx;
  let best = SEEK_RADIUS * SEEK_RADIUS + 1;
  let found = -1;
  for (let ny = Math.max(0, cy - SEEK_RADIUS); ny <= Math.min(height - 1, cy + SEEK_RADIUS); ny++) {
    for (let nx = Math.max(0, cx - SEEK_RADIUS); nx <= Math.min(width - 1, cx + SEEK_RADIUS); nx++) {
      const distance = (nx - cx) ** 2 + (ny - cy) ** 2;
      if (distance < best && outline[ny * width + nx] < BARRIER_ALPHA) {
        best = distance;
        found = ny * width + nx;
      }
    }
  }
  return found;
}
