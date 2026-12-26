import type { Page } from "@playwright/test";
import { ADULT_CATEGORIES, ADULT_TEMPLATES, MY_TEMPLATES } from "../../src/content";
import { choose, expect, exportPng, fingerprint, hex, openAdult, openApp, pixel, pngDifference, ready, stored, tap, test } from "./helpers";

const SIZE = { landscape: [2400, 1800], portrait: [1800, 2400], square: [2100, 2100] } as const;
const [first, second] = ADULT_TEMPLATES;

/** Middle of a roomy white area. */
const whiteSpot = (page: Page) => page.evaluate(() => {
  const outline = document.querySelector<HTMLCanvasElement>("[data-layer=outline]")!;
  const { width: w, height: h } = outline;
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true })!; g.drawImage(outline, 0, 0);
  const d = g.getImageData(0, 0, w, h).data, clear = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] < 20;
  let best = { x: 0, y: 0, r: 0 };
  for (let y = 60; y < h - 60; y += 6) for (let x = 60; x < w - 60; x += 6) {
    let r = 0; while (r < 60 && clear(x - r, y) && clear(x + r, y) && clear(x, y - r) && clear(x, y + r) && clear(x - r, y - r) && clear(x + r, y + r)) r += 3;
    if (r > best.r) best = { x, y, r };
  }
  return best;
});
const paintedShare = (page: Page) => page.evaluate(() => {
  const paint = document.querySelector<HTMLCanvasElement>("[data-layer=paint]")!;
  const d = paint.getContext("2d")!.getImageData(0, 0, paint.width, paint.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
  return n / (paint.width * paint.height);
});

for (const category of ADULT_CATEGORIES.filter((c) => ADULT_TEMPLATES.some((t) => t.category === c))) test(`every grown-up ${category} page opens large and fills inside its lines`, async ({ page }) => {
  test.setTimeout(90_000);
  await openApp(page);
  for (const { id, orientation } of ADULT_TEMPLATES.filter((x) => x.category === category)) {
    await openAdult(page, id);
    const [w, h] = SIZE[orientation];
    expect(await page.locator("[data-layer=paint]").evaluate((c: HTMLCanvasElement) => [c.width, c.height]), id).toEqual([w, h]);
    const lines = await fingerprint(page);
    await choose(page, "fill");
    const spot = await whiteSpot(page);
    expect(spot.r, id).toBeGreaterThanOrEqual(9);
    await tap(page, spot.x, spot.y, w, h);
    expect(await pixel(page, spot.x, spot.y), id).not.toEqual([255, 255, 255, 255]);
    expect(await paintedShare(page), `${id} leaked`).toBeLessThan(0.35);
    await page.getByTestId("undo").click();
    expect(await fingerprint(page), id).toBe(lines);
  }
});

test("the switch brings up the detailed pages, is remembered and can be turned off", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("menu").click();
  await expect(page.getByTestId("adult-mode")).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("adult-mode").click();
  for (const { id } of ADULT_TEMPLATES) await expect(page.getByTestId(`template-${id}`)).toBeVisible();
  await expect(page.getByTestId("coloring-picker")).toContainText("AI");
  await page.reload();
  await ready(page);
  await expect(page.getByTestId("open-mixer")).toBeVisible();
  await page.getByTestId("mode-coloring").click();
  await expect(page.getByTestId("picker-adult")).toHaveAttribute("aria-checked", "true");
  await page.getByTestId("picker-adult").click();
  await expect(page.getByTestId("template-animals-cat")).toBeVisible();
  await expect(page.getByTestId(`template-${first.id}`)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("custom-color")).toBeAttached();
});

test("any colour can be mixed, is used exactly and is offered again", async ({ page }) => {
  await openApp(page);
  await openAdult(page, first.id);
  const [w, h] = SIZE[first.orientation];
  await choose(page, "fill");
  const spot = await whiteSpot(page);
  await page.getByTestId("open-mixer").click();
  await page.getByTestId("mix-hex").fill("#4b7f93");
  await page.getByTestId("mix-use").click();
  await tap(page, spot.x, spot.y, w, h);
  expect(await pixel(page, spot.x, spot.y)).toEqual(hex("4b7f93"));
  await page.getByTestId("open-mixer").click();
  const plane = (await page.getByTestId("mix-plane").boundingBox())!;
  await page.mouse.move(plane.x + 20, plane.y + 20);
  await page.mouse.down();
  await page.mouse.move(plane.x + plane.width * 0.7, plane.y + plane.height * 0.4, { steps: 4 });
  await page.mouse.up();
  await page.getByTestId("mix-h").focus();
  await page.keyboard.press("ArrowRight");
  const mixed = await page.getByTestId("mix-hex").inputValue();
  expect(mixed).not.toBe("#4b7f93");
  await page.getByTestId("mix-use").click();
  await expect(page.getByTestId("current-color")).toHaveAttribute("data-color", mixed);
  await tap(page, spot.x, spot.y, w, h);
  expect(await pixel(page, spot.x, spot.y)).toEqual(hex(mixed.slice(1)));
  await stored(page);
  const art = await fingerprint(page);
  await page.reload();
  await ready(page);
  expect(await fingerprint(page)).toBe(art);
  await page.getByTestId("open-mixer").click();
  await expect(page.getByTestId("mix-recent").getByRole("button")).toHaveCount(2);
  await page.getByTestId("mix-recent").getByRole("button", { name: "#4b7f93" }).click();
  await expect(page.getByTestId("mix-hex")).toHaveValue("#4b7f93");
  await page.keyboard.press("Escape");
  const diff = await pngDifference(page, (await exportPng(page)).png);
  expect(diff.size).toBe(`${w}x${h}`);
  expect(diff.max).toBeLessThanOrEqual(2);
});

test("lines are drawn again at screen resolution when zoomed, up to 8x", async ({ page }) => {
  await openApp(page);
  await openAdult(page, first.id);
  await page.getByTestId("zoom").click();
  for (let i = 0; i < 5 && (await page.getByTestId("zoom-in").isEnabled()); i++) await page.getByTestId("zoom-in").click();
  await expect(page.getByTestId("zoom-in")).toBeDisabled();
  expect(await page.getByTestId("artboard").evaluate((b) => b.getBoundingClientRect().width / b.parentElement!.getBoundingClientRect().width)).toBeCloseTo(8);
  const lens = page.locator(".art-host > canvas");
  await expect(lens).toBeVisible();
  await expect(page.locator("[data-layer=outline]")).toBeHidden();
  // Share of half-transparent pixels along the lines, against the same view of the outline layer blown up.
  const soft = await lens.evaluate((c: HTMLCanvasElement) => {
    const measure = (g: CanvasRenderingContext2D) => {
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let mid = 0, ink = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] > 8) ink++; if (d[i] > 8 && d[i] < 247) mid++; }
      return { ink, share: mid / Math.max(1, ink) };
    };
    const outline = document.querySelector<HTMLCanvasElement>("[data-layer=outline]")!;
    const copy = document.createElement("canvas"); copy.width = c.width; copy.height = c.height;
    const g = copy.getContext("2d")!, w = outline.width / 8, h = outline.height / 8;
    g.drawImage(outline, (outline.width - w) / 2, (outline.height - h) / 2, w, h, 0, 0, c.width, c.height);
    return { sharp: measure(c.getContext("2d")!), blown: measure(g) };
  });
  expect(soft.sharp.ink).toBeGreaterThan(500);
  expect(soft.sharp.ink / soft.blown.ink).toBeCloseTo(1, 0); // the same part of the picture
  expect(soft.sharp.share).toBeLessThan(soft.blown.share * 0.7);
});

test("a page opened once works offline", async ({ page, context }) => {
  await openApp(page);
  await page.getByTestId("menu").click();
  await expect(page.getByTestId("offline-ready")).toBeVisible({ timeout: 20_000 });
  await page.keyboard.press("Escape");
  await openAdult(page, first.id);
  await stored(page);
  const art = await fingerprint(page);
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  expect(await fingerprint(page)).toBe(art);
});

test("the mixer and the detailed list have no accessibility violations", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await openApp(page);
  await openAdult(page, second.id);
  await page.getByTestId("open-mixer").click();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  await page.keyboard.press("Escape");
  await page.getByTestId("mode-coloring").click();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
});

test("pictures from my-art open and fill in both modes", async ({ page }) => {
  test.skip(MY_TEMPLATES.length === 0, "my-art/ is empty");
  test.setTimeout(30_000 + MY_TEMPLATES.length * 5_000);
  await openApp(page);
  await page.getByTestId("mode-coloring").click();
  await page.getByTestId("category-mine").click();
  await expect(page.getByTestId(`template-${MY_TEMPLATES[0].id}`)).toBeVisible();
  await page.keyboard.press("Escape");
  for (const { id, orientation } of MY_TEMPLATES) {
    await openAdult(page, id);
    const [w, h] = SIZE[orientation];
    await choose(page, "fill");
    const spot = await whiteSpot(page);
    await tap(page, spot.x, spot.y, w, h);
    expect(await pixel(page, spot.x, spot.y), id).not.toEqual([255, 255, 255, 255]);
  }
});
