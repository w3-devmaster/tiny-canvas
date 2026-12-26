import { at, choose, expect, fingerprint, hex, openApp, pixel, stroke, tap, test, WHITE } from "./helpers";

test("draws immediately after opening; a tap leaves a dot with every drawing tool", async ({ page }) => {
  await openApp(page);
  const blank = await fingerprint(page);
  await stroke(page, [[200, 200], [900, 300]]);
  expect(await fingerprint(page)).not.toBe(blank);
  let x = 300;
  for (const tool of ["pencil", "marker", "crayon", "brush"]) {
    await choose(page, tool, "e0323c");
    await page.getByTestId("size-48").click();
    const before = await fingerprint(page);
    await tap(page, x, 800);
    expect(await fingerprint(page), tool).not.toBe(before);
    x += 300;
  }
});

test("a fast stroke has no gaps", async ({ page }) => {
  await openApp(page);
  await choose(page, "brush", "2a5fd8");
  await page.getByTestId("size-48").click();
  await stroke(page, [[100, 600], [1500, 600]], 2);
  for (let x = 140; x <= 1460; x += 40) expect(await pixel(page, x, 600), `x=${x}`).not.toEqual(WHITE);
});

test("coordinates are right in all corners, before and after rotation", async ({ page }) => {
  await openApp(page);
  await choose(page, "marker", "1f1f29");
  await page.getByTestId("size-24").click();
  const corners: [number, number][] = [[12, 12], [1588, 12], [12, 1188], [1588, 1188]];
  for (const viewport of [{ width: 1024, height: 768 }, { width: 768, height: 1024 }]) {
    const before = await fingerprint(page);
    await page.setViewportSize(viewport);
    expect(await fingerprint(page)).toBe(before);
    for (const [x, y] of corners) {
      await tap(page, x, y);
      expect(await pixel(page, x, y), `${x},${y} @${viewport.width}`).not.toEqual(WHITE);
    }
    expect(await pixel(page, 60, 60)).toEqual(WHITE);
    for (let i = 0; i < 4; i++) await page.getByTestId("undo").click();
    expect(await fingerprint(page)).toBe(before);
  }
});

test("mouse, touch and pen pointers draw; cancel recovers; touch is ignored during a pen stroke", async ({ page }) => {
  await openApp(page);
  await choose(page, "brush", "2a5fd8");
  await page.getByTestId("size-48").click();
  const send = async (type: string, pointerType: string, id: number, x: number, y: number, pressure = 0.5) => {
    const p = await at(page, x, y);
    await page.evaluate(([type, pointerType, id, cx, cy, pressure]) => {
      const el = document.elementFromPoint(cx as number, cy as number)!;
      el.dispatchEvent(new PointerEvent(type as string, {
        bubbles: true, cancelable: true, pointerId: id as number, pointerType: pointerType as string, isPrimary: true,
        clientX: cx as number, clientY: cy as number, pressure: pressure as number,
        button: type === "pointermove" ? -1 : 0, buttons: type === "pointerup" ? 0 : 1,
      }));
    }, [type, pointerType, id, p.x, p.y, pressure] as const);
  };
  let y = 200, id = 50;
  for (const kind of ["mouse", "touch", "pen"]) {
    id++;
    await send("pointerdown", kind, id, 300, y);
    for (let x = 400; x <= 900; x += 100) await send("pointermove", kind, id, x, y, kind === "pen" ? 0.3 + x / 2000 : 0.5);
    await send("pointerup", kind, id, 900, y);
    expect(await pixel(page, 600, y), kind).not.toEqual(WHITE);
    y += 200;
  }
  const before = await fingerprint(page);
  await send("pointerdown", "pen", 70, 300, 900);
  await send("pointermove", "pen", 70, 500, 900, 0.6);
  await send("pointerdown", "touch", 71, 1200, 1000);
  await send("pointermove", "touch", 71, 1400, 1000);
  await send("pointerup", "touch", 71, 1400, 1000);
  await send("pointercancel", "pen", 70, 500, 900);
  await expect.poll(() => fingerprint(page)).toBe(before);
  await stroke(page, [[300, 1000], [900, 1000]]);
  expect(await pixel(page, 600, 1000)).not.toEqual(WHITE);
});

test("undo and redo cover stroke, fill, eraser, sticker and clear", async ({ page }) => {
  await openApp(page);
  const states = [await fingerprint(page)];
  const step = async () => { const f = await fingerprint(page); expect(f).not.toBe(states.at(-1)); states.push(f); };
  await choose(page, "marker", "1f1f29");
  await stroke(page, [[400, 300], [1200, 300], [1200, 900], [400, 900], [400, 300], [500, 300]]); await step();
  await choose(page, "fill", "ffe14a");
  await tap(page, 800, 600); await step();
  expect(await pixel(page, 800, 600)).toEqual(hex("ffe14a"));
  expect(await pixel(page, 100, 100)).toEqual(WHITE);
  await tap(page, 800, 600);
  expect(await fingerprint(page)).toBe(states.at(-1)); // same colour: no-op
  await choose(page, "sticker", "ee4f93");
  await page.getByTestId("sticker-star").click();
  await tap(page, 800, 600); await step();
  await choose(page, "eraser");
  await stroke(page, [[500, 500], [1100, 700]]); await step();
  await page.getByTestId("clear").click();
  await page.getByTestId("clear-dialog").getByTestId("confirm").click(); await step();
  expect(states.at(-1)).toBe(states[0]);
  for (let i = states.length - 2; i >= 0; i--) { await page.getByTestId("undo").click(); expect(await fingerprint(page), `undo ${i}`).toBe(states[i]); }
  await expect(page.getByTestId("undo")).toBeDisabled();
  for (let i = 1; i < states.length; i++) { await page.getByTestId("redo").click(); expect(await fingerprint(page), `redo ${i}`).toBe(states[i]); }
  await page.getByTestId("undo").click();
  await choose(page, "pencil");
  await stroke(page, [[100, 1100], [300, 1100]]);
  await expect(page.getByTestId("redo")).toBeDisabled();
});

test("cancelling clear keeps the drawing", async ({ page }) => {
  await openApp(page);
  await stroke(page, [[200, 200], [900, 300]]);
  const before = await fingerprint(page);
  await page.getByTestId("clear").click();
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("clear-dialog")).toBeHidden();
  expect(await fingerprint(page)).toBe(before);
});
