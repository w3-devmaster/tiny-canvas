/**
 * The drawing engine: owns its canvases and all pointer handling; nothing here touches React.
 *
 * Layers, bottom to top: paper (white + trace guide), paint, live (stroke in progress), outline.
 * Only `paint` is ever edited. A stroke is composed on `live` exactly as it will look, and
 * committing copies `live` onto `paint`. The eraser works on `paint` directly, with a copy kept so
 * that a cancelled erase can be put back.
 */
import { applyGrain, brushLook, drawSamples, radiusFor } from "./brushes";
import { createLayer, freeCanvas, loadBlob, loadLineArt, toPng, type Ctx } from "./canvas";
import { parseHex, type RGB } from "./color";
import { floodFill } from "./fill";
import { alignToTiles, diffTiles, History, unpack, type Transaction } from "./history";
import { clientToArtboard, judgePointerDown, PressureTracker } from "./input";
import { clip, union, type Rect } from "./rect";
import { drawSticker, stickerBounds } from "./stickers";
import { StrokePath } from "./stroke";
import type { BrushId, CreateDrawingEngine, DrawingEngine, EngineEvents, OpenDocument, ToolSettings } from "./types";

interface Doc {
  width: number;
  height: number;
  paper: Ctx;
  paint: Ctx;
  live: Ctx;
  outline: Ctx | null;
  /** Not displayed: the settled part of the current stroke, opaque. */
  mask: Ctx;
  /** Not displayed: paint as it was before the current erase. */
  backup: Ctx;
  /** Alpha of the outline, the fill boundary. */
  barrier: Uint8Array | null;
}

interface Gesture {
  id: number;
  type: string;
  /** Moves the gesture on; the last call wins until the next frame. */
  move(x: number, y: number, pressure: number, time: number): void;
  render(): void;
  commit(): void;
  cancel(): void;
}

const LAYER_CSS = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;";

function freeDoc(doc: Doc): void {
  for (const ctx of [doc.paper, doc.paint, doc.live, doc.outline, doc.mask, doc.backup]) {
    if (!ctx) continue;
    ctx.canvas.remove();
    freeCanvas(ctx.canvas);
  }
}

async function loadDoc({ width, height, lineArt, paint }: OpenDocument): Promise<Doc> {
  const [art, image] = await Promise.all([
    lineArt ? loadLineArt(lineArt.svg, width, height) : null,
    paint ? loadBlob(paint) : null,
  ]);
  const doc: Doc = {
    width,
    height,
    paper: createLayer(width, height),
    paint: createLayer(width, height, true),
    live: createLayer(width, height),
    outline: lineArt?.kind === "outline" ? createLayer(width, height) : null,
    mask: createLayer(width, height),
    backup: createLayer(width, height, true),
    barrier: null,
  };
  doc.paper.fillStyle = "#ffffff";
  doc.paper.fillRect(0, 0, width, height);
  if (art) (doc.outline ?? doc.paper).drawImage(art, 0, 0, width, height);
  if (image) doc.paint.drawImage(image, 0, 0, width, height);
  if (art && doc.outline) {
    // Read from a scratch copy so that the visible layer can stay on the GPU.
    const scratch = createLayer(width, height, true);
    scratch.drawImage(art, 0, 0, width, height);
    const { data } = scratch.getImageData(0, 0, width, height);
    doc.barrier = new Uint8Array(width * height);
    for (let i = 0; i < doc.barrier.length; i++) doc.barrier[i] = data[i * 4 + 3];
    freeCanvas(scratch.canvas);
  }
  for (const [name, ctx] of Object.entries({ paper: doc.paper, paint: doc.paint, live: doc.live, outline: doc.outline })) {
    if (!ctx) continue;
    ctx.canvas.style.cssText = LAYER_CSS;
    ctx.canvas.dataset.layer = name;
  }
  return doc;
}

class Engine implements DrawingEngine {
  private readonly stack = document.createElement("div");
  private readonly listeners = new AbortController();
  private doc: Doc | null = null;
  private history = new History();
  private tool: ToolSettings = { tool: "marker", color: "#000000", size: 16, sticker: "heart" };
  private gesture: Gesture | null = null;
  private frame = 0;
  private openCalls = 0;
  private opening = false;
  private destroyed = false;
  private lastPenAt = -Infinity;

  constructor(
    host: HTMLElement,
    private readonly events: EngineEvents,
  ) {
    const { stack } = this;
    stack.dataset.testid = "artboard";
    stack.style.cssText =
      "position:relative;width:100%;height:100%;overflow:hidden;touch-action:none;user-select:none;" +
      "-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;";
    host.appendChild(stack);

    const { signal } = this.listeners;
    const options = { signal, passive: false };
    stack.addEventListener("pointerdown", this.onDown, options);
    stack.addEventListener("lostpointercapture", this.onLostCapture, options);
    // On window, so that a stroke goes on outside the artboard even if capture is unavailable.
    window.addEventListener("pointermove", this.onMove, options);
    window.addEventListener("pointerup", this.onUp, options);
    window.addEventListener("pointercancel", this.onCancel, options);
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState === "hidden") this.finishStroke();
      },
      options,
    );
    // iPadOS: Scribble, double-tap zoom, the loupe and page pinch are only stopped by these.
    const block = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };
    for (const type of ["touchstart", "touchmove", "touchend", "gesturestart", "contextmenu", "selectstart", "dragstart", "dblclick"]) {
      stack.addEventListener(type, block, options);
    }
  }

  // Document -------------------------------------------------------------------------------------

  async open(next: OpenDocument): Promise<void> {
    if (this.destroyed) return;
    this.finishStroke();
    const call = ++this.openCalls;
    this.opening = true;
    delete this.stack.dataset.toolReady;
    try {
      const doc = await loadDoc(next);
      if (call !== this.openCalls) {
        freeDoc(doc);
        return;
      }
      if (this.doc) freeDoc(this.doc);
      this.doc = doc;
      this.history = new History();
      for (const ctx of [doc.paper, doc.paint, doc.live, doc.outline]) if (ctx) this.stack.append(ctx.canvas);
    } catch (error) {
      // A newer open() (or destroy) has taken over; its outcome is what matters.
      if (call !== this.openCalls) return;
      throw error;
    } finally {
      if (call === this.openCalls) {
        this.opening = false;
        if (this.doc) this.stack.dataset.toolReady = "true";
      }
    }
    this.notifyHistory();
  }

  setTool(settings: ToolSettings): void {
    this.tool = { ...settings };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.openCalls++;
    this.listeners.abort();
    cancelAnimationFrame(this.frame);
    this.gesture = null;
    if (this.doc) freeDoc(this.doc);
    this.doc = null;
    this.history = new History();
    this.stack.remove();
  }

  // Editing --------------------------------------------------------------------------------------

  undo(): void {
    this.finishStroke();
    this.restore(this.history.undo(), "before");
  }

  redo(): void {
    this.finishStroke();
    this.restore(this.history.redo(), "after");
  }

  clear(): void {
    this.finishStroke();
    const { doc } = this;
    if (doc) this.transact(doc, { x0: 0, y0: 0, x1: doc.width, y1: doc.height }, () => doc.paint.clearRect(0, 0, doc.width, doc.height));
  }

  finishStroke(): void {
    const { gesture } = this;
    if (!gesture) return;
    this.gesture = null;
    this.stopFrame();
    gesture.commit();
  }

  private restore(transaction: Transaction | null, side: "before" | "after"): void {
    const { doc } = this;
    if (!doc || !transaction) return;
    for (const tile of transaction) {
      const data = unpack(tile[side], tile.width * tile.height);
      doc.paint.putImageData(new ImageData(data, tile.width, tile.height), tile.x, tile.y);
    }
    this.notifyHistory();
    this.events.onCommit();
  }

  /** Runs `edit` on the paint layer and records what it changed inside `area`. */
  private transact(doc: Doc, area: Rect | null, edit: () => void, source: Ctx = doc.paint): void {
    const tiles = area && alignToTiles(area, doc.width, doc.height);
    if (!tiles) return;
    const read = (ctx: Ctx) => ctx.getImageData(tiles.x0, tiles.y0, tiles.x1 - tiles.x0, tiles.y1 - tiles.y0).data;
    const before = read(source);
    edit();
    this.record(diffTiles(before, read(doc.paint), tiles));
  }

  private record(transaction: Transaction): void {
    if (!this.history.push(transaction)) return;
    this.notifyHistory();
    this.events.onCommit();
  }

  private notifyHistory(): void {
    this.events.onHistoryChange({ canUndo: this.history.canUndo, canRedo: this.history.canRedo });
  }

  private fill(doc: Doc, x: number, y: number, color: RGB): void {
    const { width, height, paint, barrier } = doc;
    const image = paint.getImageData(0, 0, width, height);
    const before = image.data.slice();
    const area = floodFill({ paint: image.data, width, height, x, y, color, outline: barrier });
    if (!area) {
      this.events.onFillNoop?.();
      return;
    }
    paint.putImageData(image, 0, 0, area.x0, area.y0, area.x1 - area.x0, area.y1 - area.y0);
    this.record(diffTiles(before, image.data, { x0: 0, y0: 0, x1: width, y1: height }));
  }

  // Export ---------------------------------------------------------------------------------------

  exportPaint(): Promise<Blob> {
    return this.export((doc) => this.compose(doc, doc.width, doc.height, [this.committedPaint(doc)]));
  }

  exportComposite(): Promise<Blob> {
    return this.export((doc) => this.compose(doc, doc.width, doc.height, this.visibleLayers(doc)));
  }

  exportThumbnail(maxSide = 320): Promise<Blob> {
    return this.export((doc) => {
      const scale = Math.min(1, maxSide / Math.max(doc.width, doc.height));
      const width = Math.max(1, Math.round(doc.width * scale));
      const height = Math.max(1, Math.round(doc.height * scale));
      return this.compose(doc, width, height, this.visibleLayers(doc));
    });
  }

  private async export(draw: (doc: Doc) => HTMLCanvasElement): Promise<Blob> {
    if (!this.doc) throw new Error("No document is open");
    // Runs before the first await, hence synchronously with the caller.
    return toPng(draw(this.doc));
  }

  private compose(doc: Doc, width: number, height: number, layers: Ctx[]): HTMLCanvasElement {
    const out = createLayer(width, height);
    out.imageSmoothingQuality = "high";
    for (const layer of layers) out.drawImage(layer.canvas, 0, 0, width, height);
    return out.canvas;
  }

  private visibleLayers(doc: Doc): Ctx[] {
    return [doc.paper, this.committedPaint(doc), ...(doc.outline ? [doc.outline] : [])];
  }

  /** Autosave may run during an erase that is later cancelled, so skip unfinished erasing. */
  private committedPaint(doc: Doc): Ctx {
    return this.gesture && this.erasing ? doc.backup : doc.paint;
  }

  // Pointers -------------------------------------------------------------------------------------

  private readonly onDown = (event: PointerEvent): void => {
    const { doc, stack } = this;
    if (!doc || this.opening || event.button !== 0) return;
    event.preventDefault();
    const now = performance.now();
    // The browser never sends two downs without an up; the up got lost, so keep what was drawn.
    if (this.gesture?.id === event.pointerId) this.finishStroke();
    const verdict = judgePointerDown({ id: event.pointerId, type: event.pointerType }, this.gesture, now, this.lastPenAt);
    if (event.pointerType === "pen") this.lastPenAt = now;
    if (verdict === "ignore") return;
    if (verdict === "takeover") this.cancelGesture();

    // Touch defaults are blocked here, so a focused text field must be left explicitly.
    const focused = document.activeElement;
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) focused.blur();
    try {
      stack.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or already released pointer: the window listeners still follow it.
    }
    this.gesture = this.begin(doc, event);
    this.feed(event);
  };

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerType === "pen" && (this.gesture?.type === "pen" || event.target === this.stack)) {
      this.lastPenAt = performance.now();
    }
    if (event.pointerId !== this.gesture?.id) return;
    if (event.pointerType === "mouse" && event.buttons === 0) {
      this.finishStroke();
      return;
    }
    const coalesced = event.getCoalescedEvents?.() ?? [];
    for (const step of coalesced.length > 0 ? coalesced : [event]) this.feed(step);
  };

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerType === "pen") this.lastPenAt = performance.now();
    if (event.pointerId !== this.gesture?.id) return;
    // Pressure is 0 on release and says nothing.
    this.feed(event, 0);
    this.finishStroke();
  };

  private readonly onCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.gesture?.id) this.cancelGesture();
  };

  /** Up and cancel come first; reaching this with a live stroke means they were lost. Keep the art. */
  private readonly onLostCapture = (event: PointerEvent): void => {
    if (event.pointerId === this.gesture?.id) this.finishStroke();
  };

  private feed(event: PointerEvent, pressure = event.pressure): void {
    const { doc, gesture } = this;
    if (!doc || !gesture) return;
    const rect = this.stack.getBoundingClientRect();
    const { x, y } = clientToArtboard(event.clientX, event.clientY, rect, doc.width, doc.height);
    gesture.move(x, y, pressure, event.timeStamp);
    if (!this.frame) {
      this.frame = requestAnimationFrame(() => {
        this.frame = 0;
        this.gesture?.render();
      });
    }
  }

  private cancelGesture(): void {
    const { gesture } = this;
    this.gesture = null;
    this.stopFrame();
    gesture?.cancel();
  }

  private stopFrame(): void {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  // Gestures -------------------------------------------------------------------------------------

  private erasing = false;

  private begin(doc: Doc, { pointerId: id, pointerType: type }: PointerEvent): Gesture {
    const { tool } = this.tool;
    this.erasing = tool === "eraser";
    if (tool === "fill") return { id, type, ...this.fillGesture(doc) };
    if (tool === "sticker") return { id, type, ...this.stickerGesture(doc) };
    return { id, type, ...this.strokeGesture(doc, tool, type) };
  }

  /** Fills where the finger went down, on release, so that a cancelled touch does nothing. */
  private fillGesture(doc: Doc): Omit<Gesture, "id" | "type"> {
    const color = parseHex(this.tool.color);
    let at: { x: number; y: number } | null = null;
    return {
      move: (x, y) => {
        at ??= { x, y };
      },
      render: () => undefined,
      commit: () => {
        if (at) this.fill(doc, at.x, at.y, color);
      },
      cancel: () => undefined,
    };
  }

  /** The sticker follows the finger and sticks on release. */
  private stickerGesture(doc: Doc): Omit<Gesture, "id" | "type"> {
    const { sticker, size } = this.tool;
    const color = parseHex(this.tool.color);
    const { live, paint, width, height } = doc;
    let at = { x: 0, y: 0 };
    live.canvas.style.opacity = "1";
    const wipe = () => live.clearRect(0, 0, width, height);
    return {
      move: (x, y) => {
        // Dragged outside, it stays at the edge rather than disappearing.
        at = { x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)) };
      },
      render: () => {
        wipe();
        drawSticker(live, sticker, at.x, at.y, size, color);
      },
      commit: () => {
        wipe();
        drawSticker(live, sticker, at.x, at.y, size, color);
        this.transact(doc, clip(stickerBounds(at.x, at.y, size), width, height), () => paint.drawImage(live.canvas, 0, 0));
        wipe();
      },
      cancel: wipe,
    };
  }

  private strokeGesture(doc: Doc, tool: BrushId | "eraser", pointerType: string): Omit<Gesture, "id" | "type"> {
    const { live, mask, paint, backup, width, height } = doc;
    const look = brushLook(tool, this.tool.size);
    const color = parseHex(this.tool.color);
    const path = new StrokePath(look);
    const pressures = new PressureTracker(pointerType);
    const erase = tool === "eraser";
    let area: Rect | null = null;
    let tailArea: Rect | null = null;
    let speed = 0;
    let last: { x: number; y: number; time: number } | null = null;

    const clear = (ctx: Ctx, r: Rect | null) => {
      if (r) ctx.clearRect(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);
    };
    const copy = (to: Ctx, from: Ctx, r: Rect) =>
      to.drawImage(from.canvas, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0, r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0);

    if (erase) {
      backup.clearRect(0, 0, width, height);
      backup.drawImage(paint.canvas, 0, 0);
    } else {
      live.canvas.style.opacity = String(look.opacity);
    }

    const render = () => {
      const { settled, tail } = path.advance();
      if (erase) {
        // The tail may be erased for good straight away: it lies under the finger.
        paint.globalCompositeOperation = "destination-out";
        area = union(area, union(drawSamples(paint, settled, color), drawSamples(paint, tail, color)));
        paint.globalCompositeOperation = "source-over";
        return;
      }
      const settledArea = drawSamples(mask, settled, color);
      const stale = union(settledArea, tailArea);
      if (stale) {
        clear(live, stale);
        copy(live, mask, stale);
      }
      tailArea = drawSamples(live, tail, color);
      const dirty = union(stale, tailArea);
      if (dirty && look.grain) {
        // Grain must hit each pixel once, so start over wherever anything was redrawn.
        clear(live, dirty);
        copy(live, mask, dirty);
        drawSamples(live, tail, color);
        applyGrain(live, look.grain, dirty);
      }
      area = union(area, dirty);
    };

    const reset = () => {
      clear(live, area);
      clear(mask, area);
    };

    return {
      move: (x, y, pressure, time) => {
        const trusted = pressures.next(pressure);
        // Without pressure, a repeated position (such as the release) must not change the stroke.
        if (trusted === null && last && last.x === x && last.y === y) return;
        let radius = radiusFor(look, trusted);
        if (tool === "brush" && trusted === null && last) {
          // Without pressure, a quick brush gets a little thinner.
          const moved = Math.hypot(x - last.x, y - last.y);
          speed += (moved / Math.max(4, time - last.time) - speed) * 0.25;
          radius *= 1 - Math.min(0.4, speed * 0.055);
        }
        last = { x, y, time };
        path.add(x, y, radius);
      },
      render,
      commit: () => {
        render();
        if (erase) {
          this.transact(doc, area, () => undefined, backup);
          return;
        }
        this.transact(doc, area, () => {
          if (!area) return;
          paint.globalAlpha = look.opacity;
          copy(paint, live, area);
          paint.globalAlpha = 1;
        });
        reset();
      },
      cancel: () => {
        if (!erase) return reset();
        if (!area) return;
        clear(paint, area);
        copy(paint, backup, area);
      },
    };
  }
}

export const createDrawingEngine: CreateDrawingEngine = (host, events) => new Engine(host, events);
