// pnpm art:add   Checks every SVG in my-art/ and puts the good ones in the picker ("More pictures").
// Writes public/art/mine-*.svg|webp and src/content/mine.ts; problem spots are circled in my-art/_check/<name>.png.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { BOARDS } from './boards.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
/** A break has at least ROOMY free pixels on both sides, within NEAR px of where the thickness of the line ends. */
const NEAR = 25, ROOMY = 550;
const MARGIN = 30, SCALE = 1.5, MAX_BYTES = 3e6;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const kid = (msg) => Object.assign(new Error(msg), { friendly: true });

/** "แมวน้อย (Little cat).svg" -> both names. The file name also decides the id, so editing the picture keeps old drawings working. */
export function describe(file) {
  const base = file.replace(/\.svg$/i, '').normalize('NFC').replace(/[_\s]+/g, ' ').trim();
  const two = base.match(/^(.+?)\s*\(([^()]+)\)$/);
  return { id: `mine-${sha(base).slice(0, 10)}`, name: two ? { th: two[1], en: two[2].trim() } : { th: base, en: base } };
}

/** Any SVG -> a standalone page of a board size: white paper, the picture centred. Throws a friendly error if it can't be used. */
export function normalise(source) {
  let s = source.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '');
  const entities = Object.fromEntries([...s.matchAll(/<!ENTITY\s+([\w.-]+)\s+"([^"]*)"\s*>/g)].map((m) => [m[1], m[2]]));
  s = s.replace(/<!DOCTYPE[^[>]*(\[[\s\S]*?\]\s*)?>/i, '').replace(/<\?[\s\S]*?\?>/g, '').replace(/&([\w.-]+);/g, (all, n) => entities[n] ?? all).trim();
  // Editors leave file paths and author names in here; the site is public.
  s = s.replace(/<metadata\b[\s\S]*?(<\/metadata>|\/>)/gi, '').replace(/<sodipodi:namedview\b[^>]*?(\/>|>[\s\S]*?<\/sodipodi:namedview>)/gi, '').replace(/\s(?:inkscape|sodipodi):[\w-]+=("[^"]*"|'[^']*')/g, '');
  if (!/^<svg[\s>]/i.test(s)) throw kid('ไม่ใช่ไฟล์ SVG ที่อ่านได้');
  if (/<(script|foreignObject|iframe|audio|video)\b|\son\w+\s*=/i.test(s)) throw kid('มีโค้ดหรือเนื้อหาฝังอยู่ในไฟล์ ให้ส่งออกเป็น SVG แบบภาพล้วน');
  const links = [...s.matchAll(/\bhref\s*=\s*["']\s*([^"']*)/gi), ...s.matchAll(/url\(\s*["']?([^"')]*)/gi)].map((m) => m[1]);
  if (links.some((l) => !/^(#|data:image\/(png|jpe?g|gif|webp);)/i.test(l)) || /@import/i.test(s)) throw kid('อ้างถึงไฟล์ภายนอก ให้ฝังทุกอย่างไว้ใน SVG เดียว');
  if (/<text\b/i.test(s)) throw kid('มีตัวอักษรที่ยังเป็นฟอนต์ ให้แปลงเป็นเส้นก่อน (Create Outlines / Object to Path)');
  const tag = s.match(/^<svg(?:"[^"]*"|'[^']*'|[^>"'])*>/i)[0];
  const attr = (n) => tag.match(new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`))?.[1];
  const size = (n) => (/^\s*[\d.]+\s*(px)?\s*$/.test(attr(n) ?? '') ? parseFloat(attr(n)) : NaN);
  const box = attr('viewBox')?.trim().split(/[\s,]+/).map(Number) ?? [0, 0, size('width'), size('height')];
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0) throw kid('ไม่มีขนาดภาพ (viewBox) ให้ส่งออกใหม่โดยเปิดตัวเลือก viewBox');
  const ratio = box[2] / box[3];
  const orientation = Object.keys(BOARDS).reduce((a, b) => (Math.abs(Math.log(BOARDS[b][0] / BOARDS[b][1] / ratio)) < Math.abs(Math.log(BOARDS[a][0] / BOARDS[a][1] / ratio)) ? b : a));
  const [W, H] = BOARDS[orientation];
  const inner = tag.replace(/\s(?:x|y|width|height|viewBox|preserveAspectRatio)\s*=\s*("[^"]*"|'[^']*')/g, '')
    .replace(/(\sstyle\s*=\s*)("[^"]*"|'[^']*')/, (_, a, v) => a + v.replace(/(^["']|;)\s*(?:width|height|enable-background|background(?:-color)?)\s*:[^;"']*/g, '$1'))
    .replace(/^<svg/i, `<svg x="${MARGIN}" y="${MARGIN}" width="${W - 2 * MARGIN}" height="${H - 2 * MARGIN}" viewBox="${box.join(' ')}" preserveAspectRatio="xMidYMid meet"`);
  const body = /\/>$/.test(tag) ? inner : inner + s.slice(tag.length);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>`;
  if (Buffer.byteLength(svg) > MAX_BYTES) throw kid(`ไฟล์ใหญ่เกินไป (${(Buffer.byteLength(svg) / 1e6).toFixed(1)} MB) ต้องไม่เกิน ${MAX_BYTES / 1e6} MB`);
  return { svg, orientation, bitmap: /<image\b/i.test(s) };
}

/** Labels 4-connected areas where `open(i)`; returns labels (1-based) and sizes. */
function label(W, H, open) {
  const lab = new Int32Array(W * H), stack = new Int32Array(W * H), sizes = [0];
  for (let i = 0; i < W * H; i++) {
    if (lab[i] || !open(i)) continue;
    const id = sizes.length; let sp = 0, n = 0;
    const go = (q) => { if (!lab[q] && open(q)) { lab[q] = id; stack[sp++] = q; } };
    go(i);
    while (sp) { const p = stack[--sp], x = p % W; n++; if (x) go(p - 1); if (x < W - 1) go(p + 1); if (p >= W) go(p - W); if (p < W * (H - 1)) go(p + W); }
    sizes.push(n);
  }
  return { lab, sizes };
}

/** What the paint bucket will see: closed areas, and narrow openings through which colour would run out. */
export async function inspect({ svg, orientation }) {
  const [W, H] = BOARDS[orientation].map((n) => n * SCALE), N = W * H;
  const px = await sharp(Buffer.from(svg), { unlimited: true }).resize(W, H).flatten({ background: '#fff' }).greyscale().raw().toBuffer();
  let ink = 0, seen = 0;
  for (const v of px) { if (v <= 127) ink++; if (v < 245) seen++; }
  const { lab, sizes } = label(W, H, (i) => px[i] > 127);
  const regions = sizes.filter((n) => n >= 200).length;
  const stats = { regions, largest: Math.max(...sizes) / N, ink: ink / N };
  if (seen < N * 0.002) throw kid('ภาพว่างเปล่า หรือเส้นเป็นสีขาว');
  if (ink < seen * 0.25) throw kid('เส้นสีอ่อนหรือบางเกินไป ให้ใช้เส้นสีดำที่หนาขึ้น');
  // Flat grey or coloured areas: pale pixels whose whole neighbourhood is just as pale (line edges never are).
  let flat = 0;
  for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const i = y * W + x, v = px[i]; if (v > 40 && v < 245 && Math.abs(px[i - 3] - v) < 6 && Math.abs(px[i + 3] - v) < 6 && Math.abs(px[i - 3 * W] - v) < 6 && Math.abs(px[i + 3 * W] - v) < 6) flat++; }
  if (flat > N * 0.02) throw kid('มีพื้นสีหรือพื้นเทา ให้เหลือแค่เส้นดำบนพื้นขาว');
  if (ink > N * 0.45) throw kid('สีดำเยอะเกินไป (พื้นหลังดำหรือเปล่า) ต้องเป็นเส้นดำบนพื้นขาว');
  if (regions < 2) throw kid('ไม่มีช่องที่ปิดสนิทเลย เทสีแล้วจะท่วมทั้งภาพ');

  // Gaps: thicken the lines by R. Rooms that were one area and now fall apart are joined by an opening narrower than 2R.
  const R = 5, dist = new Uint8Array(N).fill(255), open = (i) => dist[i] > R;
  for (let i = 0; i < N; i++) { if (px[i] <= 127) dist[i] = 0; else { const x = i % W; dist[i] = Math.min(254, x ? dist[i - 1] + 1 : 255, i >= W ? dist[i - W] + 1 : 255); } }
  for (let i = N - 1; i >= 0; i--) { const x = i % W; dist[i] = Math.min(dist[i], x < W - 1 ? dist[i + 1] + 1 : 255, i < N - W ? dist[i + W] + 1 : 255); }
  const rooms = label(W, H, open), big = N * 0.0006, owner = new Int32Array(N), queue = new Int32Array(N), steps = new Uint16Array(N), gaps = [];
  let head = 0, tail = 0;
  for (let i = 0; i < N; i++) if (rooms.lab[i] && rooms.sizes[rooms.lab[i]] >= big) { owner[i] = rooms.lab[i]; queue[tail++] = i; }
  // A broken line opens wide right behind the opening, on both sides; a shape that merely tapers does not.
  const isBreak = (p, reach, one, other) => {
    if (reach > R + 18) return false;
    const x0 = p % W, y0 = (p / W) | 0; const near = NEAR + reach; let a = 0, b = 0;
    for (let y = Math.max(0, y0 - near); y <= Math.min(H - 1, y0 + near); y++) for (let x = Math.max(0, x0 - near); x <= Math.min(W - 1, x0 + near); x++) {
      if ((x - x0) ** 2 + (y - y0) ** 2 > near * near) continue;
      const l = rooms.lab[y * W + x]; if (l === one) a++; else if (l === other) b++;
    }
    return Math.min(a, b) > ROOMY;
  };
  const joined = new Set();
  while (head < tail) {
    const p = queue[head++], x = p % W;
    for (const q of [x ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p >= W ? p - W : -1, p < N - W ? p + W : -1]) {
      if (q < 0 || px[q] <= 127) continue;
      if (!owner[q]) { owner[q] = owner[p]; steps[q] = steps[p] + 1; queue[tail++] = q; } else if (owner[q] !== owner[p] && isBreak(p, steps[p], owner[p], owner[q])) {
        const key = owner[p] < owner[q] ? `${owner[p]}-${owner[q]}` : `${owner[q]}-${owner[p]}`;
        if (!joined.has(key)) { joined.add(key); gaps.push({ x: x, y: (p / W) | 0, area: Math.min(rooms.sizes[owner[p]], rooms.sizes[owner[q]]) }); }
      }
    }
  }
  gaps.sort((a, b) => b.area - a.area);
  return { ...stats, gaps, px, W, H };
}

async function report(file, { px, W, H, gaps }) {
  const rings = gaps.slice(0, 40).map((g) => `<circle cx="${g.x}" cy="${g.y}" r="34" fill="none" stroke="#e5172f" stroke-width="9"/>`).join('');
  const marked = await sharp(px, { raw: { width: W, height: H, channels: 1 } }).toColourspace('srgb').composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${rings}</svg>`) }]).png().toBuffer();
  await sharp(marked).resize(1600, 1600, { fit: 'inside' }).png().toFile(file);
}

export async function build({ from = path.join(root, 'my-art'), art = path.join(root, 'public/art'), catalogue = path.join(root, 'src/content/mine.ts'), log = console.log } = {}) {
  const checks = path.join(from, '_check'), items = [];
  let failed = 0;
  fs.rmSync(checks, { recursive: true, force: true }); fs.mkdirSync(art, { recursive: true });
  const files = fs.readdirSync(from).filter((f) => /\.svg$/i.test(f) && !f.startsWith('.')).sort((a, b) => a.localeCompare(b, 'th', { numeric: true }));
  for (const file of files) {
    try {
      const { id, name } = describe(file);
      if (items.some((i) => i.id === id)) throw kid('ชื่อซ้ำกับอีกไฟล์');
      const page = normalise(fs.readFileSync(path.join(from, file), 'utf8'));
      const seen = await inspect(page).catch((e) => { throw e.friendly ? e : kid(`เปิดภาพไม่ได้ (${e.message.split('\n')[0]})`); });
      items.push({ id, name, orientation: page.orientation, svg: page.svg });
      log(`✓ ${file}  ${seen.regions} ช่อง${page.bitmap ? '  (ภาพข้างในเป็นพิกเซล ซูมแล้วเส้นจะไม่คม)' : ''}`);
      if (seen.gaps.length) {
        fs.mkdirSync(checks, { recursive: true });
        const out = path.join(checks, file.replace(/\.svg$/i, '.png'));
        await report(out, seen);
        log(`  ⚠ เส้นอาจไม่ปิดสนิท ${seen.gaps.length} จุด สีอาจรั่ว ดูวงแดงใน ${path.relative(root, out)}`);
      }
    } catch (e) {
      if (!e.friendly) throw e;
      failed++; log(`✗ ${file}  ${e.message}`);
    }
  }
  const keep = new Set(items.flatMap((a) => [`${a.id}.svg`, `${a.id}.webp`]));
  for (const f of fs.readdirSync(art)) if (f.startsWith('mine-') && !keep.has(f)) fs.unlinkSync(path.join(art, f));
  for (const a of items) {
    fs.writeFileSync(path.join(art, `${a.id}.svg`), a.svg);
    await sharp(Buffer.from(a.svg), { unlimited: true }).resize(480, 480, { fit: 'inside' }).webp({ quality: 62 }).toFile(path.join(art, `${a.id}.webp`));
  }
  const rows = items.map((a) => `  ${JSON.stringify({ id: a.id, category: 'mine', orientation: a.orientation, name: a.name, version: sha(a.svg).slice(0, 10) })},\n`).join('');
  fs.writeFileSync(catalogue, `import type { MyTemplate } from "./types";\n\n/** Generated from my-art/ by \`pnpm art:add\`. */\nexport const MY_TEMPLATES: readonly MyTemplate[] = [${rows && `\n${rows}`}];\n`);
  log(`\nอยู่ในรายการ ${items.length} ภาพ${failed ? `, ใช้ไม่ได้ ${failed} ไฟล์` : ''}${files.length ? '' : '  (วางไฟล์ .svg ใน my-art/ แล้วรันอีกครั้ง)'}`);
  return { items, failed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exitCode = (await build()).failed ? 1 : 0;
