import { getAdultTemplate, getLineArt } from "@/content";
import { createDrawingEngine, type DrawingEngine, type HistoryState, type ToolSettings } from "@/engine";
import { ARTBOARD_SIZES, DETAIL_SCALE, type Orientation, type ProjectMode, type ViewState } from "@/engine/types";
import {
  createAutosaver, createProjectStore, loadPreferences, savePreferences,
} from "@/storage";
import type { Autosaver, ProjectMeta, ProjectStore, SaveStatus } from "@/storage/types";

export type Notice = "openFailed" | "actionFailed" | "needsNetwork";

export type KeepAnswer = "keep" | "discard" | "stay";

export interface StudioState {
  /** A document is open and accepts input. */
  ready: boolean;
  /** Input is blocked while projects are being switched. */
  busy: boolean;
  project?: ProjectMeta;
  history: HistoryState;
  save: SaveStatus;
  /** The paper is magnified; `hand` means dragging moves it instead of drawing. */
  view: ViewState & { hand: boolean };
  notice?: Notice;
  /** Leaving would lose work that could not be stored; waiting for resolveUnsaved(). */
  askUnsaved: boolean;
  /** Leaving a painted picture; waiting for resolveKeep(). */
  askKeep?: { isNew: boolean };
}

export interface NewDocument {
  name: string;
  mode: ProjectMode;
  templateId?: string;
  orientation: Orientation;
}

const INITIAL: StudioState = {
  ready: false, busy: true, history: { canUndo: false, canRedo: false }, save: { state: "idle" }, askUnsaved: false,
  view: { zoomed: false, canZoomIn: true, hand: false },
};

/** Owns the engine, the open project and its autosaver, outside React rendering. */
export class StudioController {
  readonly store: ProjectStore = createProjectStore();
  #state: StudioState = INITIAL;
  #listeners = new Set<() => void>();
  #engine?: DrawingEngine;
  #autosaver?: Autosaver;
  #tool?: ToolSettings;
  #mountId = 0;
  #answerUnsaved?: (leave: boolean) => void;
  /** Template opened in this session with nothing drawn on it: dropped on leaving, so browsing doesn't fill the gallery. */
  #untouched = false;
  /** Painted on since it was opened. */
  #changed = false;
  /** The open picture as it was when opened; undefined if it is new. For "don't keep". */
  #original?: { paint: Blob; thumbnail?: Blob; updatedAt: number };
  #answerKeep?: (answer: KeepAnswer) => void;
  #askedDurable = false;

  subscribe = (listener: () => void) => {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  };
  getState = () => this.#state;

  #set(patch: Partial<StudioState>) {
    this.#state = { ...this.#state, ...patch };
    this.#listeners.forEach((l) => l());
  }

  mount(host: HTMLElement, fallback: NewDocument): () => void {
    const mountId = ++this.#mountId;
    this.#state = INITIAL;
    const engine = createDrawingEngine(host, {
      onCommit: () => { this.#untouched = false; this.#changed = true; this.#autosaver?.schedule(); },
      onHistoryChange: (history) => { if (mountId === this.#mountId) this.#set({ history }); },
      onViewChange: (view) => {
        // Nothing to move once the whole paper shows.
        const hand = view.zoomed && this.#state.view.hand;
        engine.setPanning(hand);
        if (mountId === this.#mountId) this.#set({ view: { ...view, hand } });
      },
    });
    this.#engine = engine;
    if (this.#tool) engine.setTool(this.#tool);

    const flush = () => { engine.finishStroke(); void this.#autosaver?.flush(); };
    const onVisibility = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);

    void this.#start(mountId, fallback);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
      this.#mountId++;
      flush(); // pixels are captured synchronously, so the engine can go away right after
      this.#autosaver = undefined;
      this.#engine = undefined;
      engine.destroy();
    };
  }

  async #start(mountId: number, fallback: NewDocument) {
    const id = loadPreferences().currentProjectId;
    let notice: Notice | undefined;
    if (id) {
      try {
        const loaded = await this.store.load(id);
        if (mountId !== this.#mountId) return;
        if (loaded) {
          await this.#show(loaded.meta, loaded.paint);
          return;
        }
      } catch {
        // The stored picture stays as it is; a new one gets its own id.
        notice = "openFailed";
      }
    }
    if (mountId !== this.#mountId) return;
    try {
      await this.#show(this.#newMeta(fallback));
      if (notice) this.#set({ notice });
    } catch {
      if (mountId === this.#mountId) this.#set({ busy: false, notice: "openFailed" });
    }
  }

  #newMeta({ orientation, ...rest }: NewDocument): ProjectMeta {
    const { width, height } = ARTBOARD_SIZES[orientation];
    const scale = rest.templateId && getAdultTemplate(rest.templateId) ? DETAIL_SCALE : 1;
    return this.store.createMeta({ ...rest, width: width * scale, height: height * scale });
  }

  /** Swaps the document, then binds a fresh autosaver to that one project. */
  async #show(meta: ProjectMeta, paint?: Blob) {
    const engine = this.#engine;
    const mountId = this.#mountId;
    if (!engine) return;
    await engine.open({
      width: meta.width, height: meta.height, paint,
      lineArt: meta.templateId ? getLineArt(meta.templateId) : undefined,
    });
    if (mountId !== this.#mountId) return;
    this.#autosaver?.dispose();
    const autosaver: Autosaver = createAutosaver({
      store: this.store,
      meta,
      capture: () => ({ paint: engine.exportPaint(), thumbnail: engine.exportThumbnail(320) }),
      onStatus: (save) => {
        if (save.state === "saved") this.#requestDurableStorage();
        if (this.#autosaver === autosaver) this.#set({ save });
      },
    });
    this.#autosaver = autosaver;
    this.#untouched = false;
    this.#changed = false;
    // Copied now: the autosaver updates `meta` in place.
    this.#original = paint && { paint, thumbnail: meta.thumbnailBlob, updatedAt: meta.updatedAt };
    savePreferences({ currentProjectId: meta.id });
    this.#set({ ready: true, busy: false, project: meta, save: { state: "idle" }, notice: undefined });
  }

  /** Asks the browser not to evict drawings (Safari may after 7 idle days). Firefox is skipped: it would show a permission prompt. */
  #requestDurableStorage() {
    if (this.#askedDurable || navigator.userAgent.includes("Firefox")) return;
    this.#askedDurable = true;
    void navigator.storage?.persist?.().catch(() => {});
  }

  /** Stores the current project, then opens the next one. Never drops unsaved work without asking. */
  async #switchTo(next: () => Promise<{ meta: ProjectMeta; paint?: Blob } | undefined>): Promise<boolean> {
    if (this.#state.busy || !this.#engine) return false;
    this.#set({ busy: true, notice: undefined });
    try {
      // Stored before asking, so a crash or a closed tab while the question is open loses nothing.
      let discard = false;
      if (!(await this.flush())) {
        if (!(await this.#confirmLeave())) return false;
      } else if (this.#changed && loadPreferences().askToKeep) {
        const answer = await this.#askKeep();
        if (answer === "stay") return false;
        discard = answer === "discard";
      }
      const target = await next();
      if (!target) throw new Error("Project not found");
      const { project } = this.#state;
      const original = this.#original;
      const leaving = this.#untouched ? project?.id : undefined;
      await this.#show(target.meta, target.paint);
      if (leaving && leaving !== target.meta.id) void this.store.remove(leaving).catch(() => {});
      // Only once the next picture is open: if that fails, the current one stays as it is.
      if (discard && project) await this.#discard(project, original).catch(() => this.#set({ notice: "actionFailed" }));
      return true;
    } catch {
      // Detailed pages are fetched the first time they are opened.
      this.#set({ notice: navigator.onLine ? "openFailed" : "needsNetwork" });
      return false;
    } finally {
      this.#set({ busy: false });
    }
  }

  /** Undoes this visit: removes a new picture, puts an older one back as it was. */
  async #discard(meta: ProjectMeta, original?: { paint: Blob; thumbnail?: Blob; updatedAt: number }) {
    if (!original) return this.store.remove(meta.id);
    // A newer version from another tab has a higher revision and is left alone.
    await this.store.save({ ...meta, revision: meta.revision + 1, updatedAt: original.updatedAt }, original.paint, original.thumbnail);
  }

  #askKeep(): Promise<KeepAnswer> {
    return new Promise((resolve) => {
      this.#answerKeep = resolve;
      this.#set({ askKeep: { isNew: !this.#original } });
    });
  }

  resolveKeep(answer: KeepAnswer) {
    this.#set({ askKeep: undefined });
    this.#answerKeep?.(answer);
    this.#answerKeep = undefined;
  }

  #confirmLeave(): Promise<boolean> {
    return new Promise((resolve) => {
      this.#answerUnsaved = resolve;
      this.#set({ askUnsaved: true });
    });
  }

  resolveUnsaved(leave: boolean) {
    this.#set({ askUnsaved: false });
    this.#answerUnsaved?.(leave);
    this.#answerUnsaved = undefined;
  }

  async create(doc: NewDocument): Promise<boolean> {
    const ok = await this.#switchTo(async () => ({ meta: this.#newMeta(doc) }));
    if (ok && doc.templateId) {
      this.#untouched = true;
      this.#autosaver?.schedule(); // so a refresh brings the same page back
    }
    return ok;
  }

  async openProject(id: string): Promise<boolean> {
    if (id === this.#state.project?.id) return true;
    return this.#switchTo(() => this.store.load(id));
  }

  async rename(id: string, name: string) {
    await this.store.rename(id, name);
    const { project } = this.#state;
    if (project?.id === id) {
      this.#untouched = false;
      this.#set({ project: { ...project, name } });
    }
  }

  async duplicate(id: string, name: string) {
    if (id === this.#state.project?.id) await this.flush();
    await this.store.duplicate(id, name);
  }

  /** Deleting the open project replaces it with a blank page. */
  async remove(id: string, replacement: NewDocument) {
    const isOpen = id === this.#state.project?.id;
    if (isOpen) this.#set({ busy: true });
    try {
      await this.store.remove(id);
      if (isOpen) {
        this.#autosaver?.dispose();
        await this.#show(this.#newMeta(replacement));
      }
    } finally {
      if (isOpen) this.#set({ busy: false });
    }
  }

  flush(): Promise<boolean> {
    this.#engine?.finishStroke();
    return this.#autosaver?.flush() ?? Promise.resolve(true);
  }

  async exportPng(): Promise<Blob> {
    if (!this.#engine) throw new Error("No open drawing");
    this.#engine.finishStroke();
    return this.#engine.exportComposite();
  }

  setTool(settings: ToolSettings) {
    this.#tool = settings;
    this.#engine?.setTool(settings);
  }
  toggleZoom = () => { if (this.#state.view.zoomed) this.#engine?.resetView(); else this.#engine?.zoomBy(2); };
  zoomBy(factor: number) { this.#engine?.zoomBy(factor); }
  setHand(hand: boolean) {
    if (this.#state.view.hand === hand) return;
    this.#engine?.setPanning(hand);
    this.#set({ view: { ...this.#state.view, hand } });
  }
  undo = () => { if (!this.#state.busy) this.#engine?.undo(); };
  redo = () => { if (!this.#state.busy) this.#engine?.redo(); };
  clear = () => { if (!this.#state.busy) this.#engine?.clear(); };
  notify(notice?: Notice) { this.#set({ notice }); }
}
