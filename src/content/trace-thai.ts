import { guide, type Start } from "./trace-guide";
import type { TraceExercise } from "./types";

// Letters are drawn on a small grid: body top at y 0, baseline at y 100. Paths use only absolute M, L and C
// so that `letter` can scale every x y pair onto the canvas. Each M begins a new pen stroke.

const n = (v: number) => Math.round(v * 10) / 10;

/** Head loop: a full circle that starts and ends on the side facing `from` degrees (0 right, 90 down); turn 1 is clockwise. */
const head = (x: number, y: number, r: number, from: number, turn: 1 | -1) => {
  const at = (deg: number, out = 0) => {
    const a = (deg * Math.PI) / 180;
    return `${n(x + r * (Math.cos(a) - out * Math.sin(a)))} ${n(y + r * (Math.sin(a) + out * Math.cos(a)))}`;
  };
  const k = 0.5523 * turn;
  const arcs = [0, 1, 2, 3].map((i) => {
    const a = from + 90 * turn * i;
    const b = a + 90 * turn;
    return `C${at(a, k)} ${at(b, -k)} ${at(b)}`;
  });
  return `M${at(from)}${arcs.join("")}`;
};

// Parts shared between letters. x is a stem on the left, r the stem on the right.
const topLeftHead = head(23, 14, 14, 0, 1);
/** Top of ก: neck, beak, then arch down to y 38 on the right (at x + 66). */
const beak = (x: number) =>
  `L${x} 50C${x} 41 ${x + 3} 35 ${x + 11} 32L${x - 14} 25C${x - 2} 8 ${x + 12} 0 ${x + 28} 0C${x + 54} 0 ${x + 66} 14 ${x + 66} 38`;
/** Bottom of ม: loop on the left of the stem, across, then up. */
const knot = (x: number, r: number) =>
  `L${x} 88C${x} 97 ${x - 5} 101 ${x - 12} 101C${x - 21} 101 ${x - 26} 94 ${x - 26} 82C${x - 26} 70 ${x - 19} 64 ${x - 8} 64` +
  `C${x + 9} 64 ${r - 32} 73 ${r - 24} 84C${r - 18} 92 ${r - 15} 100 ${r - 9} 100C${r - 2} 100 ${r} 94 ${r} 86L${r} 0`;
/** Bottom of น: up from the baseline, loop at the lower right, then on to the right stem. */
const curl = (x: number, r: number) =>
  `L${x} 100C${x + 6} 84 ${r - 34} 77 ${r - 9} 76C${r + 1} 76 ${r + 6} 81 ${r + 6} 89C${r + 6} 96 ${r} 102 ${r - 7} 102` +
  `C${r - 14} 102 ${r - 20} 96 ${r - 20} 88C${r - 20} 74 ${r} 72 ${r} 54`;
/** Flat base of บ from the stem to the start of the right stem. */
const base = (x: number, r: number) => `L${x} 100L${r - 12} 100C${r - 4} 100 ${r} 96 ${r} 88`;
/** Arch of อ, right to left. */
const archLeft = "L90 34C90 12 78 0 54 0C34 0 20 8 12 20";
const khoTop = `${head(22, 28, 14, 180, 1)}C8 10 20 0 37 0C54 0 62 11 62 24C62 46 40 52 40 74`;
const notchTop = `${head(22, 34, 13, 180, 1)}C9 17 15 5 25 1C30 11 43 11 48 1C58 4 62 14 62 25C62 46 40 52 40 74`;
const choEnd = `${base(40, 90)}L90 34C90 22 83 15 71 15C90 14 101 6 103 -8`;
const roundTop = "C31 76 20 60 20 37C20 12 38 0 60 0C86 0 99 12 99 36";
const notchedTop = "C31 76 20 60 20 37C20 16 28 4 42 0C49 3 52 12 60 12C68 12 71 3 78 0C91 4 99 16 99 36";
const khoKhwai = `${head(60, 42, 14, 180, -1)}C46 58 36 72 32 100${roundTop}L99 100`;
const toTao = `${head(60, 47, 14, 0, 1)}C74 62 50 76 32 100${notchedTop}`;
const loLing = `${head(38, 87, 14, 180, 1)}C22 50 28 33 45 33C64 33 80 58 90 100${archLeft}`;
const doChada = `${head(25, 88, 14, 0, -1)}${beak(39)}L105 154`;
const thoThung = `${head(39, 88, 14, 180, 1)}${beak(25)}`;

const LETTERS: readonly (readonly [th: string, en: string, d: string])[] = [
  ["ก ไก่", "Ko Kai", `M26 100${beak(26)}L92 100`],
  ["ข ไข่", "Kho Khai", `${khoTop}${base(40, 88)}L88 0`],
  ["ฃ ขวด", "Kho Khuat", `${notchTop}${base(40, 88)}L88 0`],
  ["ค ควาย", "Kho Khwai", khoKhwai],
  ["ฅ คน", "Kho Khon", `${head(60, 44, 14, 180, -1)}C46 60 36 74 32 100${notchedTop}L99 100`],
  ["ฆ ระฆัง", "Kho Rakhang", `${head(25, 32, 13, 180, 1)}C12 16 18 5 28 1C33 11 45 11 50 1C60 4 64 14 64 24C64 42 46 44 46 62${knot(46, 99)}`],
  ["ง งู", "Ngo Ngu", `${head(52, 14, 14, 0, 1)}L66 100C52 78 32 56 8 43`],
  ["จ จาน", "Cho Chan", `${head(33, 47, 14, 0, 1)}L51 88C52 96 57 101 65 101C73 101 79 97 80 88L84 30C84 12 72 0 48 0C30 0 17 8 10 20`],
  ["ฉ ฉิ่ง", "Cho Ching", `${head(25, 50, 14, 0, 1)}${curl(39, 93)}L93 32C93 10 78 0 54 0C34 0 20 8 12 20`],
  ["ช ช้าง", "Cho Chang", `${khoTop}${choEnd}`],
  ["ซ โซ่", "So So", `${notchTop}${choEnd}`],
  ["ฌ เฌอ", "Cho Choe", `${thoThung}${knot(91, 135)}`],
  ["ญ หญิง", "Yo Ying", `${thoThung}${base(91, 135)}L135 0${head(94, 125, 8, 180, -1)}C86 139 96 145 110 145C126 145 135 134 135 115`],
  ["ฎ ชฎา", "Do Chada", `${doChada}C94 142 72 130 50 130C36 130 28 135 28 143C28 151 36 156 46 156C60 156 68 145 68 118`],
  ["ฏ ปฏัก", "To Patak", `${doChada}L86 134L68 154C59 140 48 130 36 130C26 130 20 135 20 143C20 151 27 156 36 156C50 156 61 144 61 118`],
  [
    "ฐ ฐาน",
    "Tho Than",
    `${head(34, 59, 14, 0, 1)}L52 88C53 96 58 101 66 101C74 101 80 96 80 88L82 44C82 32 54 25 16 26C18 10 25 0 40 0C54 0 64 8 76 8C84 8 90 5 93 -1` +
      `${head(72, 126, 9, 0, 1)}L81 142C81 147 79 150 74 150L60 150L49 136L39 150C33 138 24 127 13 127C5 127 0 131 0 138C0 145 6 150 13 150C25 150 34 140 34 117`,
  ],
  ["ฑ มณโฑ", "Tho Montho", `${head(24, 32, 13, 180, 1)}C11 16 16 5 26 1C31 11 43 11 48 1C58 4 61 14 61 24C61 44 48 46 48 66L48 100C54 66 78 0 98 0C107 0 111 8 111 20L111 100`],
  ["ฒ ผู้เฒ่า", "Tho Phuthao", `${toTao}${knot(99, 143)}`],
  ["ณ เณร", "No Nen", `${thoThung}${curl(91, 137)}L137 0`],
  ["ด เด็ก", "Do Dek", `${head(60, 42, 14, 0, 1)}C74 58 52 72 32 100${roundTop}L99 100`],
  ["ต เต่า", "To Tao", `${toTao}L99 100`],
  ["ถ ถุง", "Tho Thung", `${thoThung}L91 100`],
  ["ท ทหาร", "Tho Thahan", `${topLeftHead}L37 100C48 62 66 0 84 0C95 0 99 8 99 20L99 100`],
  ["ธ ธง", "Tho Thong", "M26 43L26 100L68 100C79 100 83 95 83 84L83 48C83 34 60 26 17 27C20 10 28 0 42 0C56 0 66 8 78 8C86 8 91 5 94 -1"],
  ["น หนู", "No Nu", `${topLeftHead}${curl(37, 95)}L95 0`],
  ["บ ใบไม้", "Bo Baimai", `${topLeftHead}${base(37, 100)}L100 0`],
  ["ป ปลา", "Po Pla", `${topLeftHead}${base(37, 100)}L100 -38`],
  ["ผ ผึ้ง", "Pho Phueng", `${head(38, 14, 14, 180, -1)}L24 100L58 56L93 100L93 0`],
  ["ฝ ฝา", "Fo Fa", `${head(38, 14, 14, 180, -1)}L24 100L58 56L93 100L93 -38`],
  ["พ พาน", "Pho Phan", `${topLeftHead}L37 100L72 2L107 100L107 0`],
  ["ฟ ฟัน", "Fo Fan", `${topLeftHead}L37 100L72 2L107 100L107 -38`],
  ["ภ สำเภา", "Pho Samphao", `${head(25, 88, 14, 0, -1)}${beak(39)}L105 100`],
  ["ม ม้า", "Mo Ma", `${head(26, 14, 14, 0, 1)}${knot(40, 98)}`],
  ["ย ยักษ์", "Yo Yak", `${head(52, 14, 13, 270, -1)}C32 1 22 11 22 24C22 40 38 48 62 48C42 50 32 58 32 76${base(32, 94)}L94 0`],
  ["ร เรือ", "Ro Ruea", `${head(55, 88, 14, 0, -1)}L69 48C69 32 46 26 11 26C15 10 23 0 36 0C50 0 60 8 70 8C78 8 83 5 86 -1`],
  ["ล ลิง", "Lo Ling", loLing],
  ["ว แหวน", "Wo Waen", `${head(62, 88, 14, 0, -1)}L76 34C76 10 66 0 44 0C26 0 14 8 8 24`],
  ["ศ ศาลา", "So Sala", `${khoKhwai}M93 13C102 10 107 2 108 -12`],
  ["ษ ฤๅษี", "So Ruesi", `${topLeftHead}${base(37, 100)}L100 0${head(69, 50, 12, 90, -1)}C86 62 106 58 117 45`],
  ["ส เสือ", "So Suea", `${loLing}M86 15C95 12 101 3 102 -12`],
  ["ห หีบ", "Ho Hip", `${head(24, 14, 14, 0, 1)}L38 100C46 66 62 34 84 32C98 31 107 24 107 14C107 6 101 0 93 0C85 0 79 6 79 14C79 32 99 26 99 46L99 100`],
  ["ฬ จุฬา", "Lo Chula", `${topLeftHead}L37 100L72 34L107 100L107 -14C107 -28 100 -32 90 -32C80 -32 72 -27 72 -16C72 -6 80 0 90 0C106 0 120 -16 121 -38`],
  ["อ อ่าง", "O Ang", `${head(39, 46, 14, 180, -1)}${base(25, 90)}${archLeft}`],
  ["ฮ นกฮูก", "Ho Nokhuk", `${head(39, 56, 14, 180, -1)}${base(25, 90)}L90 40C90 14 70 0 46 0C28 0 15 5 15 13C15 21 28 26 46 26C72 26 94 14 100 -8`],
];

/** Centres and enlarges a grid path on the canvas, with a start marker for every stroke. */
const letter = (d: string) => {
  const pairs = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  const xs = pairs.map(([x]) => x);
  const ys = pairs.map(([, y]) => y);
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(8.4, 1320 / (right - left), 920 / (bottom - top));
  const px = (x: number) => Math.round(800 + (x - (left + right) / 2) * scale);
  const py = (y: number) => Math.round(600 + (y - (top + bottom) / 2) * scale);
  const path = d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${px(Number(x))} ${py(Number(y))}`);
  // Aim the arrow at a point a little way along the first segment, so on a head loop it follows the loop.
  const starts = [...path.matchAll(/M(\d+) (\d+)(?:L(\d+) (\d+)|C(\d+) (\d+) (\d+) (\d+) (\d+) (\d+))/g)].map((m): Start => {
    const [x, y, lx, ly, ax, ay, bx, by, cx, cy] = m.slice(1).map(Number);
    const curved = m[5] !== undefined;
    const along = (a: number, b: number, c: number) => 0.432 * a + 0.288 * b + 0.064 * c; // Bezier weights at t = 0.4
    const dx = curved ? along(ax - x, bx - x, cx - x) : lx - x;
    const dy = curved ? along(ay - y, by - y, cy - y) : ly - y;
    return [x, y, Math.round((Math.atan2(dy, dx) * 180) / Math.PI)];
  });
  return guide(path, starts);
};

export const THAI_TRACES: readonly TraceExercise[] = LETTERS.map(([th, en, d], i) => ({
  id: `trace-thai-${String(i + 1).padStart(2, "0")}`,
  category: "thai",
  name: { th, en: `${en} (${th[0]})` },
  svg: letter(d),
}));
