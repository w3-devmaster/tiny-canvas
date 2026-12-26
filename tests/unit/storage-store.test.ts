import "fake-indexeddb/auto";
import { deleteDB, openDB } from "idb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProjectStore, SCHEMA_VERSION, type ProjectMeta, type ProjectStore } from "@/storage";
import { DB_VERSION } from "@/storage/database";

let name = "";
let counter = 0;
let store: ProjectStore;

const png = (text: string) => new Blob([text], { type: "image/png" });
const at = (meta: ProjectMeta, revision: number, updatedAt = meta.updatedAt): ProjectMeta => ({ ...meta, revision, updatedAt });
const paintOf = async (id: string) => (await store.load(id))?.paint?.text();

function newMeta(projectName = "Cat"): ProjectMeta {
  return store.createMeta({ name: projectName, mode: "coloring", templateId: "animals-cat", width: 1600, height: 1200 });
}

beforeEach(() => {
  name = `test-${counter++}`;
  store = createProjectStore({ name });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("project store", () => {
  it("round-trips pixels, type, thumbnail and metadata, and persists nothing before the first save", async () => {
    const meta = newMeta();
    expect(meta).toMatchObject({ revision: 0, schemaVersion: SCHEMA_VERSION, templateId: "animals-cat" });
    expect(await store.list()).toEqual([]);
    expect(await store.load(meta.id)).toBeUndefined();

    expect(await store.save(at(meta, 1), png("pixels"), png("thumb"))).toBe("saved");
    const loaded = await store.load(meta.id);
    expect(loaded?.paint?.type).toBe("image/png");
    expect(await loaded?.paint?.text()).toBe("pixels");
    const { thumbnailBlob, ...rest } = loaded!.meta;
    expect(await thumbnailBlob?.text()).toBe("thumb");
    expect(rest).toEqual({ ...meta, revision: 1 });
  });

  it("rejects equal and older revisions, even when saves overlap", async () => {
    const meta = newMeta();
    const results = await Promise.all([
      store.save(at(meta, 2), png("new")),
      store.save(at(meta, 1), png("old")),
      store.save(at(meta, 2), png("same")),
    ]);
    expect(results).toEqual(["saved", "stale", "stale"]);
    expect(await paintOf(meta.id)).toBe("new");
  });

  it("does not resurrect a deleted project from this or another tab", async () => {
    const otherTab = createProjectStore({ name });
    const meta = newMeta();
    await store.save(at(meta, 1), png("a"));
    const [, late] = await Promise.all([store.remove(meta.id), store.save(at(meta, 2), png("b"))]);
    expect(late).toBe("stale");
    expect(await otherTab.save(at(meta, 3), png("c"))).toBe("stale");
    expect(await store.list()).toEqual([]);
    expect(await store.load(meta.id)).toBeUndefined();
  });

  it("keeps a rename and the previous thumbnail when a later save has neither", async () => {
    const meta = newMeta("Old");
    await store.save(at(meta, 1), png("a"), png("thumb"));
    await store.rename(meta.id, "New");
    expect(await store.save(at(meta, 2), png("b"))).toBe("saved");
    const loaded = await store.load(meta.id);
    expect(loaded?.meta.name).toBe("New");
    expect(await loaded?.meta.thumbnailBlob?.text()).toBe("thumb");
  });

  it("lists newest first", async () => {
    const [a, b, c] = [newMeta("a"), newMeta("b"), newMeta("c")];
    await store.save(at(a, 1, 20), png(""));
    await store.save(at(b, 1, 30), png(""));
    await store.save(at(c, 1, 10), png(""));
    expect((await store.list()).map((p) => p.name)).toEqual(["b", "a", "c"]);
  });

  it("duplicates pixels independently of the original", async () => {
    const meta = newMeta();
    await store.save(at(meta, 1), png("original"), png("thumb"));
    const copy = await store.duplicate(meta.id, "Copy");
    expect(copy).toMatchObject({ name: "Copy", mode: "coloring", templateId: "animals-cat" });
    expect(copy.id).not.toBe(meta.id);
    expect(await store.save({ ...copy, revision: copy.revision + 1 }, png("changed"))).toBe("saved");
    expect(await paintOf(copy.id)).toBe("changed");
    expect(await paintOf(meta.id)).toBe("original");
  });

  it("reports missing projects as StorageError", async () => {
    await expect(store.rename("nope", "x")).rejects.toMatchObject({ name: "StorageError", kind: "unknown" });
    await expect(store.duplicate("nope", "x")).rejects.toMatchObject({ name: "StorageError" });
  });

  it("maps a quota failure, writes nothing, and can save again afterwards", async () => {
    const meta = newMeta();
    await store.save(at(meta, 1), png("a"));
    const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore) {
      throw new DOMException("full", "QuotaExceededError");
    });
    await expect(store.save(at(meta, 2), png("b"))).rejects.toMatchObject({ kind: "quota" });
    // Deleting must work on a full disk, even though the tombstone cannot be written.
    const other = newMeta();
    await store.remove(other.id);
    expect(await store.save(at(other, 1), png("x"))).toBe("stale");
    put.mockRestore();
    expect(await paintOf(meta.id)).toBe("a");
    expect(await store.save(at(meta, 2), png("b"))).toBe("saved");
  });

  it("is atomic: a failing metadata write does not leave new pixels behind", async () => {
    const meta = newMeta();
    await store.save(at(meta, 1), png("a"));
    const original = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.name === "projects") throw new DOMException("full", "QuotaExceededError");
      return original.apply(this, args);
    });
    await expect(store.save(at(meta, 2), png("b"))).rejects.toMatchObject({ kind: "quota" });
    vi.restoreAllMocks();
    expect(await paintOf(meta.id)).toBe("a");
  });

  it("rejects with 'unavailable' without IndexedDB and recovers when it returns", async () => {
    vi.stubGlobal("indexedDB", undefined);
    await expect(store.list()).rejects.toMatchObject({ kind: "unavailable" });
    vi.unstubAllGlobals();
    expect(await store.list()).toEqual([]);
  });
});

describe("database connection", () => {
  it("creates the schema from scratch", async () => {
    await store.list();
    const db = await openDB(name);
    expect(db.version).toBe(DB_VERSION);
    expect([...db.objectStoreNames]).toEqual(["paints", "projects", "tombstones"]);
    expect([...db.transaction("projects").store.indexNames]).toEqual(["updatedAt"]);
    db.close();
  });

  it("closes when the database is deleted elsewhere and reopens on the next call", async () => {
    await store.save(at(newMeta(), 1), png("a"));
    await deleteDB(name); // Would hang if our connection stayed open.
    expect(await store.list()).toEqual([]);
  });

  it("gives way to an upgrade by a newer version of the app, then reports 'unavailable'", async () => {
    await store.list();
    const newer = await openDB(name, DB_VERSION + 1);
    await expect(store.list()).rejects.toMatchObject({ kind: "unavailable" });
    newer.close();
  });

  it("does not wait forever when another connection blocks opening, and recovers", async () => {
    const blocker = await openDB(name, DB_VERSION); // Never closes on versionchange.
    const deleting = deleteDB(name);
    const impatient = createProjectStore({ name, openTimeoutMs: 30 });
    await expect(impatient.list()).rejects.toMatchObject({ kind: "unavailable" });
    blocker.close();
    await deleting;
    expect(await impatient.list()).toEqual([]);
  });

  it("retries once on a new connection after losing it", async () => {
    const meta = newMeta();
    await store.save(at(meta, 1), png("a"));
    const lost = vi.spyOn(IDBDatabase.prototype, "transaction").mockImplementationOnce(() => {
      throw new DOMException("Connection to Indexed Database server lost", "UnknownError");
    });
    expect(await store.save(at(meta, 2), png("b"))).toBe("saved");
    expect(lost).toHaveBeenCalledTimes(2);
  });
});
