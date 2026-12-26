import { choose, expect, hex, openApp, pixel, stroke, tap, test, WHITE } from "./helpers";

for (const tool of ["pencil", "marker", "crayon", "brush"]) {
  test(`a shape closed with the ${tool} holds a fill`, async ({ page }, info) => {
    await openApp(page);
    const shapes = [[10, 150], [24, 650], [90, 1150]] as const;
    for (const [size, x] of shapes) {
      await choose(page, tool, "1f1f29");
      await page.getByTestId(`size-${size}`).click();
      await stroke(page, [[x, 350], [x + 280, 380], [x + 260, 800], [x + 20, 780], [x, 350], [x + 60, 356]]);
      await choose(page, "fill", "ffe14a");
      await tap(page, x + 140, 600);
      expect.soft(await pixel(page, x + 140, 600), `size ${size}`).toEqual(hex("ffe14a"));
      expect.soft(await pixel(page, 20, 20), `size ${size} leaked`).toEqual(WHITE);
    }
    await page.getByTestId("artboard").screenshot({ path: info.outputPath("fill.png") });
  });
}
