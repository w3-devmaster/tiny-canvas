import { COLORING_TEMPLATES, TRACE_EXERCISES } from "../../src/content";
import { COLORING_CATEGORIES } from "../../src/content/types";
import { choose, expect, fingerprint, hex, openApp, openTemplate, pixel, stroke, tap, test } from "./helpers";

const batches = <T,>(items: readonly T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

for (const category of COLORING_CATEGORIES) for (const [n, batch] of batches(COLORING_TEMPLATES.filter((x) => x.category === category), 5).entries()) {
  test(`every ${category} template opens, fills inside its lines and refills (${n + 1})`, async ({ page }) => {
    await openApp(page);
    for (const { id } of batch) {
      await openTemplate(page, id);
      const lines = await fingerprint(page);
      await choose(page, "fill", "a8d84e");
      // Largest circle that fits in a closed region: a region that does not reach the page edge.
      const spot = await page.evaluate(() => {
        const list = [...document.querySelectorAll<HTMLCanvasElement>("[data-testid=artboard] canvas")];
        const w = 200, h = 150, c = document.createElement("canvas"); c.width = w; c.height = h;
        const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
        for (const x of list) g.drawImage(x, 0, 0, w, h);
        const d = g.getImageData(0, 0, w, h).data, seen = new Uint8Array(w * h);
        let best: number[] = [];
        for (let s = 0; s < w * h; s++) {
          if (seen[s] || d[s * 4] < 235) continue;
          const q = [s]; seen[s] = 1; let edge = false;
          for (let i = 0; i < q.length; i++) {
            const p = q[i], x = p % w, y = (p / w) | 0;
            if (!x || !y || x === w - 1 || y === h - 1) edge = true;
            for (const n of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (n >= 0 && n < w * h && !seen[n] && d[n * 4] >= 235) { seen[n] = 1; q.push(n); }
          }
          if (!edge && q.length > best.length) best = q;
        }
        const inside = new Set(best); let pick = best[0], score = -1;
        for (const p of best) { let r = 0; while (inside.has(p - r) && inside.has(p + r) && inside.has(p - r * w) && inside.has(p + r * w)) r++; if (r > score) { score = r; pick = p; } }
        return { x: (pick % w) * 8 + 4, y: ((pick / w) | 0) * 8 + 4, cells: best.length };
      });
      expect(spot.cells, id).toBeGreaterThan(100);
      await tap(page, spot.x, spot.y);
      expect(await pixel(page, spot.x, spot.y), id).toEqual(hex("a8d84e"));
      expect(await pixel(page, 6, 6), `${id} leaked`).toEqual([255, 255, 255, 255]);
      await page.getByTestId("color-35a7e8").click();
      await tap(page, spot.x, spot.y);
      expect(await pixel(page, spot.x, spot.y), id).toEqual(hex("35a7e8"));
      // Erasing all over it brings back exactly the untouched line art.
      await page.getByTestId("undo").click();
      await page.getByTestId("undo").click();
      expect(await fingerprint(page), id).toBe(lines);
      await choose(page, "eraser");
      await stroke(page, [[100, 100], [1500, 1100], [1500, 100], [100, 1100]]);
      expect(await fingerprint(page), `${id} outline erased`).toBe(lines);
    }
  });
}

for (const [n, batch] of batches(TRACE_EXERCISES, 14).entries()) test(`every trace exercise opens and can be traced over (${n + 1})`, async ({ page }) => {
  await openApp(page);
  const blank = await fingerprint(page);
  for (const { id } of batch) {
    await openTemplate(page, id);
    const guide = await fingerprint(page);
    expect(guide, id).not.toBe(blank);
    await choose(page, "crayon", "ee4f93");
    await stroke(page, [[300, 600], [1300, 600]], 2);
    expect(await fingerprint(page), id).not.toBe(guide);
  }
});

test("the picker reopens at the category in use", async ({ page }) => {
  await openApp(page);
  await openTemplate(page, "trace-number-2");
  await page.getByTestId("mode-trace").click();
  await expect(page.getByTestId("category-numbers")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByTestId("template-trace-number-2")).toHaveAttribute("aria-current", "true");
});

test("browsing templates without painting does not fill the gallery", async ({ page }) => {
  await openApp(page);
  const [a, b] = COLORING_TEMPLATES;
  await openTemplate(page, a.id);
  await openTemplate(page, b.id);
  await page.getByTestId("open-gallery").click();
  await expect(page.getByTestId("art-card")).toHaveCount(1);
});
