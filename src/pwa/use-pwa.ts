"use client";

import { useMemo, useSyncExternalStore } from "react";
import { createPwaController, INERT_SNAPSHOT } from "./controller";
import type { PwaState } from "./types";

/**
 * One controller per page, created when this module loads: StrictMode and remounts cannot register
 * twice, and `beforeinstallprompt`, which may fire before React hydrates, is not missed.
 */
const controller =
  process.env.NODE_ENV === "production" && typeof window !== "undefined" ? createPwaController(window) : undefined;
controller?.start();

const subscribe = controller?.subscribe ?? (() => () => {});
const getSnapshot = controller?.getSnapshot ?? (() => INERT_SNAPSHOT);
const getServerSnapshot = () => INERT_SNAPSHOT;
const applyUpdate: PwaState["applyUpdate"] = async (beforeReload) => controller?.applyUpdate(beforeReload);
const promptInstall: PwaState["promptInstall"] = async () => controller?.promptInstall();

export function usePwa(): PwaState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  return useMemo(() => ({ ...snapshot, applyUpdate, promptInstall }), [snapshot]);
}
