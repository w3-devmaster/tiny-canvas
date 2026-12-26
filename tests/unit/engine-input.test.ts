import { describe, expect, it } from "vitest";
import { clientToArtboard, judgePointerDown, PressureTracker } from "@/engine/input";
import { StrokePath } from "@/engine/stroke";

describe("clientToArtboard", () => {
  it("maps corners and centre through offset and scale", () => {
    const rect = { left: 100, top: 50, width: 400, height: 300 };
    expect(clientToArtboard(100, 50, rect, 1600, 1200)).toEqual({ x: 0, y: 0 });
    expect(clientToArtboard(500, 350, rect, 1600, 1200)).toEqual({ x: 1600, y: 1200 });
    expect(clientToArtboard(300, 200, rect, 1600, 1200)).toEqual({ x: 800, y: 600 });
    expect(clientToArtboard(90, 50, rect, 1600, 1200).x).toBe(-40);
  });

  it("survives a collapsed element", () => {
    expect(clientToArtboard(5, 5, { left: 0, top: 0, width: 0, height: 0 }, 1600, 1200)).toEqual({ x: 0, y: 0 });
  });
});

describe("PressureTracker", () => {
  it("ignores mouse and touch pressure", () => {
    expect(new PressureTracker("mouse").next(0.5)).toBeNull();
    expect(new PressureTracker("touch").next(0.9)).toBeNull();
  });

  it("ignores pens that only report 0 or 0.5", () => {
    const pen = new PressureTracker("pen");
    expect([0, 0.5, 0.5, 0].map((p) => pen.next(p))).toEqual([null, null, null, null]);
  });

  it("follows real pressure smoothly and keeps the last value on release", () => {
    const pen = new PressureTracker("pen");
    expect(pen.next(0.2)).toBeCloseTo(0.2);
    const next = pen.next(0.8) as number;
    expect(next).toBeGreaterThan(0.2);
    expect(next).toBeLessThan(0.8);
    expect(pen.next(0)).toBe(next);
  });
});

describe("judgePointerDown", () => {
  const touch = { id: 1, type: "touch" };
  const pen = { id: 2, type: "pen" };
  const long = -Infinity;
  it("allows one stroke at a time, with the pen winning over touch", () => {
    expect(judgePointerDown(touch, null, 1000, long)).toBe("start");
    expect(judgePointerDown({ id: 3, type: "touch" }, touch, 1000, long)).toBe("ignore");
    expect(judgePointerDown(pen, touch, 1000, long)).toBe("takeover");
    expect(judgePointerDown(touch, pen, 9000, 1000)).toBe("ignore");
  });
  it("ignores touches shortly after pen use only", () => {
    expect(judgePointerDown(touch, null, 1100, 1000)).toBe("ignore");
    expect(judgePointerDown(touch, null, 1600, 1000)).toBe("start");
    expect(judgePointerDown(pen, null, 1100, 1000)).toBe("start");
  });
});

describe("StrokePath", () => {
  const plain = { taper: 0, roughness: 0 };
  it("turns a tap into one full-size dot", () => {
    const path = new StrokePath({ taper: 60, roughness: 0 });
    path.add(10, 20, 8);
    const { settled, tail } = path.advance();
    expect(settled).toEqual([]);
    expect(tail).toEqual([{ x: 10, y: 20, r: 8, s: 0 }]);
  });

  it("bridges far apart points without gaps and reaches the pointer", () => {
    const path = new StrokePath(plain);
    const samples = [];
    for (const [x, y] of [[0, 0], [600, 0], [600, 500], [0, 900]]) {
      path.add(x, y, 5);
      samples.push(...path.advance().settled);
    }
    const { tail } = path.advance();
    samples.push(...tail);
    for (let i = 1; i < samples.length; i++) {
      expect(Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y)).toBeLessThan(5);
    }
    expect(tail.at(-1)).toMatchObject({ x: 0, y: 900 });
  });

  it("does constant work per frame on long strokes", () => {
    const path = new StrokePath({ taper: 60, roughness: 0 });
    for (let i = 0; i < 20000; i++) {
      path.add(800 + Math.cos(i / 9) * 300, 600 + Math.sin(i / 7) * 300, 6);
      const { settled, tail } = path.advance();
      expect(settled.length + tail.length).toBeLessThan(400);
    }
  });
});
