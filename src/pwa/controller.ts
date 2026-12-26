import { BASE_PATH } from "@/config/app";
import { isIosSafari } from "./platform";
import type { PwaState } from "./types";

type Snapshot = Omit<PwaState, "applyUpdate" | "promptInstall">;

/** Not in lib.dom: Chromium only. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

const UPDATE_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const ACTIVATION_TIMEOUT_MS = 10_000;

export const INERT_SNAPSHOT: Snapshot = {
  offlineReady: false,
  updateReady: false,
  canInstall: false,
  showIosHint: false,
  isStandalone: false,
};

/**
 * Framework-free store behind usePwa().
 *
 * Reload policy: only the tab where the user pressed "update" reloads, and only after its drawing
 * was saved. The new worker takes control of the other tabs too, but they are left running: the
 * worker keeps the previous version's cache while they are open (see scripts/sw.template.js), and
 * they show `updateReady` so that they can reload when it suits them.
 */
export function createPwaController(win: Window, reload: () => void = () => win.location.reload()) {
  const container = "serviceWorker" in win.navigator ? win.navigator.serviceWorker : undefined;
  const listeners = new Set<() => void>();
  let snapshot = INERT_SNAPSHOT;
  let registration: ServiceWorkerRegistration | undefined;
  let installEvent: BeforeInstallPromptEvent | undefined;
  /** Another tab activated a new version; this one still runs the old code. */
  let superseded = false;
  let applying = false;
  let onActivated: (() => void) | undefined;
  let lastCheck = 0;

  function update(patch: Partial<Snapshot>): void {
    const keys = Object.keys(patch) as (keyof Snapshot)[];
    if (keys.every((key) => snapshot[key] === patch[key])) return;
    snapshot = { ...snapshot, ...patch };
    listeners.forEach((listener) => listener());
  }

  function refresh(): void {
    update({
      // Activated implies installed, which implies that the whole precache succeeded.
      offlineReady: registration?.active?.state === "activated",
      // On a first visit a worker passes through "waiting" without an active one: not an update.
      updateReady: superseded || !!(registration?.waiting && registration.active),
    });
  }

  function watch(worker: ServiceWorker | null): void {
    worker?.addEventListener("statechange", refresh);
  }

  async function register(sw: ServiceWorkerContainer): Promise<void> {
    let hadController = !!sw.controller;
    // This page came from the current version, so caches kept for older tabs may be disposable.
    sw.controller?.postMessage({ type: "CLEAN_UP" });
    sw.addEventListener("controllerchange", () => {
      if (onActivated) onActivated();
      else if (hadController) superseded = true;
      hadController = true;
      refresh();
    });
    try {
      registration = await sw.register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/`, updateViaCache: "none" });
    } catch {
      return; // Private mode, blocked storage, offline: the app works without it.
    }
    lastCheck = Date.now();
    registration.addEventListener("updatefound", () => {
      watch(registration?.installing ?? null);
      refresh();
    });
    [registration.installing, registration.waiting, registration.active].forEach(watch);
    refresh();
    win.document.addEventListener("visibilitychange", () => {
      if (win.document.visibilityState !== "visible") return;
      if (Date.now() - lastCheck < UPDATE_CHECK_INTERVAL_MS) return;
      lastCheck = Date.now();
      registration?.update().catch(() => {}); // Offline.
    });
  }

  /** Resolves true once the waiting worker controls this page. */
  function activate(worker: ServiceWorker): Promise<boolean> {
    return new Promise((resolve) => {
      const finish = (activated: boolean) => {
        clearTimeout(timer);
        onActivated = undefined;
        resolve(activated);
      };
      const timer = setTimeout(() => finish(false), ACTIVATION_TIMEOUT_MS);
      onActivated = () => finish(true);
      worker.postMessage({ type: "SKIP_WAITING" });
    });
  }

  return {
    getSnapshot: () => snapshot,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** Call once. */
    start(): void {
      const standalone = win.matchMedia("(display-mode: standalone)");
      const updateStandalone = () => {
        const isStandalone =
          standalone.matches || (win.navigator as Navigator & { standalone?: boolean }).standalone === true;
        update({ isStandalone, showIosHint: !isStandalone && isIosSafari(win.navigator) });
      };
      updateStandalone();
      standalone.addEventListener("change", updateStandalone);

      win.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault(); // The app shows its own button instead of the browser's banner.
        installEvent = event as BeforeInstallPromptEvent;
        update({ canInstall: true });
      });
      win.addEventListener("appinstalled", () => {
        installEvent = undefined;
        update({ canInstall: false });
      });

      if (!container) return;
      // Precaching must not compete with the first load.
      if (win.document.readyState === "complete") void register(container);
      else win.addEventListener("load", () => void register(container), { once: true });
    },

    async applyUpdate(beforeReload: () => Promise<boolean>): Promise<void> {
      if (applying || !snapshot.updateReady) return;
      applying = true;
      try {
        if (!(await beforeReload())) return;
        const waiting = registration?.waiting;
        if (waiting) {
          if (!(await activate(waiting))) return;
          superseded = true; // True until the reload, and still true if it is declined below.
          refresh();
          // Something may have been drawn while the worker was activating.
          if (!(await beforeReload())) return;
        }
        reload();
      } catch {
        // beforeReload failed: treat as "not saved" and keep the page.
      } finally {
        applying = false;
      }
    },

    async promptInstall(): Promise<void> {
      const event = installEvent;
      if (!event) return;
      installEvent = undefined; // Usable once; the browser fires a new event if it may ask again.
      update({ canInstall: false });
      await event.prompt().catch(() => {});
    },
  };
}
