import { StorageError } from "./types";

function errorName(error: unknown): string {
  return typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
}

/** Maps anything thrown by IndexedDB (or by our own code) to the public error type. */
export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const name = errorName(error);
  if (name === "QuotaExceededError") {
    return new StorageError("quota", "Local storage is full", { cause: error });
  }
  // SecurityError: storage blocked by browser settings. VersionError: a newer tab upgraded the database.
  if (name === "SecurityError" || name === "VersionError") {
    return new StorageError("unavailable", "Local storage is not available", { cause: error });
  }
  return new StorageError("unknown", error instanceof Error ? error.message : "Storage failed", { cause: error });
}

/**
 * The connection died or was closing (another tab upgrading, WebKit dropping its database process
 * while the app was in the background). Worth one retry on a new connection.
 */
export function isConnectionLoss(error: unknown): boolean {
  return ["InvalidStateError", "UnknownError", "AbortError"].includes(errorName(error));
}
