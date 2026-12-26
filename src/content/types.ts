export type ColoringCategory = "animals" | "sea" | "dinosaurs" | "vehicles" | "nature" | "space" | "food" | "toys" | "people" | "thailand";
export const COLORING_CATEGORIES: readonly ColoringCategory[] = ["animals", "sea", "dinosaurs", "vehicles", "nature", "space", "food", "toys", "people", "thailand"];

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

export interface TraceExercise {
  /** e.g. "trace-circle" */
  id: string;
  category: TraceCategory;
  name: { th: string; en: string };
  svg: string;
}
