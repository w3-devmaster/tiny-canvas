/** "@/pwa" exports `usePwa(): PwaState` (React hook, client only; inert in dev). */
export interface PwaState {
  /** Service worker is active and the precache completed. */
  offlineReady: boolean;
  /** A new version is waiting. Never activated automatically. */
  updateReady: boolean;
  /** Awaits `beforeReload` (flush saves); reloads only if it resolves true. */
  applyUpdate(beforeReload: () => Promise<boolean>): Promise<void>;
  /** beforeinstallprompt was captured. */
  canInstall: boolean;
  promptInstall(): Promise<void>;
  /** iOS/iPadOS Safari, not already installed: show Add to Home Screen instructions. */
  showIosHint: boolean;
  isStandalone: boolean;
}
