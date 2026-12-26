import { toStorageError } from "./errors";
import { StorageError, type Autosaver, type AutosaverOptions, type SaveStatus } from "./types";

const DEFAULT_DEBOUNCE_MS = 600;
/** Continuous drawing keeps resetting the debounce; save at least this often anyway. */
const MAX_WAIT_FACTOR = 8;

interface Snapshot {
  /** Value of the edit counter when the pixels were captured. */
  edit: number;
  paint: Promise<Blob>;
  thumbnail: Promise<Blob | undefined>;
  /** Encoding failed: retrying this snapshot is pointless. */
  broken: boolean;
}

/**
 * - After each successful save `options.meta` is updated in place (revision, updatedAt), so a new
 *   autosaver created from the same object continues at the right revision.
 * - Conflict: if another tab stored a newer revision, that version is kept. Overwriting it would
 *   silently destroy work, and so would dropping ours. The status becomes an error of kind
 *   "unknown", the drawing stays dirty and flush() keeps returning false. The user can still
 *   export the PNG, or the UI can save the drawing as a new project (createMeta + new autosaver).
 * - Deleted project: saving stops for good. Nothing is left to persist, so flush() returns true.
 */
export function createAutosaver(options: AutosaverOptions): Autosaver {
  const { store, meta, capture, onStatus, debounceMs = DEFAULT_DEBOUNCE_MS } = options;

  let edit = 0;
  let savedEdit = 0;
  let disposed = false;
  let deleted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstUnsavedAt = 0;
  /** Serialises writes; never rejects. */
  let queue: Promise<unknown> = Promise.resolve();
  let latest: Snapshot | undefined;
  let writes = 0;
  let timerFiredDuringWrite = false;
  /** A failed write may have been committed anyway; remembered to tell it apart from a conflict. */
  let uncertain: { revision: number; updatedAt: number } | undefined;

  const isDirty = () => !deleted && edit > savedEdit;

  function report(status: SaveStatus): void {
    if (!disposed) onStatus?.(status);
  }

  function takeSnapshot(): Snapshot {
    clearTimeout(timer);
    timer = undefined;
    firstUnsavedAt = 0;
    const snapshot: Snapshot = {
      edit,
      paint: Promise.reject(new Error("Not captured")),
      thumbnail: Promise.resolve(undefined),
      broken: false,
    };
    snapshot.paint.catch(() => {});
    try {
      const captured = capture();
      snapshot.paint = captured.paint;
      // A drawing without a fresh thumbnail is better than no drawing.
      snapshot.thumbnail = captured.thumbnail.catch(() => undefined);
    } catch (error) {
      snapshot.paint = Promise.reject(error);
    }
    snapshot.paint.catch(() => (snapshot.broken = true));
    latest = snapshot;
    return snapshot;
  }

  function markSaved(snapshot: Snapshot, saved: { revision: number; updatedAt: number }): void {
    meta.revision = saved.revision;
    meta.updatedAt = saved.updatedAt;
    savedEdit = Math.max(savedEdit, snapshot.edit);
    uncertain = undefined;
  }

  /** Returns false if the project is gone; otherwise saved or throws. */
  async function persist(snapshot: Snapshot): Promise<boolean> {
    const [paint, thumbnail] = await Promise.all([snapshot.paint, snapshot.thumbnail]);
    // Second round only if an earlier "failed" write turns out to have been committed by us.
    for (;;) {
      const next = { ...meta, revision: meta.revision + 1, updatedAt: Date.now() };
      let result: "saved" | "stale";
      try {
        result = await store.save(next, paint, thumbnail);
      } catch (error) {
        uncertain = { revision: next.revision, updatedAt: next.updatedAt };
        throw error;
      }
      if (result === "saved") {
        markSaved(snapshot, next);
        return true;
      }
      const stored = await store.load(meta.id);
      if (!stored) return false;
      if (uncertain?.revision === stored.meta.revision && uncertain.updatedAt === stored.meta.updatedAt) {
        meta.revision = uncertain.revision;
        uncertain = undefined;
        continue;
      }
      throw new StorageError("unknown", "This drawing was changed in another tab");
    }
  }

  async function write(snapshot: Snapshot): Promise<boolean> {
    if (deleted || snapshot.edit <= savedEdit) return true;
    report({ state: "saving" });
    try {
      if (!(await persist(snapshot))) {
        deleted = true;
        clearTimeout(timer);
        report({ state: "idle" });
        return true;
      }
      report({ state: isDirty() ? "pending" : "saved" });
      return true;
    } catch (error) {
      report({ state: "error", error: toStorageError(error) });
      return false;
    }
  }

  function enqueue(snapshot: Snapshot): Promise<boolean> {
    writes++;
    const result = queue.then(() => write(snapshot)).finally(() => {
      writes--;
      if (latest === snapshot && !isDirty()) latest = undefined; // free the pixels
      if (writes === 0 && timerFiredDuringWrite) {
        timerFiredDuringWrite = false;
        saveNow();
      }
    });
    queue = result.catch(() => {});
    return result;
  }

  function saveNow(): void {
    if (disposed || !isDirty()) return;
    // One write at a time; do not pile up captured bitmaps behind a slow disk.
    if (writes > 0) timerFiredDuringWrite = true;
    else void enqueue(takeSnapshot()).catch(() => {});
  }

  return {
    get dirty() {
      return isDirty();
    },

    schedule() {
      if (disposed || deleted) return;
      edit++;
      const now = Date.now();
      firstUnsavedAt ||= now;
      const deadline = firstUnsavedAt + debounceMs * MAX_WAIT_FACTOR;
      clearTimeout(timer);
      timer = setTimeout(saveNow, Math.max(0, Math.min(debounceMs, deadline - now)));
      if (writes === 0) report({ state: "pending" });
    },

    async flush() {
      try {
        if (disposed || !isDirty()) {
          await queue;
          return !isDirty();
        }
        // Capture right now, even if a write is in flight: the caller may be about to load another
        // drawing into the engine, and its pixels must never end up in this project.
        const inFlight = writes > 0 && latest?.edit === edit && !latest.broken ? latest : undefined;
        clearTimeout(timer);
        const snapshot = inFlight ?? takeSnapshot();
        // Re-queuing the in-flight snapshot is a no-op if it succeeds and a retry if it fails.
        let ok = await enqueue(snapshot);
        // Edits made while waiting.
        while (ok && isDirty() && !disposed) ok = await enqueue(takeSnapshot());
        return ok && !isDirty();
      } catch {
        return false;
      }
    },

    dispose() {
      disposed = true;
      clearTimeout(timer);
    },
  };
}
