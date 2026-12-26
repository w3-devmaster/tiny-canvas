import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from "idb";
import { isConnectionLoss, toStorageError } from "./errors";
import { StorageError, type ProjectMeta } from "./types";

export const DB_NAME = "tiny-canvas";
export const DB_VERSION = 1;

/** Older iOS WebKit is unreliable with Blobs in IndexedDB, so bytes are stored as an ArrayBuffer. */
export interface StoredImage {
  data: ArrayBuffer;
  type: string;
}

export type ProjectRecord = Omit<ProjectMeta, "thumbnailBlob"> & { thumbnail?: StoredImage };

export interface PaintRecord {
  id: string;
  revision: number;
  blob: StoredImage;
}

export interface TinyCanvasDB extends DBSchema {
  projects: { key: string; value: ProjectRecord; indexes: { updatedAt: number } };
  paints: { key: string; value: PaintRecord };
  /** Ids of deleted projects, so that no tab can resurrect one with a late save. */
  tombstones: { key: string; value: { id: string; deletedAt: number } };
}

type UpgradeTx = IDBPTransaction<TinyCanvasDB, StoreNames<TinyCanvasDB>[], "versionchange">;

/**
 * Incremental migrations: each case upgrades FROM that version and falls through to the next.
 * To change the schema, raise DB_VERSION and add a case. Never edit a released one.
 * `tx` gives later migrations access to existing records.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function migrate(db: IDBPDatabase<TinyCanvasDB>, oldVersion: number, tx: UpgradeTx): void {
  switch (oldVersion) {
    case 0: {
      db.createObjectStore("projects", { keyPath: "id" }).createIndex("updatedAt", "updatedAt");
      db.createObjectStore("paints", { keyPath: "id" });
      db.createObjectStore("tombstones", { keyPath: "id" });
    }
    // falls through
    default:
  }
}

export interface DatabaseOptions {
  name?: string;
  /** How long to wait for another tab that blocks an upgrade. */
  blockedTimeoutMs?: number;
  /** WebKit has had bugs where open() never settles; do not leave the UI waiting forever. */
  openTimeoutMs?: number;
}

/** Owns the connection: opens lazily, gives way to upgrades in other tabs, reopens after a loss. */
export class Database {
  private connection?: Promise<IDBPDatabase<TinyCanvasDB>>;
  private blockedSince?: Promise<never>;

  constructor(private readonly options: DatabaseOptions = {}) {}

  /**
   * Runs `work` with an open connection and retries once if the connection was lost.
   * `isRetry` is true the second time: the first attempt may have been committed after all.
   */
  async run<T>(work: (db: IDBPDatabase<TinyCanvasDB>, isRetry: boolean) => Promise<T>): Promise<T> {
    for (let isRetry = false; ; isRetry = true) {
      const connection = this.open();
      const db = await this.withDeadline(connection);
      try {
        return await work(db, isRetry);
      } catch (error) {
        if (isRetry || !isConnectionLoss(error)) throw toStorageError(error);
        this.forget(connection);
        db.close();
      }
    }
  }

  private open(): Promise<IDBPDatabase<TinyCanvasDB>> {
    if (this.connection) return this.connection;
    const connection = this.connect();
    this.connection = connection;
    // A failed open must not be cached, or storage could never recover.
    connection.catch(() => this.forget(connection));
    return connection;
  }

  private async connect(): Promise<IDBPDatabase<TinyCanvasDB>> {
    try {
      // Merely reading `indexedDB` can throw where storage is blocked.
      if (typeof indexedDB === "undefined" || !indexedDB) throw new Error("IndexedDB is missing");
      let reportBlocked: (error: StorageError) => void = () => {};
      this.blockedSince = new Promise<never>((_, reject) => (reportBlocked = reject));
      this.blockedSince.catch(() => {});
      const db = await openDB<TinyCanvasDB>(this.options.name ?? DB_NAME, DB_VERSION, {
        upgrade: (database, oldVersion, _newVersion, tx) => migrate(database, oldVersion, tx),
        blocked: () => {
          const error = new StorageError("unavailable", "Another tab is blocking the storage upgrade");
          setTimeout(() => reportBlocked(error), this.options.blockedTimeoutMs ?? 2000);
        },
        blocking: (_current, _blocked, event) => {
          // Another tab wants to upgrade or delete the database: give way, reopen on next use.
          this.connection = undefined;
          (event.target as IDBDatabase).close();
        },
        terminated: () => {
          this.connection = undefined;
        },
      });
      return db;
    } catch (error) {
      const mapped = toStorageError(error);
      throw mapped.kind === "unknown"
        ? new StorageError("unavailable", "Local storage could not be opened", { cause: error })
        : mapped;
    }
  }

  private forget(connection: Promise<IDBPDatabase<TinyCanvasDB>>): void {
    if (this.connection === connection) this.connection = undefined;
  }

  /** On timeout the pending open stays cached: if it succeeds later, the next call uses it. */
  private async withDeadline<T>(opening: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new StorageError("unavailable", "Local storage did not respond")),
        this.options.openTimeoutMs ?? 10_000,
      );
    });
    try {
      return await Promise.race([opening, deadline, ...(this.blockedSince ? [this.blockedSince] : [])]);
    } finally {
      clearTimeout(timer);
    }
  }
}
