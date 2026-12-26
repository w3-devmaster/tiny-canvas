// Draws the original TinyCanvas icons as SVG and rasterises them to public/.
// Usage: node scripts/generate-icons.mjs
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const CREAM = "#FFF1D6";
const INK = "#4A3B52";

/** Artwork on a 512 grid: a smiling crayon that has just drawn a squiggle. */
const art = `
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="M78 330 C96 262 146 262 146 326 C146 392 200 392 206 330 C212 276 252 282 250 322" stroke="#FF6B5E" stroke-width="34"/>
    <path d="M84 424 C150 372 196 474 262 420 S 380 380 432 424" stroke="#3FB8AF" stroke-width="34"/>
  </g>
  <g transform="translate(250 322) rotate(45)">
    <path d="M-20 -62 L-11 -14 Q0 6 11 -14 L20 -62 Z" fill="#FF6B5E" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/>
    <path d="M-54 -104 L-22 -56 H22 L54 -104 Z" fill="#FF8D80" stroke="${INK}" stroke-width="13" stroke-linejoin="round"/>
    <rect x="-54" y="-312" width="108" height="210" rx="18" fill="#FF6B5E" stroke="${INK}" stroke-width="13"/>
    <path d="M-47.500 -276 H47.500 M-47.500 -132 H47.500" stroke="${INK}" stroke-width="10"/>
    <rect x="-47.500" y="-271" width="95" height="134" fill="#FFF8EC"/>
    <g transform="translate(0 -204) rotate(-45)">
      <circle cx="-20" cy="-8" r="8.500" fill="${INK}"/><circle cx="20" cy="-8" r="8.500" fill="${INK}"/>
      <path d="M-15 11 Q0 29 15 11" fill="none" stroke="${INK}" stroke-width="8" stroke-linecap="round"/>
      <circle cx="-33" cy="9" r="7" fill="#FFB3A7"/><circle cx="33" cy="9" r="7" fill="#FFB3A7"/>
    </g>
  </g>`;

/** `radius` rounds the tile; `scale` shrinks the art (maskable icons keep it inside the central 80% circle). */
const icon = ({ radius = 0, scale = 1 }) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="${radius}" fill="${CREAM}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-272 -250)">${art}</g>
</svg>`;

const png = (svg, size) =>
  sharp(Buffer.from(svg), { density: 192 }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();

/** An .ico is a tiny directory that may simply wrap a PNG. */
function ico(image, size) {
  const header = Buffer.alloc(22);
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(1, 4); // one image
  header.writeUInt8(size, 6);
  header.writeUInt8(size, 7);
  header.writeUInt16LE(1, 10); // planes
  header.writeUInt16LE(32, 12); // bits per pixel
  header.writeUInt32LE(image.length, 14);
  header.writeUInt32LE(header.length, 18);
  return Buffer.concat([header, image]);
}

const rounded = icon({ radius: 112, scale: 0.94 });
const square = icon({ scale: 0.9 }); // iOS applies its own corner mask
const maskable = icon({ scale: 0.72 });
const favicon = await png(rounded, 48);

await mkdir(path.join(publicDir, "icons"), { recursive: true });
await Promise.all(
  Object.entries({
    "icons/icon-192.png": await png(rounded, 192),
    "icons/icon-512.png": await png(rounded, 512),
    "icons/maskable-512.png": await png(maskable, 512),
    "icons/apple-touch-icon.png": await png(square, 180),
    "icons/favicon.png": favicon,
    "favicon.ico": ico(favicon, 48),
  }).map(([file, data]) => writeFile(path.join(publicDir, file), data)),
);
console.log("Icons written to public/");
