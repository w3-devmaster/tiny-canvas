/** Contract between the drawing engine and everything else. Coordinates are artboard pixels. */

export type BrushId = "pencil" | "marker" | "crayon" | "brush";
export type ToolId = BrushId | "eraser" | "fill" | "sticker";
export type StickerId = "heart" | "star" | "circle" | "flower" | "cloud" | "smiley";

export const STICKER_IDS: readonly StickerId[] = ["heart", "star", "circle", "flower", "cloud", "smiley"];

export type ProjectMode = "free-draw" | "coloring" | "trace";
export type Orientation = "landscape" | "portrait" | "square";

export const ARTBOARD_SIZES: Record<Orientation, { width: number; height: number }> = {
  landscape: { width: 1600, height: 1200 },
  portrait: { width: 1200, height: 1600 },
  square: { width: 1400, height: 1400 },
};

/** Detailed pages are drawn on a larger artboard: same shapes, 1.5 times the pixels each way. */
export const DETAIL_SCALE = 1.5;

export interface ToolSettings {
  tool: ToolId;
  /** #rrggbb */
  color: string;
  /** Nominal stroke width in artboard px (4..120). Also scales stickers. */
  size: number;
  sticker: StickerId;
}

/**
 * Protected line art as SVG markup *children* (no <svg> wrapper), authored in a 1600x1200 viewBox.
 * "outline": thick closed line art, used as fill boundary, drawn ABOVE paint.
 * "guide": light dotted trace guide, never a fill boundary, drawn above paper and BELOW paint.
 */
export type LineArt =
  | { kind: "outline" | "guide"; svg: string }
  /** An SVG file in black on opaque white, sized like the artboard. Its darkness becomes the outline. */
  | { kind: "outline"; src: string };

export interface OpenDocument {
  width: number;
  height: number;
  lineArt?: LineArt;
  /** Existing transparent paint layer PNG */
  paint?: Blob;
}

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

export interface ViewState {
  zoomed: boolean;
  canZoomIn: boolean;
}

export interface EngineEvents {
  /** After every completed user transaction (stroke/fill/sticker/clear) and after undo/redo. */
  onCommit(): void;
  onHistoryChange(state: HistoryState): void;
  /** Only when one of the two changes, not on every frame of a pinch. */
  onViewChange?(state: ViewState): void;
  /** A fill tap that did nothing (outline tapped, or already that colour). */
  onFillNoop?(): void;
}

/** Created by `createDrawingEngine(host, events)` exported from "@/engine". */
export interface DrawingEngine {
  /** Replaces the document, resets history. Rejects (leaving the old document intact) if images cannot decode. Latest call wins. */
  open(doc: OpenDocument): Promise<void>;
  setTool(settings: ToolSettings): void;
  undo(): void;
  redo(): void;
  /** Clears the paint layer as an undoable transaction. No-op if already empty. */
  clear(): void;
  /** Ends an in-progress stroke by committing it. Call before exporting or switching. */
  finishStroke(): void;
  /** Lossless transparent paint layer PNG. Captures pixels synchronously at call time. */
  exportPaint(): Promise<Blob>;
  /** Full composite (paper + guide + paint + outline) PNG at native resolution. Captures synchronously. */
  exportComposite(): Promise<Blob>;
  /** Small composite PNG, longest side = maxSide. Captures synchronously. */
  exportThumbnail(maxSide?: number): Promise<Blob>;
  /** Zooms around the middle of what is visible. Never affects the drawing or exports. */
  zoomBy(factor: number): void;
  /** Shows the whole paper again. */
  resetView(): void;
  /** While on, one finger, pen or mouse moves the paper instead of drawing. */
  setPanning(on: boolean): void;
  destroy(): void;
}

export type CreateDrawingEngine = (host: HTMLElement, events: EngineEvents) => DrawingEngine;
