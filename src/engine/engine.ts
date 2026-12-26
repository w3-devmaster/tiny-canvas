/**
 * The drawing engine: owns its canvases and all pointer handling; nothing here touches React.
 *
 * Layers, bottom to top: paper (white + trace guide), paint, live (stroke in progress), outline.
 * Only `paint` is ever edited. A stroke is composed on `live` exactly as it will look, and
 * committing copies `live` onto `paint`. The eraser works on `paint` directly, with a copy kept so
 * that a cancelled erase can be put back.
 *
 * Zooming is a CSS transform on the element holding the layers. Pointer positions are measured
 * against that element, so drawing neither knows nor pays for it.
 *
 * Magnified outlines would look soft, so once the view rests the visible part is drawn again from
 * the vector original at screen resolution on `lens`, which then stands in for the outline layer.
 */
import { applyGrain, brushLook, drawSamples, radiusFor } from "./brushes";
import { createLayer, darknessToInk, freeCanvas, loadBlob, loadImage, loadLineArt, toPng, type Ctx } from "./canvas";
import { parseHex, type RGB } from "./color";
import { findAreas } from "./areas";
import { floodFill } from "./fill";
import { alignToTiles, diffTiles, History, unpack, type Transaction } from "./history";
import { clientToArtboard, judgePointerDown, mayBecomePinch, PressureTracker } from "./input";
import { clip, union, type Rect } from "./rect";
import { drawSticker, stickerBounds } from "./stickers";
import { StrokePath } from "./stroke";
import type { BrushId, CreateDrawingEngine, DrawingEngine, EngineEvents, OpenDocument, ToolSettings } from "./types";
import { MAX_DETAIL_ZOOM, MAX_ZOOM, moveView, viewTransform, WHOLE, type Point, type View } from "./view";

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
  /** What a fill may cover in a detailed picture; worked out at the first fill. */
  areas: Int32Array | null;
  /** The outline as vectors. `detailed`: black on opaque white, on a larger artboard. */
  art: { image: HTMLImageElement; detailed: boolean } | null;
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

/** Fingers moving the paper: two for a pinch, one with the hand tool or once the other has lifted. */
interface Navigation {
  /** By pointer id, in viewport px. */
  points: Map<number, Point>;
  /** Where the fingers and the view were when the current movement began. */
  from: { centre: Point; spread: number; view: View };
  /** False until the fingers clearly move: a resting palm must not nudge the paper. */
  moving: boolean;
}

/** Centre and mean distance to it. */
function measure(points: Map<number, Point>): { centre: Point; spread: number } {
  const all = [...points.values()];
  const centre = { x: 0, y: 0 };
  for (const p of all) {
    centre.x += p.x / all.length;
    centre.y += p.y / all.length;
  }
  return { centre, spread: all.reduce((sum, p) => sum + Math.hypot(p.x - centre.x, p.y - centre.y) / all.length, 0) };
}

const NAVIGATION_SLOP_PX = 6;
/** Letting go this close to the whole paper means the whole paper. */
const SNAP_ZOOM = 1.08;

const LENS_DELAY_MS = 140;
/** Keeps the lens within what phones can hold next to the artboard. */
const LENS_MAX_PIXELS = 4_500_000;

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
    !lineArt ? null : "src" in lineArt ? loadImage(lineArt.src) : loadLineArt(lineArt.svg, width, height),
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
    areas: null,
    art: art && lineArt?.kind === "outline" ? { image: art, detailed: "src" in lineArt } : null,
  };
  doc.paper.fillStyle = "#ffffff";
  doc.paper.fillRect(0, 0, width, height);
  if (art && !doc.art?.detailed) (doc.outline ?? doc.paper).drawImage(art, 0, 0, width, height);
  if (image) doc.paint.drawImage(image, 0, 0, width, height);
  if (art && doc.outline) {
    // Read from a scratch copy so that the visible layer can stay on the GPU.
    const scratch = createLayer(width, height, true);
    scratch.drawImage(art, 0, 0, width, height);
    const image = scratch.getImageData(0, 0, width, height);
    const { data } = image;
    if (doc.art?.detailed) {
      darknessToInk(data);
      doc.outline.putImageData(image, 0, 0);
    }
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
  /** Of the current gesture, in viewport px. */
  private origin = { x: 0, y: 0, time: 0, moved: 0, lastX: 0, lastY: 0 };
  private view: View = WHOLE;
  private navigation: Navigation | null = null;
  private navigationFrame = 0;
  private panning = false;
  private readonly lens = document.createElement("canvas");
  private lensTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly resized = new ResizeObserver(() => this.refreshLens());

  constructor(
    private readonly host: HTMLElement,
    private readonly events: EngineEvents,
  ) {
    const { stack } = this;
    stack.dataset.testid = "artboard";
    stack.style.cssText =
      "position:relative;width:100%;height:100%;overflow:hidden;transform-origin:0 0;touch-action:none;user-select:none;" +
      "-webkit-user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;";
    this.lens.style.cssText = LAYER_CSS + "visibility:hidden;";
    host.append(stack, this.lens);
    this.resized.observe(host);

    const { signal } = this.listeners;
    const options = { signal, passive: false };
    stack.addEventListener("pointerdown", this.onDown, options);
    stack.addEventListener("lostpointercapture", this.onLostCapture, options);
    // On window, so that a stroke goes on outside the artboard even if capture is unavailable.
    window.addEventListener("pointermove", this.onMove, options);
    window.addEventListener("pointerup", this.onUp, options);
    window.addEventListener("pointercancel", this.onCancel, options);
    stack.addEventListener("wheel", this.onWheel, options);
    document.addEventListener(
      "visibilitychange",
      () => {
        if (document.visibilityState !== "hidden") return;
        this.finishStroke();
        this.navigation = null;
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
      this.navigation = null;
      this.setView(WHOLE);
      for (const ctx of [doc.paper, doc.paint, doc.live, doc.outline]) if (ctx) this.stack.append(ctx.canvas);
      this.refreshLens();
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
    cancelAnimationFrame(this.navigationFrame);
    clearTimeout(this.lensTimer);
    this.resized.disconnect();
    this.lens.remove();
    freeCanvas(this.lens);
    this.gesture = null;
    this.navigation = null;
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
    if (barrier && doc.art?.detailed) doc.areas ??= findAreas(barrier, width, height);
    const image = paint.getImageData(0, 0, width, height);
    const before = image.data.slice();
    const area = floodFill({ paint: image.data, width, height, x, y, color, outline: barrier, areas: doc.areas });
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

  // View -----------------------------------------------------------------------------------------

  zoomBy(factor: number): void {
    this.finishStroke();
    this.navigation = null;
    this.setView(this.moved(this.view, this.snap(this.view.scale * factor), { x: 0.5, y: 0.5 }));
  }

  resetView(): void {
    this.finishStroke();
    this.navigation = null;
    this.setView(WHOLE);
  }

  setPanning(on: boolean): void {
    this.panning = on;
    this.stack.style.cursor = on ? "grab" : "";
  }

  private snap(scale: number): number {
    return scale < SNAP_ZOOM ? 1 : scale;
  }

  private get maxZoom(): number {
    return this.doc?.art?.detailed ? MAX_DETAIL_ZOOM : MAX_ZOOM;
  }

  private moved(view: View, scale: number, from: Point, to?: Point): View {
    return moveView(view, scale, from, to, this.maxZoom);
  }

  /** Back to the outline layer until the view has come to rest. */
  private refreshLens(): void {
    this.lens.style.visibility = "hidden";
    if (this.doc?.outline) this.doc.outline.canvas.style.visibility = "";
    clearTimeout(this.lensTimer);
    if (this.doc?.art) this.lensTimer = setTimeout(this.drawLens, LENS_DELAY_MS);
  }

  private readonly drawLens = (): void => {
    const { doc, lens, view } = this;
    if (!doc?.art || !doc.outline) return;
    if (this.gesture || this.navigation) {
      this.lensTimer = setTimeout(this.drawLens, LENS_DELAY_MS);
      return;
    }
    const { clientWidth, clientHeight } = this.host;
    if (!clientWidth || !clientHeight) return;
    const density = Math.min(window.devicePixelRatio || 1, Math.sqrt(LENS_MAX_PIXELS / (clientWidth * clientHeight)));
    const width = Math.round(clientWidth * density);
    const height = Math.round(clientHeight * density);
    // The layer itself is sharp enough; only fine lines also suffer from being scaled down.
    if (!doc.art.detailed && width * view.scale <= doc.width) return;
    lens.width = width;
    lens.height = height;
    const ctx = lens.getContext("2d", { willReadFrequently: doc.art.detailed });
    if (!ctx) return;
    ctx.setTransform(
      (width * view.scale) / doc.width, 0, 0, (height * view.scale) / doc.height,
      -view.x * view.scale * width, -view.y * view.scale * height,
    );
    ctx.drawImage(doc.art.image, 0, 0, doc.width, doc.height);
    if (doc.art.detailed) {
      const image = ctx.getImageData(0, 0, width, height);
      darknessToInk(image.data);
      ctx.putImageData(image, 0, 0);
    }
    lens.style.visibility = "";
    doc.outline.canvas.style.visibility = "hidden";
  };

  private setView(view: View): void {
    const old = this.view;
    this.view = view;
    if (view.scale !== old.scale || view.x !== old.x || view.y !== old.y) this.refreshLens();
    this.stack.style.transform = viewTransform(view);
    const zoomed = view.scale > 1;
    const canZoomIn = view.scale < this.maxZoom;
    if (zoomed !== old.scale > 1 || canZoomIn !== old.scale < this.maxZoom) this.events.onViewChange?.({ zoomed, canZoomIn });
  }

  /** Viewport px to fractions of the frame, which itself never moves. */
  private inFrame({ x, y }: Point): Point {
    const rect = this.host.getBoundingClientRect();
    return clientToArtboard(x, y, rect, 1, 1);
  }

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    if (!this.doc || this.gesture || this.navigation) return;
    const unit = event.deltaMode === 1 ? 16 : 1;
    const at = { x: event.clientX, y: event.clientY };
    if (event.ctrlKey || event.metaKey) {
      // Also how browsers report a trackpad pinch.
      const step = Math.max(-50, Math.min(50, event.deltaY * unit));
      this.setView(this.moved(this.view, this.view.scale * Math.exp(-step * 0.01), this.inFrame(at)));
    } else {
      const to = { x: at.x - event.deltaX * unit, y: at.y - event.deltaY * unit };
      this.setView(this.moved(this.view, this.view.scale, this.inFrame(at), this.inFrame(to)));
    }
  };

  private navigate(points: Map<number, Point>): void {
    this.navigation = { points, from: { ...measure(points), view: this.view }, moving: false };
  }

  private renderNavigation(): void {
    const { navigation } = this;
    if (!navigation || (navigation.points.size < 2 && !this.panning)) return;
    const { centre, spread } = measure(navigation.points);
    const { from } = navigation;
    if (!navigation.moving) {
      const moved = Math.hypot(centre.x - from.centre.x, centre.y - from.centre.y);
      if (moved < NAVIGATION_SLOP_PX && Math.abs(spread - from.spread) < NAVIGATION_SLOP_PX) return;
      // Counted from the start: a quick flick may be over within one frame.
      navigation.moving = true;
    }
    const scale = from.spread > 0 ? (from.view.scale * spread) / from.spread : from.view.scale;
    this.setView(this.moved(from.view, scale, this.inFrame(from.centre), this.inFrame(centre)));
  }

  private endNavigation(id: number): void {
    const { navigation } = this;
    if (!navigation?.points.has(id)) return;
    cancelAnimationFrame(this.navigationFrame);
    this.navigationFrame = 0;
    this.renderNavigation();
    navigation.points.delete(id);
    if (this.view.scale < SNAP_ZOOM) this.setView(WHOLE);
    // A remaining finger doesn't draw; a new one next to it pinches again.
    if (navigation.points.size > 0) this.navigate(navigation.points);
    else this.navigation = null;
  }

  // Pointers -------------------------------------------------------------------------------------

  private readonly onDown = (event: PointerEvent): void => {
    const { doc, stack } = this;
    if (!doc || this.opening || event.button !== 0) return;
    event.preventDefault();
    const now = performance.now();
    // The browser never sends two downs without an up; the up got lost, so keep what was drawn.
    if (this.gesture?.id === event.pointerId) this.finishStroke();
    const { gesture, origin } = this;
    const active = gesture && { id: gesture.id, type: gesture.type, mayPinch: mayBecomePinch(now - origin.time, origin.moved) };
    const verdict = judgePointerDown({ id: event.pointerId, type: event.pointerType }, active, now, this.lastPenAt);
    if (event.pointerType === "pen") this.lastPenAt = now;
    if (verdict === "ignore") return;
    if (verdict === "takeover" || verdict === "pinch") this.cancelGesture();
    // A primary touch is the only one on the screen, so any finger still listed was lost.
    if (this.navigation && (event.pointerType !== "touch" || event.isPrimary)) this.navigation = null;

    // Touch defaults are blocked here, so a focused text field must be left explicitly.
    const focused = document.activeElement;
    if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) focused.blur();
    try {
      stack.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or already released pointer: the window listeners still follow it.
    }
    const at = { x: event.clientX, y: event.clientY };
    if (this.navigation) {
      if (this.navigation.points.size < 2) this.navigate(this.navigation.points.set(event.pointerId, at));
      return;
    }
    if (verdict === "pinch" && gesture) {
      this.navigate(new Map([[gesture.id, { x: origin.lastX, y: origin.lastY }], [event.pointerId, at]]));
      return;
    }
    if (this.panning) {
      this.navigate(new Map([[event.pointerId, at]]));
      return;
    }
    this.origin = { x: at.x, y: at.y, time: now, moved: 0, lastX: at.x, lastY: at.y };
    this.gesture = this.begin(doc, event);
    this.feed(event);
  };

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerType === "pen" && (this.gesture?.type === "pen" || event.target === this.stack)) {
      this.lastPenAt = performance.now();
    }
    if (this.navigation?.points.has(event.pointerId)) {
      this.navigation.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      this.navigationFrame ||= requestAnimationFrame(() => {
        this.navigationFrame = 0;
        this.renderNavigation();
      });
      return;
    }
    if (event.pointerId !== this.gesture?.id) return;
    const { origin } = this;
    origin.lastX = event.clientX;
    origin.lastY = event.clientY;
    origin.moved = Math.max(origin.moved, Math.hypot(event.clientX - origin.x, event.clientY - origin.y));
    if (event.pointerType === "mouse" && event.buttons === 0) {
      this.finishStroke();
      return;
    }
    const coalesced = event.getCoalescedEvents?.() ?? [];
    for (const step of coalesced.length > 0 ? coalesced : [event]) this.feed(step);
  };

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerType === "pen") this.lastPenAt = performance.now();
    this.endNavigation(event.pointerId);
    if (event.pointerId !== this.gesture?.id) return;
    // Pressure is 0 on release and says nothing.
    this.feed(event, 0);
    this.finishStroke();
  };

  private readonly onCancel = (event: PointerEvent): void => {
    this.endNavigation(event.pointerId);
    if (event.pointerId === this.gesture?.id) this.cancelGesture();
  };

  /** Up and cancel come first; reaching this with a live stroke means they were lost. Keep the art. */
  private readonly onLostCapture = (event: PointerEvent): void => {
    this.endNavigation(event.pointerId);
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
