import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFERENCES, loadPreferences, savePreferences } from "@/storage";

const KEY = "tiny-canvas:preferences";
let data: Map<string, string>;

beforeEach(() => {
  data = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("preferences", () => {
  it("merges patches and clears the current project", () => {
    savePreferences({ language: "en", currentProjectId: "p1" });
    savePreferences({ size: 60 });
    expect(loadPreferences()).toEqual({ ...DEFAULT_PREFERENCES, language: "en", size: 60, currentProjectId: "p1" });
    savePreferences({ currentProjectId: undefined });
    expect(loadPreferences().currentProjectId).toBeUndefined();
  });

  it.each(["{broken", "null", "[]", "42", '"text"'])("falls back to defaults for %s", (raw) => {
    data.set(KEY, raw);
    expect(loadPreferences()).toEqual(DEFAULT_PREFERENCES);
  });

  it("replaces only the invalid fields", () => {
    data.set(
      KEY,
      JSON.stringify({ language: "fr", tool: "laser", color: "red;}", size: 1e9, sticker: "star", currentProjectId: 7, askToKeep: "no", x: 1 }),
    );
    expect(loadPreferences()).toEqual({ ...DEFAULT_PREFERENCES, sticker: "star" });
  });

  it("never throws when storage is blocked", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(() => savePreferences({ size: 10 })).not.toThrow();
    expect(loadPreferences()).toEqual(DEFAULT_PREFERENCES);
  });
});
