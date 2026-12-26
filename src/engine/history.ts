/**
 * Bounded undo history made of changed tiles.
 *
 * Trade-off: each action stores the pixels before AND after of every 64 px tile it touched,
 * run-length encoded when that is smaller. Compared with full snapshots this costs a diff per action,
 * but a typical stroke takes some hundred KB instead of 7.7 MB, and flat fills and clears almost
 * nothing. Compared with replaying commands, undo is pixel exact, takes constant time and needs no
 * checkpoints, at the price of storing textured strokes nearly raw. When the action cap or memory
 * budget is exceeded the oldest actions are forgotten; the pixels themselves are never affected.
 */
import { clip, type Rect } from "./rect";

export const TILE = 64;
export const MAX_ACTIONS = 30;
export const MAX_BYTES = 96 * 1024 * 1024;

interface Packed {
  /** Alternating run length / pixel value when `rle`, raw pixels otherwise. */
  data: Uint32Array;
  rle: boolean;
}

export interface TileChange {
  x: number;
  y: number;
  width: number;
  height: number;
  before: Packed;
  after: Packed;
}

export type Transaction = readonly TileChange[];

function pack(pixels: Uint32Array): Packed {
  const limit = pixels.length >> 1;
  let runs = 1;
  for (let i = 1; i < pixels.length && runs <= limit; i++) if (pixels[i] !== pixels[i - 1]) runs++;
  if (runs >= limit) return { data: pixels, rle: false };
  const data = new Uint32Array(runs * 2);
  let out = 0;
  let start = 0;
  for (let i = 1; i <= pixels.length; i++) {
    if (i < pixels.length && pixels[i] === pixels[start]) continue;
    data[out++] = i - start;
    data[out++] = pixels[start];
    start = i;
  }
  return { data, rle: true };
}

export function unpack(packed: Packed, length: number): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint32Array(length);
  if (packed.rle) {
    let at = 0;
    for (let i = 0; i < packed.data.length; i += 2) {
      pixels.fill(packed.data[i + 1], at, at + packed.data[i]);
      at += packed.data[i];
    }
  } else {
    pixels.set(packed.data);
  }
  return new Uint8ClampedArray(pixels.buffer);
}

/** Grows a rect to whole tiles, clipped to the document. */
export function alignToTiles(rect: Rect, width: number, height: number): Rect | null {
  return clip(
    {
      x0: Math.floor(rect.x0 / TILE) * TILE,
      y0: Math.floor(rect.y0 / TILE) * TILE,
      x1: Math.ceil(rect.x1 / TILE) * TILE,
      y1: Math.ceil(rect.y1 / TILE) * TILE,
    },
    width,
    height,
  );
}

/** Collects changed tiles. Both buffers are RGBA covering exactly `area` (see alignToTiles). */
export function diffTiles(before: Uint8ClampedArray, after: Uint8ClampedArray, area: Rect): Transaction {
  const stride = area.x1 - area.x0;
  const rows = area.y1 - area.y0;
  const a = new Uint32Array(before.buffer, before.byteOffset, stride * rows);
  const b = new Uint32Array(after.buffer, after.byteOffset, stride * rows);
  const changes: TileChange[] = [];
  for (let ty = 0; ty < rows; ty += TILE) {
    const height = Math.min(TILE, rows - ty);
    for (let tx = 0; tx < stride; tx += TILE) {
      const width = Math.min(TILE, stride - tx);
      if (!differs(a, b, tx, ty, width, height, stride)) continue;
      const cut = (source: Uint32Array) => {
        const tile = new Uint32Array(width * height);
        for (let y = 0; y < height; y++) {
          const from = (ty + y) * stride + tx;
          tile.set(source.subarray(from, from + width), y * width);
        }
        return pack(tile);
      };
      changes.push({ x: area.x0 + tx, y: area.y0 + ty, width, height, before: cut(a), after: cut(b) });
    }
  }
  return changes;
}

function differs(a: Uint32Array, b: Uint32Array, x: number, y: number, w: number, h: number, stride: number) {
  for (let row = y; row < y + h; row++) {
    for (let i = row * stride + x, end = i + w; i < end; i++) if (a[i] !== b[i]) return true;
  }
  return false;
}

function sizeOf(transaction: Transaction): number {
  let bytes = 0;
  for (const tile of transaction) bytes += tile.before.data.byteLength + tile.after.data.byteLength + 64;
  return bytes;
}

export class History {
  private done: Transaction[] = [];
  private undone: Transaction[] = [];
  private used = 0;

  constructor(
    private readonly maxActions = MAX_ACTIONS,
    private readonly maxBytes = MAX_BYTES,
  ) {}

  get canUndo(): boolean {
    return this.done.length > 0;
  }

  get canRedo(): boolean {
    return this.undone.length > 0;
  }

  get bytes(): number {
    return this.used;
  }

  /** Records an action and drops the redo branch. Returns false (recording nothing) for a no-op. */
  push(transaction: Transaction): boolean {
    if (transaction.length === 0) return false;
    for (const old of this.undone) this.used -= sizeOf(old);
    this.undone = [];
    this.done.push(transaction);
    this.used += sizeOf(transaction);
    while (this.done.length > this.maxActions || (this.used > this.maxBytes && this.done.length > 1)) {
      this.used -= sizeOf(this.done.shift() as Transaction);
    }
    return true;
  }

  /** Moves back one action; the caller writes the `before` tiles. */
  undo(): Transaction | null {
    const transaction = this.done.pop();
    if (!transaction) return null;
    this.undone.push(transaction);
    return transaction;
  }

  /** Moves forward one action; the caller writes the `after` tiles. */
  redo(): Transaction | null {
    const transaction = this.undone.pop();
    if (!transaction) return null;
    this.done.push(transaction);
    return transaction;
  }
}
