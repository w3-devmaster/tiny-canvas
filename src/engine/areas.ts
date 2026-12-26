/**
 * Splits line art into the areas a person would see, also where the drawn lines do not quite meet.
 *
 * Realistic line art is full of small openings, through which a plain flood runs from the sky into
 * a face. Here areas grow from their widest places outwards. Where two of them meet in a neck that is
 * narrow, both in itself and compared with the smaller of the two, they stay apart; otherwise they
 * are one area. An evenly thin area, such as a blade of grass, has no such neck and stays whole.
 */
import { BARRIER_ALPHA } from "./fill";

/** Chamfer distance: 3 per straight step, 4 per diagonal one. */
const STEP = 3;
const DIAGONAL = 4;
/** Wider openings (half width, px) are meant to be open. */
const MAX_NECK = 12 * STEP;
/** A neck closes when it is narrower than this share of the smaller area. */
const NECK_SHARE = 0.45;
/** Slivers (half width, px) that touch an area belong to it. */
const SLIVER = 3 * STEP;
const MAX_DISTANCE = 1023;

/** One label per pixel: 0 on the lines, otherwise the same number for the same area. */
export function findAreas(outline: Uint8Array, width: number, height: number): Int32Array {
  const size = width * height;
  const distance = new Uint16Array(size);

  // 1. Distance to the nearest line. The paper's edge is not a line.
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      if (outline[i] >= BARRIER_ALPHA) continue;
      let d = MAX_DISTANCE;
      if (x > 0) d = Math.min(d, distance[i - 1] + STEP);
      if (y > 0) {
        d = Math.min(d, distance[i - width] + STEP);
        if (x > 0) d = Math.min(d, distance[i - width - 1] + DIAGONAL);
        if (x < width - 1) d = Math.min(d, distance[i - width + 1] + DIAGONAL);
      }
      distance[i] = d;
    }
  }
  const starts = new Uint32Array(MAX_DISTANCE + 2);
  for (let y = height - 1, i = size - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--, i--) {
      let d = distance[i];
      if (d === 0) continue;
      if (x < width - 1) d = Math.min(d, distance[i + 1] + STEP);
      if (y < height - 1) {
        d = Math.min(d, distance[i + width] + STEP);
        if (x < width - 1) d = Math.min(d, distance[i + width + 1] + DIAGONAL);
        if (x > 0) d = Math.min(d, distance[i + width - 1] + DIAGONAL);
      }
      distance[i] = d;
      starts[d]++;
    }
  }

  // 2. All open pixels, the widest places first.
  let open = 0;
  for (let d = MAX_DISTANCE; d > 0; d--) {
    const count = starts[d];
    starts[d] = open;
    open += count;
  }
  const order = new Uint32Array(open);
  for (let i = 0; i < size; i++) if (distance[i] > 0) order[starts[distance[i]]++] = i;

  // 3. Grow and join.
  const labels = new Int32Array(size);
  const parent = [0];
  const peak = [0];
  const root = (label: number) => {
    while (parent[label] !== label) label = parent[label] = parent[parent[label]];
    return label;
  };
  const near = [0, 0, 0, 0];
  for (const i of order) {
    const d = distance[i];
    const x = i % width;
    near[0] = x > 0 ? i - 1 : -1;
    near[1] = x < width - 1 ? i + 1 : -1;
    near[2] = i - width;
    near[3] = i + width < size ? i + width : -1;
    let mine = 0;
    let widest = 0;
    for (const n of near) {
      if (n < 0 || labels[n] === 0) continue;
      const other = root(labels[n]);
      if (mine === 0) {
        mine = other;
        widest = distance[n];
        continue;
      }
      if (other === mine) continue;
      const smaller = Math.min(peak[mine], peak[other]);
      if (d > MAX_NECK || smaller <= SLIVER || d >= smaller * NECK_SHARE) {
        const [big, small] = peak[mine] >= peak[other] ? [mine, other] : [other, mine];
        parent[small] = big;
        mine = big;
        widest = Math.max(widest, distance[n]);
      } else if (distance[n] > widest) {
        mine = other;
        widest = distance[n];
      }
    }
    if (mine === 0) {
      mine = parent.length;
      parent.push(mine);
      peak.push(d);
    }
    labels[i] = mine;
  }
  for (const i of order) labels[i] = root(labels[i]);
  return labels;
}
