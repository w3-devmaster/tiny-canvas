/** Pure input helpers: coordinate mapping, pen pressure and palm arbitration. No DOM access. */

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Maps viewport (CSS px) coordinates to artboard px. The rect must be measured at event time; since
 * getBoundingClientRect already includes CSS scaling and transforms, devicePixelRatio never matters.
 */
export function clientToArtboard(
  clientX: number,
  clientY: number,
  rect: RectLike,
  width: number,
  height: number,
): { x: number; y: number } {
  if (!(rect.width > 0) || !(rect.height > 0)) return { x: 0, y: 0 };
  return {
    x: ((clientX - rect.left) / rect.width) * width,
    y: ((clientY - rect.top) / rect.height) * height,
  };
}

/** Pressure at which every tool draws at its nominal width. */
export const NEUTRAL_PRESSURE = 0.5;

/**
 * Turns raw pointer pressure into something safe to draw with. Browsers report a constant 0.5 (or 0)
 * when hardware has no pressure sensor, so pressure is only trusted for a pen, and only once a value
 * other than 0 / 0.5 has been seen. Returns null while pressure is not trustworthy.
 */
export class PressureTracker {
  private value: number | null = null;

  constructor(private readonly pointerType: string) {}

  next(raw: number): number | null {
    if (this.pointerType !== "pen") return null;
    if (!Number.isFinite(raw) || raw <= 0) return this.value;
    const pressure = Math.min(1, raw);
    if (this.value === null) {
      if (Math.abs(pressure - NEUTRAL_PRESSURE) < 0.001) return null;
      this.value = pressure;
    } else {
      this.value += (pressure - this.value) * 0.45;
    }
    return this.value;
  }
}

/** Touches this soon after pen activity are assumed to be the resting hand. */
export const PALM_WINDOW_MS = 500;

export type PointerVerdict = "start" | "ignore" | "takeover";

/** Decides what a new pointerdown does, given the stroke in progress and the last pen activity. */
export function judgePointerDown(
  incoming: { id: number; type: string },
  active: { id: number; type: string } | null,
  now: number,
  lastPenAt: number,
): PointerVerdict {
  if (incoming.type === "touch" && now - lastPenAt < PALM_WINDOW_MS) return "ignore";
  if (!active) return "start";
  if (incoming.type === "pen" && active.type === "touch") return "takeover";
  return "ignore";
}
