import { expect, test as base, type Page } from "@playwright/test";
import { getExercise, getTemplate } from "../../src/content";

export type RGBA = [number, number, number, number];

/** Every test also asserts: no console errors, no uncaught errors, no third-party requests. */
export const test = base.extend<{ guard: void }>({
  guard: [async ({ page, baseURL }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
    page.on("console", (m) => { if (m.type() === "error" && !m.text().startsWith("Failed to preconnect") /* WebKit while offline */) problems.push(`console: ${m.text()}`); });
    page.on("request", (r) => {
      const url = r.url();
      if (/^https?:/.test(url) && !url.startsWith(baseURL!)) problems.push(`external request: ${url}`);
    });
    await use();
    expect(problems).toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function ready(page: Page) {
  await expect(page.getByTestId("studio")).toHaveAttribute("data-ready", "true");
}
export async function openApp(page: Page) {
  await page.goto("./");
  await ready(page);
}
export async function stored(page: Page) {
  await expect(page.getByTestId("studio")).toHaveAttribute("data-save", "saved");
}
export const projectId = (page: Page) => page.getByTestId("studio").getAttribute("data-project-id");

/** Artboard px -> viewport px. */
export async function at(page: Page, x: number, y: number, w = 1600, h = 1200) {
  const box = (await page.getByTestId("artboard").boundingBox())!;
  return { x: box.x + (x / w) * box.width, y: box.y + (y / h) * box.height };
}
export async function tap(page: Page, x: number, y: number, w?: number, h?: number) {
  const p = await at(page, x, y, w, h);
  await page.mouse.click(p.x, p.y);
}
export async function stroke(page: Page, points: [number, number][], steps = 6) {
  const [first, ...rest] = points;
  let p = await at(page, ...first);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  for (const point of rest) { p = await at(page, ...point); await page.mouse.move(p.x, p.y, { steps }); }
  await page.mouse.up();
}

/** Two independent 32-bit hashes over every pixel. crypto.subtle is missing on plain-HTTP LAN addresses. */
const HASH = `(data) => { const p = new Uint32Array(data.buffer, data.byteOffset, data.byteLength / 4); let a = 2166136261, b = 5381;
  for (let i = 0; i < p.length; i++) { a = Math.imul(a ^ p[i], 16777619); a ^= a >>> 15; b = Math.imul(b, 33) + p[i] | 0; b ^= b >>> 13; }
  return (a >>> 0).toString(16) + '-' + (b >>> 0).toString(16); }`;

const COMPOSITE = `(() => {
  const list = [...document.querySelectorAll('[data-testid=artboard] canvas')];
  const c = document.createElement('canvas'); c.width = list[0].width; c.height = list[0].height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  for (const x of list) if (getComputedStyle(x).display !== 'none' && x.width === c.width) g.drawImage(x, 0, 0);
  return g;
})()`;

export function pixel(page: Page, x: number, y: number): Promise<RGBA> {
  return page.evaluate(`[...${COMPOSITE}.getImageData(${Math.round(x)}, ${Math.round(y)}, 1, 1).data]`) as Promise<RGBA>;
}
/** Hash of what is visible on the artboard at native resolution. */
export function fingerprint(page: Page): Promise<string> {
  return page.evaluate(`(async () => { const g = ${COMPOSITE}; const d = g.getImageData(0, 0, g.canvas.width, g.canvas.height);
    return d.width + 'x' + d.height + ':' + (${HASH})(d.data); })()`) as Promise<string>;
}
/** Same hash for an exported PNG. */
export function pngFingerprint(page: Page, png: Buffer): Promise<string> {
  return page.evaluate(`(async () => {
    const bytes = Uint8Array.from(atob(${JSON.stringify(png.toString("base64"))}), (c) => c.charCodeAt(0));
    const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    return c.width + 'x' + c.height + ':' + (${HASH})(g.getImageData(0, 0, c.width, c.height).data);
  })()`) as Promise<string>;
}
/** Largest per-channel difference between an exported PNG and the visible artboard. */
export function pngDifference(page: Page, png: Buffer): Promise<{ size: string; max: number; count: number }> {
  return page.evaluate(`(async () => {
    const bytes = Uint8Array.from(atob(${JSON.stringify(png.toString("base64"))}), (c) => c.charCodeAt(0));
    const img = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const a = g.getImageData(0, 0, c.width, c.height).data, b = ${COMPOSITE}.getImageData(0, 0, c.width, c.height).data;
    let max = 0, count = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) count++; if (d > max) max = d; }
    return { size: c.width + 'x' + c.height, max, count };
  })()`) as Promise<{ size: string; max: number; count: number }>;
}
export const hex = (c: string): RGBA => [parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16), 255];
export const WHITE: RGBA = [255, 255, 255, 255];

export async function choose(page: Page, tool: string, color?: string) {
  await page.getByTestId(`tool-${tool}`).click();
  if (color) await page.getByTestId(`color-${color}`).click();
}
export async function exportPng(page: Page): Promise<{ png: Buffer; name: string }> {
  await page.getByTestId("export").click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download").click()]);
  const chunks: Buffer[] = [];
  for await (const chunk of await download.createReadStream()) chunks.push(chunk as Buffer);
  await page.getByTestId("export-dialog").getByRole("button", { name: /^(ปิด|Close)$/ }).click();
  return { png: Buffer.concat(chunks), name: download.suggestedFilename() };
}
export async function openTemplate(page: Page, id: string) {
  const coloring = !id.startsWith("trace-");
  await page.getByTestId(coloring ? "mode-coloring" : "mode-trace").click();
  await page.getByTestId(`category-${getTemplate(id)?.category ?? getExercise(id)!.category}`).click();
  const before = await projectId(page);
  await page.getByTestId(`template-${id}`).click();
  await left(page, before);
}
export async function openAdult(page: Page, id: string) {
  await page.getByTestId("mode-coloring").click();
  const toggle = page.getByTestId("picker-adult");
  if ((await toggle.getAttribute("aria-checked")) === "false") await toggle.click();
  // A short list has no categories.
  await expect(page.getByTestId("coloring-picker").locator(".card").first()).toBeVisible();
  const category = page.getByTestId(`category-${id.split("-")[0]}`);
  if (await category.count()) await category.click();
  const before = await projectId(page);
  await page.getByTestId(`template-${id}`).click();
  await left(page, before);
}
/** Waits until another picture is open, answering "keep it" if asked. */
export async function left(page: Page, before: string | null) {
  const keep = page.getByTestId("keep-keep");
  await expect(async () => {
    if (await keep.isVisible()) await keep.click({ timeout: 1000 });
    expect(await projectId(page)).not.toBe(before);
  }).toPass({ intervals: [20, 50, 100] });
  await ready(page);
}
