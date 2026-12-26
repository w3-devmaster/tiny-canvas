import AxeBuilder from "@axe-core/playwright";
import { expect, fingerprint, left, openApp, projectId, ready, stored, stroke, test } from "./helpers";
import type { Page } from "@playwright/test";

const newPaper = async (page: Page) => {
  await page.getByTestId("new").click();
  await page.getByTestId("paper-square").click();
};
const openArt = async (page: Page, id: string | null) => {
  await page.getByTestId("open-gallery").click();
  await page.locator(`[data-project-id="${id}"] button.card`).click();
};
const cards = async (page: Page, count: number) => {
  await page.getByTestId("open-gallery").click();
  await expect(page.getByTestId("art-card")).toHaveCount(count);
  await page.keyboard.press("Escape");
};

test("leaving a painted picture asks; keep drawing, keep and don't keep do what they say", async ({ page }) => {
  await openApp(page);
  await newPaper(page); // nothing painted: no question
  await expect.poll(() => fingerprint(page)).toMatch(/^1400x1400:/);
  await expect(page.getByTestId("keep-dialog")).toBeHidden();
  await ready(page);

  const id = await projectId(page);
  await stroke(page, [[200, 200], [900, 700]]);
  const art = await fingerprint(page);
  await newPaper(page);
  await expect(page.getByTestId("keep-dialog")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
  await page.getByTestId("keep-stay").click();
  await ready(page);
  expect(await projectId(page)).toBe(id);
  expect(await fingerprint(page)).toBe(art);

  await newPaper(page);
  await page.getByTestId("keep-keep").click();
  await left(page, id);
  await stroke(page, [[200, 900], [900, 900]]); // a new picture, thrown away
  const unwanted = await projectId(page);
  await openArt(page, id);
  await page.getByTestId("keep-discard").click();
  await left(page, unwanted);
  expect(await fingerprint(page)).toBe(art);
  await cards(page, 1);

  await stroke(page, [[200, 1100], [900, 1100]]); // changes to an older picture, thrown away
  await stored(page);
  await newPaper(page);
  await page.getByTestId("keep-discard").click();
  await left(page, id);
  await openArt(page, id);
  await expect.poll(() => projectId(page)).toBe(id);
  await ready(page);
  expect(await fingerprint(page)).toBe(art);
  await stroke(page, [[300, 300], [300, 900]]); // and it can still be painted and stored
  await stored(page);
  const more = await fingerprint(page);
  await page.reload();
  await ready(page);
  expect(await fingerprint(page)).toBe(more);
});

test("the choice is remembered in localStorage until switched back on", async ({ page }) => {
  await openApp(page);
  const paintAndLeave = async () => {
    const id = await projectId(page);
    await stroke(page, [[200, 200], [900, 700]]);
    await newPaper(page);
    return id;
  };
  const setting = () => page.evaluate(() => JSON.parse(localStorage.getItem("tiny-canvas:preferences")!).askToKeep);
  let id = await paintAndLeave();
  await page.getByTestId("keep-remember").check();
  await expect(page.getByTestId("keep-discard")).toBeDisabled();
  await page.getByTestId("keep-keep").click();
  await left(page, id);
  expect(await setting()).toBe(false);
  await page.reload();
  await ready(page);
  id = await paintAndLeave();
  await expect.poll(() => projectId(page)).not.toBe(id); // no question
  await ready(page);
  await cards(page, 2);
  await page.getByTestId("menu").click();
  await expect(page.getByTestId("ask-to-keep")).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("ask-to-keep").click();
  await page.keyboard.press("Escape");
  expect(await setting()).toBe(true);
  await paintAndLeave();
  await expect(page.getByTestId("keep-dialog")).toBeVisible();
});

test("the question fits a phone", async ({ page }, info) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await openApp(page);
  await stroke(page, [[200, 200], [900, 700]]);
  await newPaper(page);
  await expect(page.getByTestId("keep-keep")).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath("keep.png") });
});
