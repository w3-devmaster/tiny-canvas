import { choose, expect, exportPng, fingerprint, openApp, openTemplate, pngDifference, pngFingerprint, projectId, ready, stored, stroke, tap, test } from "./helpers";

test("a drawing survives refresh pixel for pixel, on every kind of page", async ({ page }) => {
  await openApp(page);
  await choose(page, "crayon", "fb8b24");
  await stroke(page, [[200, 200], [900, 700], [1400, 300]]);
  await stored(page);
  const art = await fingerprint(page);
  await page.reload();
  await ready(page);
  expect(await fingerprint(page)).toBe(art);

  await openTemplate(page, "animals-cat");
  await choose(page, "fill", "ffe14a");
  await tap(page, 800, 600);
  await choose(page, "brush", "7b3fbf");
  await stroke(page, [[200, 200], [900, 700]]);
  await stored(page);
  const colored = await fingerprint(page);
  await page.reload();
  await ready(page);
  expect(await fingerprint(page)).toBe(colored);
});

test("switching right after drawing never mixes drawings", async ({ page }) => {
  await openApp(page);
  await stroke(page, [[200, 200], [900, 700]]);
  const first = { id: await projectId(page), art: await fingerprint(page) };
  await page.getByTestId("new").click(); // no waiting for the debounce
  await page.getByTestId("paper-portrait").click();
  await expect.poll(() => projectId(page)).not.toBe(first.id);
  await ready(page);
  await choose(page, "marker", "3fae49");
  await tap(page, 600, 800, 1200, 1600);
  const second = { id: await projectId(page), art: await fingerprint(page) };
  expect(second.art).toMatch(/^1200x1600:/);
  for (const p of [first, second, first]) {
    await page.getByTestId("open-gallery").click();
    await page.locator(`[data-project-id="${p.id}"] button.card`).click();
    await expect.poll(() => projectId(page)).toBe(p.id);
    await ready(page);
    expect(await fingerprint(page)).toBe(p.art);
  }
});

test("rename, duplicate and delete", async ({ page }) => {
  await openApp(page);
  await stroke(page, [[200, 200], [900, 700]]);
  const id = await projectId(page);
  const art = await fingerprint(page);
  await page.getByTestId("open-gallery").click();
  await expect(page.getByTestId("art-card")).toHaveCount(1);
  await page.getByTestId("art-rename").click();
  await page.locator("input[name=name]").fill("บ้านของหนู");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("art-name")).toHaveText("บ้านของหนู");
  await page.getByTestId("art-duplicate").click();
  await expect(page.getByTestId("art-card")).toHaveCount(2);
  const original = page.locator(`li[data-project-id="${id}"]`);
  await original.getByTestId("art-remove").click();
  await page.keyboard.press("Escape"); // changed my mind
  await expect(page.getByTestId("art-card")).toHaveCount(2);
  await original.getByTestId("art-remove").click();
  await page.getByTestId("remove-dialog").getByTestId("confirm").click();
  await expect(page.getByTestId("art-card")).toHaveCount(1);
  await expect(page.getByTestId("art-name")).toHaveText("บ้านของหนู (สำเนา)");
  await page.getByTestId("art-card").locator("button.card").click();
  await expect.poll(() => fingerprint(page)).toBe(art);
  await stroke(page, [[200, 900], [900, 900]]);
  await stored(page);
  await page.reload();
  await ready(page);
  await page.getByTestId("open-gallery").click();
  await expect(page.getByTestId("art-card")).toHaveCount(1); // the deleted one stays deleted
});

test("exports the whole artboard as PNG at native size", async ({ page }) => {
  await openApp(page);
  await openTemplate(page, "vehicles-car");
  await choose(page, "brush", "e0323c");
  await stroke(page, [[5, 5], [1595, 1195]]);
  const { png, name } = await exportPng(page);
  expect(name).toMatch(/\.png$/);
  const diff = await pngDifference(page, png);
  expect(diff.size).toBe("1600x1200");
  expect(diff.max).toBeLessThanOrEqual(2); // WebKit rounds blending differently between canvases
});

test("without storage the drawing stays usable and can be exported; leaving asks first", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true }));
  await openApp(page);
  await stroke(page, [[200, 200], [900, 700]]);
  await expect(page.getByTestId("save-error")).toBeVisible();
  const art = await fingerprint(page);
  const { png } = await exportPng(page);
  expect(await pngFingerprint(page, png)).toBe(art);
  const id = await projectId(page);
  await page.getByTestId("new").click();
  await page.getByTestId("paper-square").click();
  await expect(page.getByTestId("unsaved-dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await ready(page);
  expect(await projectId(page)).toBe(id);
  expect(await fingerprint(page)).toBe(art);
  await page.getByTestId("new").click();
  await page.getByTestId("paper-square").click();
  await page.getByTestId("unsaved-dialog").getByTestId("confirm").click();
  await expect.poll(() => fingerprint(page)).toMatch(/^1400x1400:/);
});
