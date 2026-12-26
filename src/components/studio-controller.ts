import { getLineArt } from "@/content";
import { createDrawingEngine, type DrawingEngine, type HistoryState, type ToolSettings } from "@/engine";
import { ARTBOARD_SIZES, type Orientation, type ProjectMode } from "@/engine/types";
import {
  createAutosaver, createProjectStore, loadPreferences, savePreferences,
} from "@/storage";
import type { Autosaver, ProjectMeta, ProjectStore, SaveStatus } from "@/storage/types";

export type Notice = "openFailed" | "actionFailed";

export interface StudioState {
  /** A document is open and accepts input. */
  ready: boolean;
  /** Input is blocked while projects are being switched. */
  busy: boolean;
  project?: ProjectMeta;
  history: HistoryState;
  save: SaveStatus;
  notice?: Notice;
  /** Leaving would lose work that could not be stored; waiting for resolveUnsaved(). */
  askUnsaved: boolean;
}

export interface NewDocument {
  name: string;
  mode: ProjectMode;
  templateId?: string;
  orientation: Orientation;
}

const INITIAL: StudioState = {
  ready: false, busy: true, history: { canUndo: false, canRedo: false }, save: { state: "idle" }, askUnsaved: false,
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
      onCommit: () => { this.#untouched = false; this.#autosaver?.schedule(); },
      onHistoryChange: (history) => { if (mountId === this.#mountId) this.#set({ history }); },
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
    return this.store.createMeta({ ...rest, ...ARTBOARD_SIZES[orientation] });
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
      if (!(await this.flush()) && !(await this.#confirmLeave())) return false;
      const target = await next();
      if (!target) throw new Error("Project not found");
      const leaving = this.#untouched ? this.#state.project?.id : undefined;
      await this.#show(target.meta, target.paint);
      if (leaving && leaving !== target.meta.id) void this.store.remove(leaving).catch(() => {});
      return true;
    } catch {
      this.#set({ notice: "openFailed" });
      return false;
    } finally {
      this.#set({ busy: false });
    }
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
  undo = () => { if (!this.#state.busy) this.#engine?.undo(); };
  redo = () => { if (!this.#state.busy) this.#engine?.redo(); };
  clear = () => { if (!this.#state.busy) this.#engine?.clear(); };
  notify(notice?: Notice) { this.#set({ notice }); }
}
