import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import sharp from "sharp";
import {
  ADULT_CATEGORIES,
  ADULT_TEMPLATES,
  COLORING_CATEGORIES,
  COLORING_TEMPLATES,
  TRACE_CATEGORIES,
  TRACE_EXERCISES,
  getExercise,
  getLineArt,
  getTemplate,
} from "@/content";

const W = 800;
const H = 600;
/** 1500 px at 1600x1200, measured on a half-size raster. */
const MIN_REGION = 1500 / 4;

const render = (svg: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1200" width="${W}" height="${H}">${svg}</svg>`))
    .ensureAlpha()
    .raw()
    .toBuffer();

/** Areas of transparent regions fully enclosed by line art (the page background is excluded). */
async function closedRegions(svg: string): Promise<number[]> {
  const px = await render(svg);
  const seen = new Uint8Array(W * H);
  const areas: number[] = [];
  for (let start = 0; start < W * H; start++) {
    if (seen[start] || px[start * 4 + 3] >= 128) continue;
    const stack = [start];
    seen[start] = 1;
    let area = 0;
    let touchesEdge = false;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % W;
      const y = (p - x) / W;
      area++;
      if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touchesEdge = true;
      for (const [ok, q] of [[x > 0, p - 1], [x < W - 1, p + 1], [y > 0, p - W], [y < H - 1, p + W]] as const) {
        if (ok && !seen[q] && px[q * 4 + 3] < 128) {
          seen[q] = 1;
          stack.push(q);
        }
      }
    }
    if (!touchesEdge) areas.push(area);
  }
  return areas;
}

const all = [...COLORING_TEMPLATES, ...TRACE_EXERCISES];

describe("content catalogue", () => {
  it("has enough templates and exercises", () => {
    expect(COLORING_TEMPLATES.length).toBe(120);
    expect(TRACE_EXERCISES.length).toBe(112);
    for (const c of COLORING_CATEGORIES) {
      expect(COLORING_TEMPLATES.filter((t) => t.category === c).length, c).toBeGreaterThanOrEqual(3);
    }
  });

  it("puts every item in its category", () => {
    for (const t of COLORING_TEMPLATES) expect(t.id.startsWith(`${t.category}-`), t.id).toBe(true);
    for (const c of TRACE_CATEGORIES) expect(TRACE_EXERCISES.filter((e) => e.category === c).length, c).toBeGreaterThanOrEqual(3);
  });

  it("records the provenance of every item in ASSETS.md", () => {
    const manifest = readFileSync("ASSETS.md", "utf8");
    expect(all.filter((t) => !manifest.includes(`\`${t.id}\``)).map((t) => t.id)).toEqual([]);
  });

  it("has unique ids", () => {
    expect(new Set(all.map((t) => t.id)).size).toBe(all.length);
  });

  it("looks items up by id", () => {
    const template = COLORING_TEMPLATES[0];
    const exercise = TRACE_EXERCISES[0];
    expect(getTemplate(template.id)).toBe(template);
    expect(getExercise(exercise.id)).toBe(exercise);
    expect(getLineArt(template.id)).toEqual({ kind: "outline", svg: template.svg });
    expect(getLineArt(exercise.id)).toEqual({ kind: "guide", svg: exercise.svg });
    expect(getLineArt("missing")).toBeUndefined();
  });

  it.each(all.map((t) => [t.id, t] as const))("%s has bilingual names and safe markup", (_id, t) => {
    expect(t.name.th).toMatch(/[\u0E00-\u0E7F]/);
    expect(t.name.en).toMatch(/[A-Za-z]/);
    expect(t.svg).not.toMatch(/<\/?(svg|text|script|style|image|use|mask|clipPath|foreignObject)\b/i);
    expect(t.svg).not.toMatch(/\b(href|url\(|on\w+=)/i);
    expect(t.svg).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe("grown-up pages", () => {
  const file = (id: string) => readFileSync(`public/art/${id}.svg`, "utf8");

  it("are unique, in a known category and listed with exactly their files", () => {
    expect(ADULT_TEMPLATES.length).toBeGreaterThanOrEqual(3);
    for (const t of ADULT_TEMPLATES) {
      expect(ADULT_CATEGORIES, t.id).toContain(t.category);
      expect(t.id.startsWith(`${t.category}-`), t.id).toBe(true);
    }
    expect(new Set([...all, ...ADULT_TEMPLATES].map((t) => t.id)).size).toBe(all.length + ADULT_TEMPLATES.length);
    expect(readdirSync("public/art").filter((f) => !f.startsWith("mine-")).sort()).toEqual(ADULT_TEMPLATES.flatMap((t) => [`${t.id}.svg`, `${t.id}.webp`]).sort());
    const manifest = readFileSync("ASSETS.md", "utf8");
    expect(ADULT_TEMPLATES.filter((t) => !manifest.includes(`\`${t.id}\``))).toEqual([]);
  });

  it.each(ADULT_TEMPLATES.map((t) => [t.id, t] as const))("%s is safe, black on white and really detailed", async (id, t) => {
    expect(t.name.th).toMatch(/[\u0E00-\u0E7F]/);
    expect(t.name.en).toMatch(/[A-Za-z]/);
    const svg = file(id);
    expect(svg).not.toMatch(/<\/?(text|script|style|image|mask|filter|foreignObject)\b|\bon\w+=|opacity|NaN|undefined|Infinity/i);
    expect([...svg.matchAll(/\bhref="([^"]*)"/g)].filter((m) => !m[1].startsWith("#"))).toEqual([]);
    const paints = [...svg.matchAll(/\b(?:fill|stroke)="([^"]+)"/g)].map((m) => m[1]);
    expect(paints.filter((p) => !["none", "#000", "#fff"].includes(p))).toEqual([]);
    expect(svg.length).toBeLessThan(2_200_000);
    const [w, h] = { landscape: [2400, 1800], portrait: [1800, 2400], square: [2100, 2100] }[t.orientation];
    expect(svg).toContain(`width="${w}" height="${h}"`);
    const px = await sharp(Buffer.from(svg), { unlimited: true }).greyscale().raw().toBuffer();
    const seen = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let regions = 0;
    for (let start = 0; start < w * h; start++) {
      if (seen[start] || px[start] <= 127) continue;
      let top = 0;
      let area = 0;
      const visit = (q: number) => { if (!seen[q] && px[q] > 127) { seen[q] = 1; stack[top++] = q; } };
      visit(start);
      while (top) {
        const p = stack[--top];
        area++;
        if (p % w) visit(p - 1);
        if (p % w < w - 1) visit(p + 1);
        if (p >= w) visit(p - w);
        if (p < w * (h - 1)) visit(p + w);
      }
      if (area >= 200) regions++;
    }
    expect(regions).toBeGreaterThanOrEqual(150);
  });
});

describe("colouring line art", () => {
  it.each(COLORING_TEMPLATES.map((t) => [t.id, t] as const))("%s only uses the line colour", (_id, t) => {
    const paints = [...t.svg.matchAll(/\b(?:fill|stroke)\s*[=:]\s*["']?\s*([^"';>\s]+)/gi)].map((m) => m[1].toLowerCase());
    expect(paints.filter((p) => p !== "none" && p !== "#2b2b33")).toEqual([]);
  });

  it.each(COLORING_TEMPLATES.map((t) => [t.id, t] as const))("%s has at least 4 tappable closed regions", async (_id, t) => {
    const regions = await closedRegions(t.svg);
    expect(regions.filter((a) => a > MIN_REGION).length).toBeGreaterThanOrEqual(4);
  });
});
