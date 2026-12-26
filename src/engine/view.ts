/** Zoom and pan maths. Positions are fractions, so a view survives resizing and rotation. No DOM access. */

/** `x`, `y`: the artboard point (0..1) at the top left of the frame. */
export interface View {
  scale: number;
  x: number;
  y: number;
}

export interface Point {
  x: number;
  y: number;
}

export const WHOLE: View = { scale: 1, x: 0, y: 0 };
export const MAX_ZOOM = 4;
/** Detailed pages have areas too small for a fingertip at 4x. */
export const MAX_DETAIL_ZOOM = 8;

const clamp = (value: number, max: number) => Math.min(Math.max(0, max), Math.max(0, value));

/** Zooms to `scale`, keeping what was under `from` under `to` (both in 0..1 of the frame). The paper always fills the frame. */
export function moveView(view: View, scale: number, from: Point, to: Point = from, max = MAX_ZOOM): View {
  const next = Math.min(max, Math.max(1, scale));
  const room = 1 - 1 / next;
  return {
    scale: next,
    x: clamp(view.x + from.x / view.scale - to.x / next, room),
    y: clamp(view.y + from.y / view.scale - to.y / next, room),
  };
}

/** For an element as big as the frame, with its origin at the top left. */
export function viewTransform({ scale, x, y }: View): string {
  return scale === 1 ? "" : `translate(${-x * scale * 100}%, ${-y * scale * 100}%) scale(${scale})`;
}
