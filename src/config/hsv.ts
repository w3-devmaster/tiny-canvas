/** Hue 0..360, saturation and value 0..1. */
export interface Hsv { h: number; s: number; v: number }

export function hsvToHex({ h, s, v }: Hsv): string {
  const channel = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `#${channel(5)}${channel(3)}${channel(1)}`;
}

export function hexToHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b);
  const c = v - Math.min(r, g, b);
  const h = c === 0 ? 0 : v === r ? ((g - b) / c + 6) % 6 : v === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return { h: h * 60, s: v === 0 ? 0 : c / v, v };
}

/** From near white through the colour itself towards near black. */
export function shadesOf({ h, s, v }: Hsv): string[] {
  const lighter = [0.15, 0.35, 0.55, 0.78].map((t) => hsvToHex({ h, s: s * t, v: 1 - (1 - v) * t }));
  const darker = [0.82, 0.64, 0.46, 0.28, 0.14].map((t) => hsvToHex({ h, s: Math.min(1, s * (1.1 - t * 0.1)), v: v * t }));
  return [...lighter, hsvToHex({ h, s, v }), ...darker];
}

/** Two swatches per column in the tray: soft and strong tones around the colour wheel, then neutrals and skin tones. */
export const ADULT_PALETTE: readonly string[] = [
  ...Array.from({ length: 18 }, (_, i) => i * 20).flatMap((h) =>
    [[0.22, 1], [0.48, 0.96], [0.78, 0.92], [0.85, 0.68], [0.45, 0.72], [0.8, 0.4]].map(([s, v]) => hsvToHex({ h, s, v }))),
  "#ffffff", "#e8e6e1", "#c4c1bb", "#96938e", "#63615e", "#1f1f29",
  "#fbe3d0", "#f0c3a0", "#d99e73", "#b0744b", "#7d4a2d", "#4a2a1a",
];
