import { describe, expect, it } from "vitest";
import { alignToTiles, diffTiles, History, TILE, unpack, type Transaction } from "@/engine/history";

const W = 150;
const H = 100;
const AREA = { x0: 0, y0: 0, x1: W, y1: H };

function noisy(seed: number) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < data.length; i++) data[i] = (i * 31 + seed * 17 + (i >> 5)) & 255;
  return data;
}

function apply(target: Uint8ClampedArray, transaction: Transaction, side: "before" | "after") {
  for (const tile of transaction) {
    const pixels = unpack(tile[side], tile.width * tile.height);
    for (let y = 0; y < tile.height; y++) {
      target.set(pixels.subarray(y * tile.width * 4, (y + 1) * tile.width * 4), ((tile.y + y) * W + tile.x) * 4);
    }
  }
}

const step = (seed: number) => diffTiles(noisy(seed), noisy(seed + 1), AREA);

describe("diffTiles", () => {
  it("restores both sides exactly, for textured and flat pixels", () => {
    for (const after of [noisy(2), new Uint8ClampedArray(W * H * 4).fill(200)]) {
      const before = noisy(1);
      const transaction = diffTiles(before, after, AREA);
      const canvas = after.slice();
      apply(canvas, transaction, "before");
      expect(canvas).toEqual(before);
      apply(canvas, transaction, "after");
      expect(canvas).toEqual(after);
    }
  });

  it("stores only changed tiles, and flat ones compactly", () => {
    const before = new Uint8ClampedArray(W * H * 4);
    const after = before.slice();
    after[(70 * W + 140) * 4] = 9;
    const transaction = diffTiles(before, after, AREA);
    expect(transaction.map(({ x, y, width, height }) => [x, y, width, height])).toEqual([[128, 64, 22, 36]]);
    expect(transaction[0].after.data.length).toBeLessThan(10);
  });

  it("aligns areas to tiles inside the document", () => {
    expect(alignToTiles({ x0: 70, y0: 3, x1: 71, y1: 65 }, W, H)).toEqual({ x0: TILE, y0: 0, x1: 128, y1: H });
    expect(alignToTiles({ x0: -50, y0: 0, x1: -10, y1: 9 }, W, H)).toBeNull();
  });
});

describe("History", () => {
  it("walks back and forth", () => {
    const history = new History();
    const [a, b] = [step(1), step(2)];
    history.push(a);
    history.push(b);
    expect(history.undo()).toBe(b);
    expect(history.undo()).toBe(a);
    expect(history.undo()).toBeNull();
    expect(history.redo()).toBe(a);
    expect(history.redo()).toBe(b);
    expect(history.redo()).toBeNull();
  });

  it("drops the redo branch, and its memory, on a new action", () => {
    const history = new History();
    history.push(step(1));
    const bytes = history.bytes;
    history.push(step(2));
    history.undo();
    history.push(step(3));
    expect(history.canRedo).toBe(false);
    expect(history.bytes).toBe(bytes * 2);
  });

  it("ignores actions that changed nothing and keeps redo", () => {
    const history = new History();
    history.push(step(1));
    history.undo();
    expect(history.push(diffTiles(noisy(1), noisy(1), AREA))).toBe(false);
    expect(history.canRedo).toBe(true);
    expect(history.canUndo).toBe(false);
  });

  it("is bounded by actions and by bytes, but always keeps the latest action", () => {
    const byCount = new History(30);
    for (let i = 0; i < 40; i++) byCount.push(step(i));
    let count = 0;
    while (byCount.undo()) count++;
    expect(count).toBe(30);

    const probe = new History();
    probe.push(step(1));
    const byBytes = new History(30, probe.bytes * 2.5);
    for (let i = 0; i < 10; i++) byBytes.push(step(i));
    expect(byBytes.bytes).toBeLessThanOrEqual(probe.bytes * 2.5);
    const tiny = new History(30, 1);
    tiny.push(step(1));
    expect(tiny.canUndo).toBe(true);
  });
});
