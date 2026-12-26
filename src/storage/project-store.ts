import type { IDBPTransaction, StoreNames } from "idb";
import { Database, type DatabaseOptions, type ProjectRecord, type StoredImage, type TinyCanvasDB } from "./database";
import { toStorageError } from "./errors";
import { SCHEMA_VERSION, StorageError, type ProjectMeta, type ProjectStore } from "./types";

const ALL_STORES = ["projects", "paints", "tombstones"] as const satisfies StoreNames<TinyCanvasDB>[];
/** Long enough that no tab can still be holding an unsaved copy of the project. */
const TOMBSTONE_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** crypto.randomUUID only exists in secure contexts (not on http://192.168.x.x during device testing). */
function createId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function encode(blob: Blob): Promise<StoredImage> {
  return { data: await blob.arrayBuffer(), type: blob.type };
}

function decode(image: StoredImage): Blob {
  return new Blob([image.data], { type: image.type });
}

function toMeta({ thumbnail, ...meta }: ProjectRecord): ProjectMeta {
  return thumbnail ? { ...meta, thumbnailBlob: decode(thumbnail) } : meta;
}

/**
 * Runs `work` and waits for the commit; if `work` fails nothing is written.
 * `work` may await nothing but requests of this transaction, or it would auto-commit early.
 */
async function commit<T, Names extends ArrayLike<StoreNames<TinyCanvasDB>>>(
  tx: IDBPTransaction<TinyCanvasDB, Names, "readwrite">,
  work: () => Promise<T>,
): Promise<T> {
  // A quota failure may only surface on commit, so always await `done`. The no-op handler avoids an
  // unhandled rejection when `work` fails first.
  tx.done.catch(() => {});
  try {
    const result = await work();
    await tx.done;
    return result;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already finished or aborted.
    }
    throw error;
  }
}

export function createProjectStore(options: DatabaseOptions = {}): ProjectStore {
  const database = new Database(options);
  /** Covers this tab even if a tombstone could not be written; the object store covers other tabs. */
  const removedIds = new Set<string>();

  return {
    createMeta(input) {
      const now = Date.now();
      return { ...input, id: createId(), schemaVersion: SCHEMA_VERSION, createdAt: now, updatedAt: now, revision: 0 };
    },

    async list() {
      const records = await database.run((db) => db.getAllFromIndex("projects", "updatedAt"));
      return records.reverse().map(toMeta);
    },

    async load(id) {
      const [record, paint] = await database.run((db) => {
        const tx = db.transaction(["projects", "paints"]);
        return Promise.all([tx.objectStore("projects").get(id), tx.objectStore("paints").get(id), tx.done]);
      });
      if (!record) return undefined;
      return { meta: toMeta(record), paint: paint && decode(paint.blob) };
    },

    async save(meta, paint, thumbnail) {
      if (removedIds.has(meta.id)) return "stale";
      const { thumbnailBlob, ...fields } = meta;
      const newThumbnail = thumbnail ?? thumbnailBlob;
      // Convert before opening the transaction: it cannot stay alive across this await.
      const [paintImage, thumbnailImage] = await Promise.all([
        encode(paint),
        newThumbnail && encode(newThumbnail),
      ]).catch((error: unknown) => {
        throw toStorageError(error);
      });

      return database.run((db, isRetry) => {
        const tx = db.transaction(ALL_STORES, "readwrite");
        return commit(tx, async () => {
          const projects = tx.objectStore("projects");
          const [stored, tombstone] = await Promise.all([
            projects.get(meta.id),
            tx.objectStore("tombstones").get(meta.id),
          ]);
          if (tombstone || removedIds.has(meta.id)) return "stale";
          if (stored && stored.revision >= meta.revision) {
            const alreadyWritten =
              isRetry && stored.revision === meta.revision && stored.updatedAt === meta.updatedAt;
            return alreadyWritten ? "saved" : "stale";
          }
          const image = thumbnailImage ?? stored?.thumbnail;
          await Promise.all([
            projects.put({ ...fields, name: stored?.name ?? meta.name, ...(image && { thumbnail: image }) }),
            tx.objectStore("paints").put({ id: meta.id, revision: meta.revision, blob: paintImage }),
          ]);
          return "saved";
        });
      });
    },

    // Leaves revision and updatedAt alone: the pixels did not change, and an open editor stays valid.
    async rename(id, name) {
      await database.run((db) => {
        const tx = db.transaction("projects", "readwrite");
        return commit(tx, async () => {
          const record = await tx.store.get(id);
          if (!record) throw new StorageError("unknown", "Project not found");
          await tx.store.put({ ...record, name });
        });
      });
    },

    async duplicate(id, newName) {
      const now = Date.now();
      const newId = createId();
      const copy = await database.run((db) => {
        const tx = db.transaction(["projects", "paints"], "readwrite");
        return commit(tx, async () => {
          const [record, paint] = await Promise.all([
            tx.objectStore("projects").get(id),
            tx.objectStore("paints").get(id),
          ]);
          if (!record) throw new StorageError("unknown", "Project not found");
          const duplicate: ProjectRecord = { ...record, id: newId, name: newName, createdAt: now, updatedAt: now };
          await Promise.all([
            tx.objectStore("projects").put(duplicate),
            paint && tx.objectStore("paints").put({ ...paint, id: newId }),
          ]);
          return duplicate;
        });
      });
      return toMeta(copy);
    },

    async remove(id) {
      const removeOnce = (withTombstone: boolean) =>
        database.run((db) => {
          const tx = db.transaction(ALL_STORES, "readwrite");
          return commit(tx, async () => {
            const tombstones = tx.objectStore("tombstones");
            const [, , known] = await Promise.all([
              tx.objectStore("projects").delete(id),
              tx.objectStore("paints").delete(id),
              tombstones.getAll(),
            ]);
            if (!withTombstone) return;
            const now = Date.now();
            await Promise.all([
              ...known.filter((t) => now - t.deletedAt > TOMBSTONE_TTL_MS).map((t) => tombstones.delete(t.id)),
              tombstones.put({ id, deletedAt: now }),
            ]);
          });
        });
      try {
        await removeOnce(true);
      } catch (error) {
        // On a full disk even the tombstone may not fit, yet deleting is how the user frees space.
        if (toStorageError(error).kind !== "quota") throw error;
        await removeOnce(false);
      }
      removedIds.add(id);
    },
  };
}
