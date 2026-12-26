/** Look of each brush, and drawing of stroke samples onto a canvas. */
import { NEUTRAL_PRESSURE } from "./input";
import type { Rect } from "./rect";
import { clip, union } from "./rect";
import type { Sample, StrokeShape } from "./stroke";
import type { BrushId } from "./types";
import { createLayer, type Ctx } from "./canvas";
import { css, type RGB } from "./color";

type GrainId = "pencil" | "crayon";

interface BrushLook extends StrokeShape {
  /** Diameter at neutral pressure. */
  diameter: number;
  /** Applied once to the finished stroke, so overlaps within a stroke never darken. */
  opacity: number;
  /** Width change from lightest to firmest pressure, as a share of the diameter. */
  pressureRange: number;
  grain?: GrainId;
}

export function brushLook(brush: BrushId | "eraser", size: number): BrushLook {
  switch (brush) {
    case "pencil":
      return { diameter: Math.max(3, size * 0.35), opacity: 0.92, pressureRange: 0.7, taper: 0, roughness: 0, grain: "pencil" };
    case "marker":
      return { diameter: size * 1.25, opacity: 0.72, pressureRange: 0.25, taper: 0, roughness: 0 };
    case "crayon":
      return { diameter: Math.max(6, size), opacity: 1, pressureRange: 0.5, taper: 0, roughness: 0.16, grain: "crayon" };
    case "brush":
      return {
        diameter: Math.max(4, size * 1.1),
        opacity: 1,
        pressureRange: 1.2,
        taper: Math.min(150, Math.max(16, size * 1.8)),
        roughness: 0,
      };
    case "eraser":
      return { diameter: size * 1.25, opacity: 1, pressureRange: 0.4, taper: 0, roughness: 0 };
  }
}

/** Radius for a (possibly unavailable) pressure. */
export function radiusFor(look: BrushLook, pressure: number | null): number {
  const factor = pressure === null ? 1 : 1 + (pressure - NEUTRAL_PRESSURE) * look.pressureRange;
  return Math.max(1.25, (look.diameter / 2) * factor);
}

const GRAIN_SIZE = 256;

/** Tileable value noise from a fixed seed: the same stroke always gets the same grain. */
function noise(cells: number, seed: number): (x: number, y: number) => number {
  const at = (cx: number, cy: number) => {
    let h = Math.imul((cy % cells) * cells + (cx % cells) + seed * 7919, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca77);
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
  };
  return (x, y) => {
    const fx = (x / GRAIN_SIZE) * cells;
    const fy = (y / GRAIN_SIZE) * cells;
    const cx = Math.floor(fx);
    const cy = Math.floor(fy);
    const tx = fx - cx;
    const ty = fy - cy;
    const top = at(cx, cy) + (at(cx + 1, cy) - at(cx, cy)) * tx;
    const bottom = at(cx, cy + 1) + (at(cx + 1, cy + 1) - at(cx, cy + 1)) * tx;
    return top + (bottom - top) * ty;
  };
}

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

const grainTiles = new Map<GrainId, HTMLCanvasElement>();

function grainTile(id: GrainId): HTMLCanvasElement {
  const cached = grainTiles.get(id);
  if (cached) return cached;
  const ctx = createLayer(GRAIN_SIZE, GRAIN_SIZE);
  const image = ctx.createImageData(GRAIN_SIZE, GRAIN_SIZE);
  const fine = noise(128, 1);
  const medium = noise(64, 2);
  const coarse = noise(20, 3);
  for (let y = 0; y < GRAIN_SIZE; y++) {
    for (let x = 0; x < GRAIN_SIZE; x++) {
      const alpha =
        id === "crayon"
          ? 0.22 + 0.78 * smoothstep(0.27, 0.5, fine(x, y) * 0.5 + medium(x, y) * 0.35 + coarse(x, y) * 0.15)
          : 0.6 + 0.4 * smoothstep(0.2, 0.6, fine(x, y));
      image.data[(y * GRAIN_SIZE + x) * 4 + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(image, 0, 0);
  grainTiles.set(id, ctx.canvas);
  return ctx.canvas;
}

/** Draws connected samples as one opaque shape and returns the touched area. */
export function drawSamples(ctx: Ctx, samples: readonly Sample[], color: RGB): Rect | null {
  if (samples.length === 0) return null;
  const { canvas } = ctx;
  ctx.fillStyle = css(color);
  ctx.beginPath();
  let bounds: Rect | null = null;
  samples.forEach((sample, i) => {
    const { x, y, r } = sample;
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.closePath();
    bounds = union(bounds, { x0: x - r - 1, y0: y - r - 1, x1: x + r + 1, y1: y + r + 1 });
    if (i === 0) return;
    const from = samples[i - 1];
    const length = Math.hypot(x - from.x, y - from.y);
    if (length < 0.01) return;
    // Wound like the circles, so that the non-zero rule never cuts holes.
    const nx = -(y - from.y) / length;
    const ny = (x - from.x) / length;
    ctx.moveTo(from.x - nx * from.r, from.y - ny * from.r);
    ctx.lineTo(x - nx * r, y - ny * r);
    ctx.lineTo(x + nx * r, y + ny * r);
    ctx.lineTo(from.x + nx * from.r, from.y + ny * from.r);
    ctx.closePath();
  });
  ctx.fill("nonzero");
  return clip(bounds, canvas.width, canvas.height);
}

/** Multiplies what is inside `area` by the grain, which is anchored to the paper. */
export function applyGrain(ctx: Ctx, grain: GrainId, area: Rect): void {
  const pattern = ctx.createPattern(grainTile(grain), "repeat");
  if (!pattern) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0);
  ctx.clip();
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = pattern;
  ctx.fillRect(area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0);
  ctx.restore();
}
