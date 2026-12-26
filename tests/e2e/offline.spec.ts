import { choose, expect, exportPng, fingerprint, openApp, openTemplate, pngDifference, ready, stored, stroke, tap, test } from "./helpers";

test("after one online visit everything works offline", async ({ page, context }) => {
  await openApp(page);
  await page.getByTestId("menu").click();
  await expect(page.getByTestId("offline-ready")).toBeVisible();
  await page.keyboard.press("Escape");
  await context.setOffline(true);
  await page.reload();
  await ready(page);
  await stroke(page, [[200, 200], [900, 700]]);
  await openTemplate(page, "space-rocket");
  await choose(page, "fill", "35a7e8");
  await tap(page, 6, 6);
  await stored(page);
  const art = await fingerprint(page);
  await page.reload();
  await ready(page);
  expect(await fingerprint(page)).toBe(art);
  const { png } = await exportPng(page);
  expect((await pngDifference(page, png)).max).toBeLessThanOrEqual(2);
  await page.getByTestId("open-gallery").click();
  await expect(page.getByTestId("art-card")).toHaveCount(2);
});
