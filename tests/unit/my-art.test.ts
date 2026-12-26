import { mkdtempSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { build, describe as nameOf, inspect, normalise } from "../../scripts/art/my-art.mjs";

const house = (extra = "", gap = false) => `<?xml version="1.0"?><!-- C:/Users/me --><svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="x" inkscape:export-filename="/Users/me/a.png" width="210mm" height="297mm" viewBox="0 0 300 200" fill="none" stroke="black" stroke-width="2"><metadata>me</metadata><path d="M50 50H150V150H50Z"/><path d="M180 50H280V150H180${gap ? "V53" : "Z"}"/>${extra}</svg>`;

const run = async (files: Record<string, string>) => {
  const from = mkdtempSync(path.join(tmpdir(), "my-art-"));
  const art = path.join(from, "out"), catalogue = path.join(from, "mine.ts"), lines: string[] = [];
  for (const [name, svg] of Object.entries(files)) writeFileSync(path.join(from, name), svg);
  const again = () => build({ from, art, catalogue, log: (l: string) => lines.push(l) });
  return { ...(await again()), again, from, art, lines, catalogue: () => readFileSync(catalogue, "utf8") };
};

describe("pnpm art:add", () => {
  it("names a picture after its file", () => {
    expect(nameOf("แมวน้อย (Little cat).svg").name).toEqual({ th: "แมวน้อย", en: "Little cat" });
    expect(nameOf("My_cat.SVG").name).toEqual({ th: "My cat", en: "My cat" });
    expect(nameOf("น้ำ.svg".normalize("NFD")).id).toBe(nameOf("น้ำ.svg".normalize("NFC")).id);
  });

  it("fits any size on the nearest board and drops private editor data", () => {
    const page = normalise(house());
    expect(page.orientation).toBe("landscape");
    expect(page.svg).toContain('width="2400" height="1800"');
    expect(page.svg).not.toMatch(/Users|metadata|inkscape:/);
  });

  it.each([
    ["a script", house("<script>1</script>")], ["an event handler", house('<g onclick="x"/>')], ["live text", house("<text>a</text>")],
    ["an outside file", house('<image href="https://example.com/a.png"/>')], ["an outside style", house("<style>@import 'x.css';</style>")],
    ["no size", '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H9"/></svg>'], ["not an SVG", "hello"],
  ])("refuses %s", (_what, svg) => {
    expect(() => normalise(svg)).toThrow();
  });

  it.each([
    ["coloured areas", house('<path d="M50 50H150V150H50Z" fill="orange"/>')], ["a black page", house('<path d="M0 0H300V200H0Z" fill="black"/>')],
    ["pale lines", house().replace('"black"', '"#ccc"')], ["an empty page", house().replace('"black"', '"white"')], ["nothing closed", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><path d="M50 50H250" stroke="#000" stroke-width="3"/></svg>'],
  ])("refuses %s", async (_what, svg) => {
    await expect(inspect(normalise(svg))).rejects.toThrow();
  });

  it("finds an opening and says where", async () => {
    expect((await inspect(normalise(house()))).gaps).toEqual([]);
    const { gaps } = await inspect(normalise(house("", true).replace("V53", "V51.4")));
    expect(gaps).toHaveLength(1);
    // (180, 50.7) in the drawing
    expect(gaps[0].x).toBeGreaterThan(45 + 180 * 7.7 - 60);
    expect(gaps[0].x).toBeLessThan(45 + 180 * 7.7 + 60);
  });

  it("adds the good ones, reports the rest, and follows edits and removals", async () => {
    const r = await run({ "บ้าน (House).svg": house(), "bad.svg": "nope", "leak.svg": house("", true).replace("V53", "V51.4") });
    expect([r.items.length, r.failed]).toEqual([2, 1]);
    expect(r.lines.join("\n")).toMatch(/✗ bad\.svg/);
    expect(existsSync(path.join(r.from, "_check", "leak.png"))).toBe(true);
    const { id } = nameOf("บ้าน (House).svg");
    expect(readdirSync(r.art)).toHaveLength(4);
    expect(r.catalogue()).toContain(`"id":"${id}"`);
    const before = r.catalogue();
    writeFileSync(path.join(r.from, "บ้าน (House).svg"), house('<path d="M60 60H80V80H60Z"/>'));
    writeFileSync(path.join(r.from, "leak.svg"), "nope");
    await r.again();
    expect(readdirSync(r.art).sort()).toEqual([`${id}.svg`, `${id}.webp`]);
    expect(r.catalogue()).not.toBe(before);
  });
});
