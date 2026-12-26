import { describe, expect, it } from "vitest";
import { judgePointerDown, mayBecomePinch } from "@/engine/input";
import { MAX_ZOOM, moveView, viewTransform, WHOLE } from "@/engine/view";

describe("moveView", () => {
  it("keeps the point between the fingers in place", () => {
    const from = { x: 0.3, y: 0.6 }, to = { x: 0.4, y: 0.5 };
    const view = moveView({ scale: 2, x: 0.2, y: 0.25 }, 3, from, to);
    expect(view.x + to.x / view.scale).toBeCloseTo(0.2 + from.x / 2);
    expect(view.y + to.y / view.scale).toBeCloseTo(0.25 + from.y / 2);
  });
  it("never leaves the paper or the zoom limits", () => {
    expect(moveView(WHOLE, 0.2, { x: 0.9, y: 0.1 })).toEqual(WHOLE);
    expect(moveView(WHOLE, 99, { x: 1, y: 0 })).toEqual({ scale: MAX_ZOOM, x: 1 - 1 / MAX_ZOOM, y: 0 });
    expect(moveView({ scale: 2, x: 0.5, y: 0 }, 2, { x: 0, y: 0 }, { x: -5, y: 5 })).toEqual({ scale: 2, x: 0.5, y: 0 });
  });
  it("adds no transform to the whole paper", () => {
    expect(viewTransform(WHOLE)).toBe("");
    expect(viewTransform({ scale: 2, x: 0.25, y: 0.5 })).toBe("translate(-50%, -100%) scale(2)");
  });
});

describe("second finger", () => {
  it("pinches early on, but never throws away a real stroke or beats the pen", () => {
    expect(mayBecomePinch(100, 200)).toBe(true);
    expect(mayBecomePinch(5000, 3)).toBe(true);
    expect(mayBecomePinch(800, 200)).toBe(false);
    const second = { id: 2, type: "touch" };
    expect(judgePointerDown(second, { id: 1, type: "touch", mayPinch: true }, 9000, 0)).toBe("pinch");
    expect(judgePointerDown(second, { id: 1, type: "touch", mayPinch: false }, 9000, 0)).toBe("ignore");
    expect(judgePointerDown(second, { id: 1, type: "pen", mayPinch: true }, 9000, 0)).toBe("ignore");
    expect(judgePointerDown(second, { id: 1, type: "touch", mayPinch: true }, 9000, 8900)).toBe("ignore");
  });
});
