import type { Orientation } from "@/engine/types";

export type ColoringCategory = "animals" | "sea" | "dinosaurs" | "vehicles" | "nature" | "space" | "food" | "toys" | "people" | "thailand";
export const COLORING_CATEGORIES: readonly ColoringCategory[] = ["animals", "sea", "dinosaurs", "vehicles", "nature", "space", "food", "toys", "people", "thailand"];

export type AdultCategory = "wildlife" | "waterfalls" | "ocean" | "flowers" | "wings" | "stars" | "scenery" | "siam" | "buildings" | "mandala";
export const ADULT_CATEGORIES: readonly AdultCategory[] = ["wildlife", "waterfalls", "ocean", "flowers", "wings", "stars", "scenery", "siam", "buildings", "mandala"];

export type TraceCategory = "lines" | "shapes" | "numbers" | "thai" | "english";
export const TRACE_CATEGORIES: readonly TraceCategory[] = ["lines", "shapes", "numbers", "thai", "english"];

/** `svg` is SVG children markup in a 1600x1200 viewBox. See LineArt in engine/types. */
export interface ColoringTemplate {
  /** e.g. "animals-cat"; starts with the category */
  id: string;
  category: ColoringCategory;
  name: { th: string; en: string };
  svg: string;
}

/** Pictures the owner drops into my-art/; listed in both modes. */
export const MINE = "mine";

/** Detailed page for grown-ups: public/art/<id>.svg, loaded when opened, and <id>.webp for the picker. */
export interface AdultTemplate<C = AdultCategory> {
  /** e.g. "mandala-lotus"; starts with the category */
  id: string;
  category: C;
  orientation: Orientation;
  name: { th: string; en: string };
  /** Of this picture alone; otherwise ADULT_ART_VERSION counts. */
  version?: string;
}

export type MyTemplate = AdultTemplate<typeof MINE>;

export interface TraceExercise {
  /** e.g. "trace-circle" */
  id: string;
  category: TraceCategory;
  name: { th: string; en: string };
  svg: string;
}
