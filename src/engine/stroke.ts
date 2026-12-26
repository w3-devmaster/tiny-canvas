/**
 * Incremental stroke geometry (pure). Points become a smooth centre line of circles; every frame
 * only the new part is handed out as "settled" plus a short "tail" that is redrawn next time. The
 * work per frame therefore does not depend on how long the stroke already is.
 */

export interface Sample {
  x: number;
  y: number;
  r: number;
  /** Distance along the stroke. */
  s: number;
}

export interface StrokeShape {
  /** Length over which both ends narrow; 0 for blunt strokes. */
  taper: number;
  /** 0..1 random edge wobble. */
  roughness: number;
}

const TAPER_DEPTH = 0.72;

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export class StrokePath {
  /** Samples not yet handed out as settled; the first one repeats the last settled sample. */
  private pending: Sample[] = [];
  private control = { x: 0, y: 0, r: 0 };
  private last = { x: 0, y: 0, r: 0 };

  constructor(private readonly shape: StrokeShape) {}

  add(x: number, y: number, r: number): void {
    if (this.pending.length === 0) {
      this.control = { x, y, r };
      this.last = { x, y, r };
      this.pending.push({ x, y, r, s: 0 });
      return;
    }
    this.last = { x, y, r };
    const { control } = this;
    const distance = Math.hypot(x - control.x, y - control.y);
    if (distance < 1) return;
    // Damp hand jitter in slow movement, follow fast movement exactly.
    const follow = Math.min(1, 0.45 + distance / 24);
    const point = {
      x: control.x + (x - control.x) * follow,
      y: control.y + (y - control.y) * follow,
      r,
    };
    this.curve(this.pending, control, {
      x: (control.x + point.x) / 2,
      y: (control.y + point.y) / 2,
      r: (control.r + point.r) / 2,
    });
    this.control = point;
  }

  /** `settled` never changes any more; `tail` is how the stroke would end right now. */
  advance(): { settled: Sample[]; tail: Sample[] } {
    const { pending } = this;
    if (pending.length === 0) return { settled: [], tail: [] };
    const all = pending.slice();
    const end = pending[pending.length - 1];
    if (end.x !== this.last.x || end.y !== this.last.y) this.curve(all, this.control, this.last);
    const total = all[all.length - 1].s;
    let count = pending.length - 1;
    if (this.shape.taper > 0) {
      count = 0;
      while (count < pending.length - 1 && total - pending[count + 1].s > this.shape.taper) count++;
    }
    const settled = count > 0 ? pending.slice(0, count + 1).map((p) => this.tapered(p, total)) : [];
    this.pending = pending.slice(count);
    return { settled, tail: all.slice(count).map((p) => this.tapered(p, total)) };
  }

  private tapered(sample: Sample, total: number): Sample {
    const { taper } = this.shape;
    if (taper <= 0) return sample;
    // Short strokes narrow less, so that a tap stays a full dot. Settled samples always have
    // total > taper, so what was handed out stays valid.
    const depth = TAPER_DEPTH * Math.min(1, total / taper);
    const start = 1 - Math.min(1, sample.s / taper);
    const end = 1 - Math.min(1, (total - sample.s) / taper);
    const r = sample.r * (1 - depth * start * start) * (1 - depth * end * end);
    return { ...sample, r: Math.max(0.6, r) };
  }

  /** Samples the quadratic curve from the last sample of `out` around `via` to `to`. */
  private curve(out: Sample[], via: { x: number; y: number }, to: { x: number; y: number; r: number }): void {
    const from = out[out.length - 1];
    const length = Math.hypot(via.x - from.x, via.y - from.y) + Math.hypot(to.x - via.x, to.y - via.y);
    const spacing = this.shape.roughness > 0 ? 2.5 : Math.max(1.5, Math.min(to.r * 0.25, 6));
    const steps = Math.max(1, Math.ceil(length / spacing));
    let previous = from;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const u = 1 - t;
      const x = u * u * from.x + 2 * u * t * via.x + t * t * to.x;
      const y = u * u * from.y + 2 * u * t * via.y + t * t * to.y;
      const s = previous.s + Math.hypot(x - previous.x, y - previous.y);
      let r = from.r + (to.r - from.r) * t;
      if (this.shape.roughness > 0) r = to.r * (1 - this.shape.roughness * hash(Math.round(s / 2.5)));
      previous = { x, y, r, s };
      out.push(previous);
    }
  }
}
