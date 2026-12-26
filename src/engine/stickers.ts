/** Original sticker artwork, authored in a box from -50 to 50. */
import type { Ctx } from "./canvas";
import { brightness, css, mix, type RGB } from "./color";
import type { Rect } from "./rect";
import type { StickerId } from "./types";

const INK: RGB = [45, 32, 66];
const WHITE: RGB = [255, 255, 255];
const LINE = 5;

export function stickerSize(size: number): number {
  return 80 + size * 3;
}

/** Area a sticker may touch. */
export function stickerBounds(x: number, y: number, size: number): Rect {
  const half = stickerSize(size) * 0.56;
  return { x0: x - half, y0: y - half, x1: x + half, y1: y + half };
}

function starPath(): Path2D {
  // Rounded by curving through every tip and notch.
  const points = Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI) / 5 - Math.PI / 2;
    const radius = i % 2 === 0 ? 48 : 25;
    return [Math.cos(angle) * radius, Math.sin(angle) * radius + 3] as const;
  });
  const path = new Path2D();
  points.forEach(([x, y], i) => {
    const [px, py] = points[(i + 9) % 10];
    const [nx, ny] = points[(i + 1) % 10];
    const cut = i % 2 === 0 ? 0.2 : 0.12;
    const ax = x + (px - x) * cut;
    const ay = y + (py - y) * cut;
    if (i === 0) path.moveTo(ax, ay);
    else path.lineTo(ax, ay);
    path.quadraticCurveTo(x, y, x + (nx - x) * cut, y + (ny - y) * cut);
  });
  path.closePath();
  return path;
}

const HEART = "M0 44C-10 34-46 13-46-15C-46-32-34-42-22-42C-12-42-4-36 0-27C4-36 12-42 22-42C34-42 46-32 46-15C46 13 10 34 0 44Z";
const CLOUD = "M-30 28C-42 28-48 19-48 10C-48 0-40-8-31-8C-31-22-20-31-8-31C3-31 11-25 15-16C27-20 38-11 37 1C44 3 48 9 48 15C48 23 42 28 34 28Z";

export function drawSticker(ctx: Ctx, id: StickerId, x: number, y: number, size: number, color: RGB): void {
  const scale = stickerSize(size) / 100;
  // Dark shades of the chosen colour; on near-black stickers a light line keeps the details visible.
  const line = brightness(color) < 0.2 ? mix(color, WHITE, 0.6) : mix(color, INK, 0.72);
  const shine = css(WHITE, brightness(color) < 0.2 ? 0.3 : 0.5);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = LINE;
  ctx.strokeStyle = css(line);
  ctx.fillStyle = css(color);

  const body = (path: Path2D) => {
    ctx.fill(path);
    ctx.stroke(path);
  };
  const ellipse = (cx: number, cy: number, rx: number, ry: number, angle = 0) => {
    const path = new Path2D();
    path.ellipse(cx, cy, rx, ry, angle, 0, Math.PI * 2);
    return path;
  };
  const glint = (cx: number, cy: number, rx: number, ry: number, angle: number) => {
    ctx.fillStyle = shine;
    ctx.fill(ellipse(cx, cy, rx, ry, angle));
  };

  switch (id) {
    case "heart":
      body(new Path2D(HEART));
      glint(-25, -23, 10, 6, -0.7);
      break;
    case "star":
      body(starPath());
      glint(-6, -17, 7, 4, -1.1);
      break;
    case "circle":
      body(ellipse(0, 0, 45, 45));
      glint(-20, -23, 11, 6.5, -0.75);
      break;
    case "cloud":
      body(new Path2D(CLOUD));
      glint(-14, -19, 9, 4.5, -0.45);
      break;
    case "flower": {
      const petals = Array.from({ length: 6 }, (_, i) => (i * Math.PI) / 3 - Math.PI / 2);
      for (const angle of petals) body(ellipse(Math.cos(angle) * 28, Math.sin(angle) * 28, 19, 15, angle));
      // Cover the petal lines that meet in the middle.
      const yellowish = color[0] > 200 && color[1] > 150 && color[2] < 140;
      ctx.fillStyle = yellowish ? "#ff8a4c" : "#ffd54a";
      body(ellipse(0, 0, 16, 16));
      glint(-5, -6, 4, 2.6, -0.7);
      break;
    }
    case "smiley": {
      body(ellipse(0, 0, 45, 45));
      ctx.fillStyle = css(line);
      ctx.fill(ellipse(-15, -10, 5, 7.5));
      ctx.fill(ellipse(15, -10, 5, 7.5));
      ctx.stroke(new Path2D("M-22 10C-15 28 15 28 22 10"));
      ctx.fillStyle = css(mix(color, [255, 90, 120], 0.45), 0.75);
      ctx.fill(ellipse(-29, 7, 6.5, 4.5));
      ctx.fill(ellipse(29, 7, 6.5, 4.5));
      glint(-20, -30, 9, 4.5, -0.6);
      break;
    }
  }
  ctx.restore();
}
