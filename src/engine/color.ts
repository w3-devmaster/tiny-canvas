export type RGB = readonly [number, number, number];

export function parseHex(color: string): RGB {
  const match = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(color.trim());
  if (!match) return [0, 0, 0];
  const hex = match[1].length === 3 ? match[1].replace(/./g, "$&$&") : match[1];
  const n = parseInt(hex, 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

export function mix(a: RGB, b: RGB, amount: number): RGB {
  const at = (i: 0 | 1 | 2) => Math.round(a[i] + (b[i] - a[i]) * amount);
  return [at(0), at(1), at(2)];
}

export function css([r, g, b]: RGB, alpha = 1): string {
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Perceived brightness, 0..1. */
export function brightness([r, g, b]: RGB): number {
  return (r * 0.299 + g * 0.587 + b * 0.114) / 255;
}
