import { describe, expect, it } from "vitest";
import { floodFill } from "@/engine/fill";
import type { RGB } from "@/engine/color";

const RED: RGB = [230, 30, 40];
const GREEN: RGB = [20, 160, 70];
const BLUE: RGB = [30, 60, 220];

function board(width: number, height: number) {
  const paint = new Uint8ClampedArray(width * height * 4);
  const outline = new Uint8Array(width * height);
  const at = (x: number, y: number) => Array.from(paint.subarray((y * width + x) * 4, (y * width + x) * 4 + 4));
  return {
    paint,
    outline,
    at,
    /** Visible colour over white paper. */
    seen: (x: number, y: number) => {
      const [r, g, b, a] = at(x, y);
      return [r, g, b].map((c) => Math.round(255 + ((c - 255) * a) / 255));
    },
    set: (x: number, y: number, [r, g, b]: RGB, alpha = 255) => paint.set([r, g, b, alpha], (y * width + x) * 4),
    line: (x: number, y: number, alpha = 255) => (outline[y * width + x] = alpha),
    fill: (x: number, y: number, color: RGB, useOutline = true) =>
      floodFill({ paint, width, height, x, y, color, outline: useOutline ? outline : null }),
  };
}

/** Rectangle outline 6 px thick with anti-aliased (alpha 60 and 190) edges on both sides. */
function box(b: ReturnType<typeof board>, x0: number, y0: number, x1: number, y1: number) {
  const profile = [60, 190, 255, 255, 255, 255, 190, 60];
  profile.forEach((alpha, i) => {
    for (let y = y0 + i; y <= y1 - i; y++) {
      for (let x = x0 + i; x <= x1 - i; x++) {
        if (x === x0 + i || x === x1 - i || y === y0 + i || y === y1 - i) b.line(x, y, alpha);
      }
    }
  });
}

describe("floodFill with an outline", () => {
  it("fills an enclosed region up to and under the line, never beyond", () => {
    const b = board(100, 80);
    box(b, 20, 20, 70, 60);
    expect(b.fill(40, 40, RED)).not.toBeNull();
    expect(b.at(40, 40)).toEqual([...RED, 255]);
    // Whole anti-aliased slope on the inside is covered: no white halo.
    expect(b.at(27, 40)).toEqual([...RED, 255]);
    expect(b.at(26, 40)).toEqual([...RED, 255]);
    // The slope on the far side stays untouched: no colour leaking out.
    expect(b.at(21, 40)).toEqual([0, 0, 0, 0]);
    expect(b.at(20, 40)).toEqual([0, 0, 0, 0]);
    expect(b.at(5, 5)).toEqual([0, 0, 0, 0]);
  });

  it("fills the open outside including document edges, but not the enclosed part", () => {
    const b = board(100, 80);
    box(b, 20, 20, 70, 60);
    b.fill(0, 0, BLUE);
    for (const [x, y] of [[0, 0], [99, 0], [0, 79], [99, 79], [20, 40]]) expect(b.at(x, y)).toEqual([...BLUE, 255]);
    expect(b.at(40, 40)).toEqual([0, 0, 0, 0]);
  });

  it("keeps adjacent regions sharing a line separate", () => {
    const b = board(120, 60);
    box(b, 10, 10, 60, 50);
    box(b, 53, 10, 110, 50);
    b.fill(30, 30, RED);
    b.fill(80, 30, GREEN);
    expect(b.at(30, 30)).toEqual([...RED, 255]);
    expect(b.at(53, 30)).toEqual([...RED, 255]);
    expect(b.at(60, 30)).toEqual([...GREEN, 255]);
  });

  it("fills a region that touches the document edge", () => {
    const b = board(60, 60);
    for (let y = 0; y < 60; y++) for (let x = 30; x < 36; x++) b.line(x, y);
    b.fill(59, 59, RED);
    expect(b.at(59, 0)).toEqual([...RED, 255]);
    expect(b.at(29, 30)).toEqual([0, 0, 0, 0]);
  });

  it("fills a tiny region and finds it from a tap on the line next to it", () => {
    const b = board(40, 40);
    b.outline.fill(255);
    b.line(20, 20, 0);
    b.line(21, 20, 0);
    expect(b.fill(24, 20, RED)).not.toBeNull();
    expect(b.at(20, 20)).toEqual([...RED, 255]);
    expect(b.at(21, 20)).toEqual([...RED, 255]);
  });

  it("does nothing when the tap is deep inside a thick line or off the document", () => {
    const b = board(40, 40);
    b.outline.fill(255);
    b.line(1, 1, 0);
    expect(b.fill(20, 20, RED)).toBeNull();
    expect(b.fill(-1, 5, RED)).toBeNull();
    expect(b.fill(40, 5, RED)).toBeNull();
    expect(b.paint.every((v) => v === 0)).toBe(true);
  });

  it("replaces the old colour completely on every refill", () => {
    const b = board(100, 80);
    box(b, 20, 20, 70, 60);
    b.fill(40, 40, RED);
    const count = (c: RGB) => {
      let n = 0;
      for (let y = 0; y < 80; y++) for (let x = 0; x < 100; x++) if (b.at(x, y).join() === [...c, 255].join()) n++;
      return n;
    };
    const covered = count(RED);
    for (const [next, old] of [[BLUE, RED], [GREEN, BLUE], [RED, GREEN]] as const) {
      b.fill(45, 45, next);
      expect(count(old)).toBe(0);
      expect(count(next)).toBe(covered);
    }
  });

  it("is a no-op for the colour that is already there", () => {
    const b = board(100, 80);
    box(b, 20, 20, 70, 60);
    b.fill(40, 40, RED);
    expect(b.fill(40, 40, RED)).toBeNull();
    expect(b.fill(5, 5, [255, 255, 255])).toBeNull();
  });
});

describe("floodFill around user artwork", () => {
  /** Vertical blue stroke, 4 px solid with 50 % edges, across the whole board. */
  function stroke(b: ReturnType<typeof board>) {
    for (let y = 0; y < 40; y++) {
      b.set(19, y, BLUE, 128);
      for (let x = 20; x < 24; x++) b.set(x, y, BLUE);
      b.set(24, y, BLUE, 128);
    }
  }

  it("stops at a stroke and blends the new colour into its soft edge", () => {
    const b = board(60, 40);
    stroke(b);
    b.fill(5, 5, RED, false);
    expect(b.at(18, 20)).toEqual([...RED, 255]);
    b.at(19, 20).slice(0, 3).forEach((v, i) => expect(Math.abs(v - (RED[i] + BLUE[i]) / 2)).toBeLessThan(3));
    expect(b.at(20, 20)).toEqual([...BLUE, 255]);
    // The other side of the stroke still blends into white.
    expect(b.at(24, 20)).toEqual([...BLUE, 128]);
    expect(b.at(40, 20)).toEqual([0, 0, 0, 0]);
  });

  it("does not leave the previous fill colour in the soft edge", () => {
    const b = board(60, 40);
    stroke(b);
    b.fill(5, 5, RED, false);
    b.fill(5, 5, GREEN, false);
    b.at(19, 20).slice(0, 3).forEach((v, i) => expect(Math.abs(v - (GREEN[i] + BLUE[i]) / 2)).toBeLessThan(3));
  });

  it("respects strokes inside an outlined region", () => {
    const b = board(60, 40);
    stroke(b);
    b.fill(40, 20, RED);
    expect(b.at(5, 20)).toEqual([0, 0, 0, 0]);
    expect(b.at(21, 20)).toEqual([...BLUE, 255]);
  });

  it("treats nearly equal colours as one area", () => {
    const b = board(20, 20);
    for (let i = 0; i < 400; i++) b.set(i % 20, (i / 20) | 0, [100 + (i % 12), 100, 100]);
    b.fill(3, 3, GREEN, false);
    expect(b.seen(19, 19)).toEqual([...GREEN]);
    expect(b.seen(11, 0)).toEqual([...GREEN]);
  });

  it("fills a full-size board in reasonable time, with many short runs", () => {
    const width = 1600;
    const height = 1200;
    const paint = new Uint8ClampedArray(width * height * 4);
    const outline = new Uint8Array(width * height);
    for (let y = 0; y < height - 1; y++) for (let x = 0; x < width; x++) if (x % 8 > 5) outline[y * width + x] = 255;
    const started = performance.now();
    floodFill({ paint, width, height, x: 0, y: 0, color: RED, outline });
    expect(performance.now() - started).toBeLessThan(2000);
    expect(paint[(width - 3) * 4 + 3]).toBe(255);
  });
});
