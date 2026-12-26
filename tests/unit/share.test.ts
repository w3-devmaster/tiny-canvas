import sharp from "sharp";
import { expect, it } from "vitest";
import { APP } from "@/config/app";
import { COLORING_TEMPLATES } from "@/content";

it("the link preview matches the picture and the content", async () => {
  const { width, height } = await sharp("public/og.png").metadata();
  expect([width, height]).toEqual([1200, 630]);
  expect(APP.url).toMatch(/^https:\/\/.+\/$/);
  expect(APP.share.description).toContain(`${COLORING_TEMPLATES.length} ภาพ`);
});
