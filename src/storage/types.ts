import type { ProjectMode, ToolId, StickerId } from "@/engine/types";

export const SCHEMA_VERSION = 1;

export interface ProjectMeta {
  id: string;
  name: string;
  mode: ProjectMode;
  templateId?: string;
  width: number;
  height: number;
  schemaVersion: number;
  createdAt: number;
  updatedAt: number;
  /** Increases on every pixel save; stale saves are rejected. */
  revision: number;
  thumbnailBlob?: Blob;
}

/** Paint pixels live in a separate object store from metadata. */
export interface LoadedProject {
  meta: ProjectMeta;
  /** undefined = nothing painted yet */
  paint?: Blob;
}

export interface NewProjectInput {
  name: string;
  mode: ProjectMode;
  templateId?: string;
  width: number;
  height: number;
}

export type StorageErrorKind = "unavailable" | "quota" | "unknown";
export class StorageError extends Error {
  constructor(public readonly kind: StorageErrorKind, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
  }
}

/** `createProjectStore()` from "@/storage". All methods reject with StorageError. */
export interface ProjectStore {
  /** Pure, in memory: builds metadata at revision 0. Nothing is persisted until the first save. */
  createMeta(input: NewProjectInput): ProjectMeta;
  list(): Promise<ProjectMeta[]>; // newest updatedAt first
  load(id: string): Promise<LoadedProject | undefined>;
  /**
   * Atomically writes pixels + thumbnail + metadata if `meta.revision` is GREATER than the stored
   * revision (or the project is new). Otherwise writes nothing and returns "stale".
   * Keeps the stored name if the project already exists (renames go through rename()).
   * Must not resurrect a project deleted through this store: returns "stale".
   */
  save(meta: ProjectMeta, paint: Blob, thumbnail?: Blob): Promise<"saved" | "stale">;
  rename(id: string, name: string): Promise<void>;
  duplicate(id: string, newName: string): Promise<ProjectMeta>;
  remove(id: string): Promise<void>;
}

/**
 * Autosaver: `createAutosaver({ store, capture, debounceMs, onStatus })` from "@/storage".
 * One instance is bound to ONE project, so a late save can never hit another project.
 */
export type SaveStatus = { state: "idle" | "pending" | "saving" | "saved" } | { state: "error"; error: StorageError };

export interface AutosaverOptions {
  store: ProjectStore;
  meta: ProjectMeta;
  /** Must capture pixels synchronously when invoked. */
  capture(): { paint: Promise<Blob>; thumbnail: Promise<Blob> };
  debounceMs?: number; // default 600
  onStatus?(status: SaveStatus): void;
}

export interface Autosaver {
  /** Debounced. */
  schedule(): void;
  /** Saves now if dirty and waits for in-flight writes. Resolves true if everything is persisted. Never rejects. Failed work stays dirty so a later flush/schedule retries. */
  flush(): Promise<boolean>;
  /** Cancels timers and ignores later calls. Does not flush. */
  dispose(): void;
  readonly dirty: boolean;
}

export type Language = "th" | "en";

/** localStorage-backed; loadPreferences() never throws and validates every field. */
export interface Preferences {
  language: Language;
  tool: ToolId;
  color: string;
  size: number;
  sticker: StickerId;
  currentProjectId?: string;
  /** Ask whether to keep a painted picture when leaving it. If false it is always kept. */
  askToKeep: boolean;
  /** Shows the detailed pages and the full colour picker. */
  adult: boolean;
  /** Mixed in the colour picker, newest first. */
  recentColors: readonly string[];
}
/** "@/storage" also exports DEFAULT_PREFERENCES, loadPreferences(), savePreferences(patch: Partial<Preferences>): void */
