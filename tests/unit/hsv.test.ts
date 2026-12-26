import { describe, expect, it } from "vitest";
import { ADULT_PALETTE, hexToHsv, hsvToHex, shadesOf } from "@/config/hsv";

describe("colour mixing", () => {
  it("round-trips every colour", () => {
    for (let n = 0; n <= 0xffffff; n += 4999) {
      const hex = `#${n.toString(16).padStart(6, "0")}`;
      expect(hsvToHex(hexToHsv(hex))).toBe(hex);
    }
  });
  it("reaches tens of thousands of colours with the sliders alone", () => {
    const seen = new Set<string>();
    for (let h = 0; h < 360; h += 4) for (let s = 0; s <= 1; s += 0.03) for (let v = 0.05; v <= 1; v += 0.03) seen.add(hsvToHex({ h, s, v }));
    expect(seen.size).toBeGreaterThan(50_000);
  });
  it("offers valid, distinct swatches and shades", () => {
    expect(ADULT_PALETTE.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    expect(new Set(ADULT_PALETTE).size).toBe(ADULT_PALETTE.length);
    expect(shadesOf(hexToHsv("#e0323c"))).toHaveLength(10);
    expect(shadesOf(hexToHsv("#e0323c"))[4]).toBe("#e0323c");
  });
});
