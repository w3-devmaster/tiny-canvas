import type { Page } from "@playwright/test";
import { choose, expect, exportPng, fingerprint, openApp, openTemplate, pixel, pngDifference, stroke, tap, test, WHITE } from "./helpers";

/** Fractions of the frame around the paper, which stays put while the paper moves. */
async function finger(page: Page, type: string, id: number, fx: number, fy: number, isPrimary = false) {
  await page.evaluate(([type, id, fx, fy, isPrimary]) => {
    const board = document.querySelector("[data-testid=artboard]")!;
    const r = board.parentElement!.getBoundingClientRect();
    board.dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: id, pointerType: "touch", isPrimary, pressure: 0.5,
      clientX: r.left + fx * r.width, clientY: r.top + fy * r.height,
      button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1,
    }));
  }, [type, id, fx, fy, isPrimary] as const);
}
const frames = (page: Page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scale = (page: Page) => page.getByTestId("artboard").evaluate((b) => b.getBoundingClientRect().width / b.parentElement!.getBoundingClientRect().width);
const left = (page: Page) => page.getByTestId("artboard").evaluate((b) => b.getBoundingClientRect().left);

async function pinch(page: Page) {
  await finger(page, "pointerdown", 31, 0.45, 0.5, true);
  await finger(page, "pointerdown", 32, 0.55, 0.5);
  for (let i = 1; i <= 6; i++) {
    await finger(page, "pointermove", 31, 0.45 - i * 0.03, 0.5, true);
    await finger(page, "pointermove", 32, 0.55 + i * 0.03, 0.5);
    await frames(page);
  }
}
async function release(page: Page) {
  await finger(page, "pointerup", 32, 0.73, 0.5);
  await finger(page, "pointermove", 31, 0.4, 0.8, true); // the last finger must not draw
  await finger(page, "pointerup", 31, 0.4, 0.8, true);
}

for (const tool of ["fill", "crayon", "eraser", "sticker"]) {
  test(`pinching with ${tool} zooms and leaves no mark`, async ({ page }) => {
    await openApp(page);
    await choose(page, "marker", "e0323c");
    await stroke(page, [[300, 600], [1300, 600]]);
    await choose(page, tool);
    const before = await fingerprint(page);
    await pinch(page);
    await release(page);
    expect(await scale(page)).toBeGreaterThan(1.8);
    expect(await fingerprint(page)).toBe(before);
    await page.getByTestId("zoom").click();
    expect(await scale(page)).toBeCloseTo(1);
    await expect(page.getByTestId("zoom-hand")).toBeHidden();
  });
}

test("a second finger does not undo a stroke in progress", async ({ page }) => {
  await openApp(page);
  await choose(page, "marker", "e0323c");
  await finger(page, "pointerdown", 31, 0.2, 0.5, true);
  await finger(page, "pointermove", 31, 0.5, 0.5, true);
  await page.waitForTimeout(350);
  await finger(page, "pointerdown", 32, 0.8, 0.8);
  await finger(page, "pointermove", 32, 0.9, 0.9);
  await finger(page, "pointermove", 31, 0.7, 0.5, true);
  await finger(page, "pointerup", 32, 0.9, 0.9);
  await finger(page, "pointerup", 31, 0.7, 0.5, true);
  expect(await scale(page)).toBeCloseTo(1);
  expect(await pixel(page, 960, 600)).not.toEqual(WHITE);
});

test("drawing lands under the pointer while zoomed; the export is the whole picture", async ({ page }) => {
  await openApp(page);
  await openTemplate(page, "animals-cat");
  await page.getByTestId("zoom").click();
  await page.getByTestId("zoom-in").click();
  expect(await scale(page)).toBeCloseTo(3);
  await choose(page, "marker", "2a5fd8");
  await stroke(page, [[700, 620], [900, 620]]);
  expect(await pixel(page, 800, 620)).not.toEqual(WHITE);
  const zoomed = await fingerprint(page);
  await page.setViewportSize({ width: 768, height: 1024 });
  expect(await scale(page)).toBeCloseTo(3);
  await tap(page, 800, 560);
  expect(await fingerprint(page)).not.toBe(zoomed);
  await page.getByTestId("undo").click();
  expect(await fingerprint(page)).toBe(zoomed);
  const { png } = await exportPng(page);
  const diff = await pngDifference(page, png);
  expect(diff.size).toBe("1600x1200");
  expect(diff.max).toBeLessThanOrEqual(2); // WebKit rounds blending differently between canvases
  await openTemplate(page, "animals-dog");
  expect(await scale(page)).toBeCloseTo(1); // every picture starts whole
});

test("the hand moves the paper without drawing; choosing a tool draws again; the wheel works", async ({ page, browserName }) => {
  await openApp(page);
  await page.getByTestId("zoom").click();
  await page.getByTestId("zoom-hand").click();
  const blank = await fingerprint(page);
  const start = await left(page);
  await stroke(page, [[900, 600], [700, 600]]);
  await frames(page);
  expect(await left(page)).toBeLessThan(start - 50);
  expect(await fingerprint(page)).toBe(blank);
  await choose(page, "marker", "1f1f29");
  await expect(page.getByTestId("zoom-hand")).toHaveAttribute("aria-pressed", "false");
  await tap(page, 900, 600);
  expect(await fingerprint(page)).not.toBe(blank);
  if (browserName === "chromium") {
    const moved = await left(page);
    await page.mouse.wheel(-60, 0);
    await expect.poll(() => left(page)).toBeGreaterThan(moved + 40);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, 500);
    await page.mouse.wheel(0, 500);
    await page.keyboard.up("Control");
    await expect.poll(() => scale(page)).toBeCloseTo(1);
  }
});
