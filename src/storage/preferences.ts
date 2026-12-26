import { STICKER_IDS, type ToolId } from "@/engine/types";
import type { Preferences } from "./types";

const STORAGE_KEY = "tiny-canvas:preferences";
const TOOL_IDS: readonly ToolId[] = ["pencil", "marker", "crayon", "brush", "eraser", "fill", "sticker"];
const MIN_SIZE = 4;
const MAX_SIZE = 120;
export const MAX_RECENT_COLORS = 16;

const isColor = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

export const DEFAULT_PREFERENCES: Preferences = {
  language: "th",
  tool: "marker",
  color: "#e0323c",
  size: 24,
  sticker: "heart",
  askToKeep: true,
  adult: false,
  recentColors: [],
};

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.find((item) => item === value) ?? fallback;
}

function validate(raw: unknown): Preferences {
  const input: Record<string, unknown> = typeof raw === "object" && raw !== null ? { ...raw } : {};
  const { color, size, currentProjectId } = input;
  const result: Preferences = {
    language: oneOf(input.language, ["th", "en"], DEFAULT_PREFERENCES.language),
    tool: oneOf(input.tool, TOOL_IDS, DEFAULT_PREFERENCES.tool),
    color: isColor(color) ? color : DEFAULT_PREFERENCES.color,
    size:
      typeof size === "number" && size >= MIN_SIZE && size <= MAX_SIZE ? size : DEFAULT_PREFERENCES.size,
    sticker: oneOf(input.sticker, STICKER_IDS, DEFAULT_PREFERENCES.sticker),
    askToKeep: typeof input.askToKeep === "boolean" ? input.askToKeep : DEFAULT_PREFERENCES.askToKeep,
    adult: input.adult === true,
    recentColors: Array.isArray(input.recentColors) ? input.recentColors.filter(isColor).slice(0, MAX_RECENT_COLORS) : [],
  };
  if (typeof currentProjectId === "string" && currentProjectId.length > 0 && currentProjectId.length <= 100) {
    result.currentProjectId = currentProjectId;
  }
  return result;
}

export function loadPreferences(): Preferences {
  try {
    return validate(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

/** Merges with what is stored. `{ currentProjectId: undefined }` clears it. Best effort: never throws. */
export function savePreferences(patch: Partial<Preferences>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(validate({ ...loadPreferences(), ...patch })));
  } catch {
    // Storage blocked or full: preferences simply last until the page closes.
  }
}
