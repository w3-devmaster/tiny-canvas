import { describe, expect, it } from "vitest";
import { findAreas } from "@/engine/areas";
import { floodFill } from "@/engine/fill";

const W = 200;
const H = 120;

/** Paper with a vertical line at x = 100..103 that is open for `gap` px in the middle. */
function halves(gap: number) {
  const outline = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) if (Math.abs(y - H / 2) >= gap / 2) outline.fill(255, y * W + 100, y * W + 104);
  return outline;
}
const at = (areas: Int32Array, x: number, y: number) => areas[y * W + x];

describe("findAreas", () => {
  it("keeps two areas apart when their line has a small gap", () => {
    const areas = findAreas(halves(10), W, H);
    expect(at(areas, 40, 60)).toBeGreaterThan(0);
    expect(at(areas, 160, 60)).toBeGreaterThan(0);
    expect(at(areas, 40, 60)).not.toBe(at(areas, 160, 60));
    expect(at(areas, 101, 5)).toBe(0);
    expect(new Set(areas).size).toBe(3);
  });

  it("joins them through a wide opening", () => {
    const areas = findAreas(halves(50), W, H);
    expect(at(areas, 40, 60)).toBe(at(areas, 160, 60));
  });

  it("keeps an evenly thin shape and a shape with a slight waist whole", () => {
    const outline = new Uint8Array(W * H).fill(255);
    for (let x = 10; x < 190; x++) {
      for (let y = 20; y < 28; y++) outline[y * W + x] = 0;
      const half = x > 90 && x < 110 ? 9 : 12;
      for (let y = 70 - half; y < 70 + half; y++) outline[y * W + x] = 0;
    }
    const areas = findAreas(outline, W, H);
    expect(at(areas, 12, 24)).toBe(at(areas, 187, 24));
    expect(at(areas, 12, 70)).toBe(at(areas, 187, 70));
    expect(at(areas, 12, 24)).not.toBe(at(areas, 12, 70));
  });

  it("treats paper without lines as one area", () => {
    expect(new Set(findAreas(new Uint8Array(W * H), W, H)).size).toBe(1);
  });

  it("stops a fill at the gap, which leaks without it", () => {
    const outline = halves(10);
    const fill = (areas: Int32Array | null) => {
      const paint = new Uint8ClampedArray(W * H * 4);
      floodFill({ paint, width: W, height: H, x: 40, y: 60, color: [255, 0, 0], outline, areas });
      return paint;
    };
    const right = (60 * W + 160) * 4 + 3;
    const left = (60 * W + 40) * 4 + 3;
    expect(fill(null)[right]).toBe(255);
    const kept = fill(findAreas(outline, W, H));
    expect([kept[left], kept[right]]).toEqual([255, 0]);
    // Filling the other side afterwards leaves no unpainted seam in the gap.
    floodFill({ paint: kept, width: W, height: H, x: 160, y: 60, color: [0, 0, 255], outline, areas: findAreas(outline, W, H) });
    for (let x = 0; x < W; x++) expect(kept[(60 * W + x) * 4 + 3]).toBe(255);
  });
});
