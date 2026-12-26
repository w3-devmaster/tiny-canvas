// Draws public/og.png, the 1200x630 picture shown when the site is shared (Facebook, LINE, X).
// It uses the app's own coloring pages. Usage: node scripts/generate-og.mjs   (needs Playwright's chromium)
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { ANIMALS } from "../src/content/animals.ts";
import { VEHICLES } from "../src/content/vehicles.ts";

const file = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const W = 1600, H = 1200;

/** Fills the enclosed areas of a page, numbered from the top left; `colors[n]` paints area n. */
async function colored(svg, colors) {
  const px = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${svg}</svg>`)).ensureAlpha().raw().toBuffer();
  const area = new Uint8Array(W * H), out = Buffer.alloc(W * H * 3, 255), open = (p) => !area[p] && px[p * 4 + 3] < 100;
  let count = 0;
  for (let start = 0; start < W * H; start++) {
    if (!open(start)) continue;
    const queue = [start];
    area[start] = 1;
    for (let i = 0; i < queue.length; i++) {
      const p = queue[i], x = p % W;
      for (const n of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (n >= 0 && n < W * H && open(n)) { area[n] = 1; queue.push(n); }
    }
    if (queue.length < 900) continue; // highlights in the eyes
    const color = colors[++count];
    if (color) for (const p of queue) for (let c = 0; c < 3; c++) out[p * 3 + c] = parseInt(color.slice(1 + c * 2, 3 + c * 2), 16);
  }
  // Paint reaches under the soft edge of the lines.
  const paint = await sharp(out, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
  const lines = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) { lines[p * 4] = 43; lines[p * 4 + 1] = 43; lines[p * 4 + 2] = 51; lines[p * 4 + 3] = px[p * 4 + 3]; }
  const png = await sharp(paint).composite([{ input: lines, raw: { width: W, height: H, channels: 4 } }]).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}
const page = (list, id) => list.find((t) => t.id === id).svg;
const GRAY = "#a9bfd6", PINK = "#f9a8c4", RED = "#e0323c", GOLD = "#ffc93c", BLUE = "#35a7e8", NAVY = "#4a5468", LIGHT = "#d9dee6";
const tuktuk = await colored(page(VEHICLES, "vehicles-tuk-tuk"), [, , BLUE, GOLD, , , LIGHT, LIGHT, LIGHT, RED, NAVY, RED, GOLD, BLUE, "#ffe14a", RED, RED, RED, NAVY, NAVY, LIGHT, LIGHT]);
const elephant = await colored(page(ANIMALS, "animals-elephant"), [, , GRAY, GRAY, GRAY, PINK, PINK, RED, GRAY, "#ffe14a", PINK, PINK, GOLD, GRAY, NAVY, "#8fa6bf", "#8fa6bf"]);

const font = async (name) => `url(data:font/woff2;base64,${(await readFile(file(`node_modules/@fontsource/mali/files/mali-${name}-700-normal.woff2`))).toString("base64")})`;
const icon = `data:image/png;base64,${(await readFile(file("public/icons/icon-512.png"))).toString("base64")}`;

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await tab.setContent(`<!doctype html><html lang="th"><style>
@font-face{font-family:Mali;src:${await font("thai")};unicode-range:U+0E00-0E7F}
@font-face{font-family:Mali;src:${await font("latin")};unicode-range:U+0000-00FF}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;font:700 40px/1.35 Mali;color:#2e2a3b;background:#fff1d6}
.wave{position:absolute;inset:0}
.text{position:absolute;left:56px;top:52px;width:520px}
.brand{display:flex;align-items:center;gap:18px;font-size:44px}.brand img{width:92px;border-radius:24px}
h1{font-size:76px;line-height:1.3;margin-top:22px}
p{font-size:35px;margin-top:10px}
.free{display:inline-block;margin-top:26px;padding:8px 30px 10px;border-radius:26px;background:#e0323c;color:#fff;font-size:42px}
.paper{position:absolute;background:#fff;border-radius:22px;box-shadow:0 10px 30px #4a3b5238;overflow:hidden}.paper img{display:block;width:100%}
</style>
<svg class="wave" viewBox="0 0 1200 630"><path d="M0 560C200 500 330 620 560 570S980 520 1200 580V630H0Z" fill="#bfe6dd"/></svg>
<div class="paper" style="width:410px;left:752px;top:26px;transform:rotate(4deg)"><img src="${elephant}"></div>
<div class="paper" style="width:440px;left:548px;top:272px;transform:rotate(-4deg)"><img src="${tuktuk}"></div>
<div class="paper" style="width:170px;height:200px;left:1004px;top:396px;transform:rotate(7deg)"><svg viewBox="0 0 170 200"><text x="85" y="152" text-anchor="middle" font-family="Mali" font-size="170" fill="#d3f0d9" stroke="#3fae49" stroke-width="4" stroke-dasharray="9 7">ก</text></svg></div>
<div class="text"><div class="brand"><img src="${icon}">TinyCanvas</div>
<h1>วาดรูป<br>ระบายสี</h1><p>ฝึกลากเส้น ก–ฮ A–Z 0–9</p><span class="free">เด็ก ๆ เล่นฟรี!</span></div>`);
await tab.evaluate(() => document.fonts.ready);
const shot = await tab.screenshot();
await browser.close();
await sharp(shot).png({ palette: true, quality: 95, compressionLevel: 9 }).toFile(file("public/og.png"));
