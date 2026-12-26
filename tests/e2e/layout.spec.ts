import AxeBuilder from "@axe-core/playwright";
import { expect, openApp, ready, stroke, test } from "./helpers";

const SIZES = [[360, 800], [768, 1024], [1024, 768], [1440, 900], [800, 360], [667, 375]] as const;

for (const [width, height] of SIZES) {
  test(`usable at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await openApp(page);
    await stroke(page, [[300, 300], [1200, 800]]);
    const paper = (await page.getByTestId("artboard").boundingBox())!;
    expect(paper.width * paper.height).toBeGreaterThan(width * height * (Math.min(width, height) < 400 ? 0.2 : 0.35));
    expect(paper.width / paper.height).toBeCloseTo(4 / 3, 1);
    const names = ["menu", "open-gallery", "new", "zoom", "undo", "redo", "export", "mode-free-draw", "mode-coloring", "mode-trace",
      "tool-pencil", "tool-marker", "tool-crayon", "tool-brush", "tool-fill", "tool-eraser", "tool-sticker", "size-10", "size-90", "size-slider"];
    for (const name of names) {
      const box = (await page.getByTestId(name).boundingBox())!;
      expect(box, name).not.toBeNull();
      expect.soft(box.x, `${name} left`).toBeGreaterThanOrEqual(-0.5);
      expect.soft(box.y, `${name} top`).toBeGreaterThanOrEqual(-0.5);
      expect.soft(box.x + box.width, `${name} right`).toBeLessThanOrEqual(width + 0.5);
      expect.soft(box.y + box.height, `${name} bottom`).toBeLessThanOrEqual(height + 0.5);
      expect.soft(Math.min(box.width, box.height), `${name} size`).toBeGreaterThanOrEqual(43.5);
      const overlap = Math.min(box.x + box.width, paper.x + paper.width) - Math.max(box.x, paper.x) > 1 && Math.min(box.y + box.height, paper.y + paper.height) - Math.max(box.y, paper.y) > 1;
      expect.soft(overlap, `${name} covers the paper`).toBe(false);
    }
    await page.getByTestId("color-ee4f93").click(); // reachable by scrolling
    await page.screenshot({ path: info.outputPath("main.png") });
    await page.getByTestId("mode-coloring").click();
    await page.screenshot({ path: info.outputPath("coloring.png") });
  });
}

test("no accessibility violations in the workspace and dialogs, in both languages", async ({ page }) => {
  await openApp(page);
  const check = async (where: string) => {
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${where}: ${v.id} ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  };
  await check("workspace");
  await page.getByTestId("zoom").click();
  await check("zoomed");
  await page.getByTestId("zoom").click();
  await page.getByTestId("menu").click();
  await check("menu");
  await page.getByTestId("language").click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("mode-coloring")).toHaveText("Color");
  await page.getByTestId("mode-coloring").click();
  await check("picker");
  await page.keyboard.press("Escape");
  await stroke(page, [[300, 300], [1200, 800]]);
  await page.getByTestId("open-gallery").click();
  await expect(page.getByTestId("art-card")).toHaveCount(1);
  await check("gallery");
  await page.reload();
  await ready(page);
  await expect(page.getByTestId("mode-coloring")).toHaveText("Color"); // remembered
});

test("distraction-free mode hides the bars and comes back", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("fullscreen").click();
  await expect(page.getByTestId("export")).toBeHidden();
  await stroke(page, [[300, 300], [1200, 800]]);
  await page.getByTestId("exit-fullscreen").click();
  await expect(page.getByTestId("export")).toBeVisible();
});
