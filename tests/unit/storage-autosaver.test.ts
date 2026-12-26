import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createAutosaver,
  createProjectStore,
  StorageError,
  type Autosaver,
  type ProjectMeta,
  type ProjectStore,
  type SaveStatus,
} from "@/storage";

let counter = 0;
let store: ProjectStore;
let meta: ProjectMeta;
let pixels: string;
let statuses: SaveStatus[];
let saver: Autosaver;
const DEBOUNCE = 20;

const states = () => statuses.map((s) => s.state);
const stored = async (id = meta.id) => (await store.load(id))?.paint?.text();
const capture = () => ({ paint: Promise.resolve(new Blob([pixels])), thumbnail: Promise.resolve(new Blob(["t"])) });
const makeSaver = (overrides = {}) =>
  createAutosaver({ store, meta, capture, debounceMs: DEBOUNCE, onStatus: (s) => statuses.push(s), ...overrides });

/** Holds the next save until released, so edits can happen while it is in flight. */
function holdNextSave() {
  const original = store.save.bind(store);
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const spy = vi.spyOn(store, "save").mockImplementationOnce(async (...args) => {
    await gate;
    return original(...args);
  });
  return { release, spy };
}

beforeEach(() => {
  store = createProjectStore({ name: `autosave-${counter++}` });
  meta = store.createMeta({ name: "A", mode: "free-draw", width: 10, height: 10 });
  pixels = "v1";
  statuses = [];
  saver = makeSaver();
});

afterEach(() => {
  saver.dispose();
  vi.restoreAllMocks();
});

describe("autosaver", () => {
  it("debounces edits into one save and advances the revision", async () => {
    const save = vi.spyOn(store, "save");
    saver.schedule();
    saver.schedule();
    saver.schedule();
    expect(saver.dirty).toBe(true);
    await vi.waitFor(() => expect(states().at(-1)).toBe("saved"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(saver.dirty).toBe(false);
    expect(meta.revision).toBe(1);
    expect(await stored()).toBe("v1");
  });

  it("still saves during uninterrupted drawing", async () => {
    const drawing = setInterval(() => saver.schedule(), DEBOUNCE / 4);
    try {
      await vi.waitFor(async () => expect(await stored()).toBe("v1"), { timeout: 2000 });
    } finally {
      clearInterval(drawing);
    }
  });

  it("flush without edits writes nothing", async () => {
    const save = vi.spyOn(store, "save");
    expect(await saver.flush()).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps edits made during an in-flight save dirty and saves them next", async () => {
    const { release, spy } = holdNextSave();
    saver.schedule();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    pixels = "v2";
    saver.schedule();
    await new Promise((r) => setTimeout(r, DEBOUNCE * 2)); // The timer fires while the write is blocked.
    expect(spy).toHaveBeenCalledTimes(1);
    release();
    await vi.waitFor(async () => expect(await stored()).toBe("v2"));
    await vi.waitFor(() => expect(saver.dirty).toBe(false));
    expect(meta.revision).toBe(2);
  });

  it("flush captures immediately, so switching the canvas right after cannot leak pixels", async () => {
    const { release, spy } = holdNextSave();
    saver.schedule();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    pixels = "v2";
    saver.schedule();
    const flushed = saver.flush();
    saver.dispose();
    pixels = "another project";
    release();
    expect(await flushed).toBe(true);
    expect(await stored()).toBe("v2");
  });

  it("a late save after switching projects lands in its own project", async () => {
    const { release, spy } = holdNextSave();
    saver.schedule();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    saver.dispose();
    const otherMeta = store.createMeta({ name: "B", mode: "free-draw", width: 10, height: 10 });
    const other = makeSaver({ meta: otherMeta });
    pixels = "B pixels";
    other.schedule();
    expect(await other.flush()).toBe(true);
    release();
    await vi.waitFor(async () => expect(await stored()).toBe("v1"));
    expect(await stored(otherMeta.id)).toBe("B pixels");
    other.dispose();
  });

  it("a late save after deletion stops quietly and does not resurrect the project", async () => {
    saver.schedule();
    await saver.flush();
    const { release, spy } = holdNextSave();
    saver.schedule();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    await store.remove(meta.id);
    release();
    expect(await saver.flush()).toBe(true);
    expect(saver.dirty).toBe(false);
    expect(states()).not.toContain("error");
    saver.schedule();
    expect(saver.dirty).toBe(false);
    expect(await store.list()).toEqual([]);
  });

  it("stays dirty after a quota failure and saves on retry", async () => {
    vi.spyOn(store, "save").mockRejectedValueOnce(new StorageError("quota", "full"));
    saver.schedule();
    expect(await saver.flush()).toBe(false);
    expect(statuses.at(-1)).toMatchObject({ state: "error", error: { kind: "quota" } });
    expect(saver.dirty).toBe(true);
    expect(await saver.flush()).toBe(true);
    expect(await stored()).toBe("v1");
  });

  it("flush retries when the in-flight save it waits for fails", async () => {
    let fail = () => {};
    const spy = vi.spyOn(store, "save").mockImplementationOnce(
      () => new Promise((_, reject) => (fail = () => reject(new StorageError("quota", "full")))),
    );
    saver.schedule();
    await vi.waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    const flushed = saver.flush();
    fail();
    expect(await flushed).toBe(true);
    expect(await stored()).toBe("v1");
  });

  it("never rejects when capturing fails, and recovers", async () => {
    const failing = vi.fn(capture).mockImplementationOnce(() => {
      throw new Error("no canvas");
    });
    const other = makeSaver({ capture: failing });
    other.schedule();
    expect(await other.flush()).toBe(false);
    expect(await other.flush()).toBe(true);
    other.dispose();
  });

  it("reports a conflict with another tab instead of overwriting it", async () => {
    saver.schedule();
    await saver.flush();
    await store.save({ ...meta, revision: 9 }, new Blob(["other tab"]));
    pixels = "mine";
    saver.schedule();
    expect(await saver.flush()).toBe(false);
    expect(statuses.at(-1)).toMatchObject({ state: "error", error: { kind: "unknown" } });
    expect(saver.dirty).toBe(true);
    expect(await stored()).toBe("other tab");
  });

  it("does not mistake its own save, committed but reported as failed, for a conflict", async () => {
    const original = store.save.bind(store);
    vi.spyOn(store, "save").mockImplementationOnce(async (...args) => {
      await original(...args);
      throw new StorageError("unknown", "connection lost after commit");
    });
    saver.schedule();
    expect(await saver.flush()).toBe(false);
    pixels = "v2";
    saver.schedule();
    expect(await saver.flush()).toBe(true);
    expect(await stored()).toBe("v2");
  });

  it("does not lose a rename made between saves", async () => {
    saver.schedule();
    await saver.flush();
    await store.rename(meta.id, "Renamed");
    saver.schedule();
    await saver.flush();
    expect((await store.load(meta.id))?.meta.name).toBe("Renamed");
  });

  it("dispose cancels the pending save and later calls", async () => {
    const save = vi.spyOn(store, "save");
    saver.schedule();
    saver.dispose();
    saver.schedule();
    expect(await saver.flush()).toBe(false);
    await new Promise((r) => setTimeout(r, DEBOUNCE * 2));
    expect(save).not.toHaveBeenCalled();
  });
});
