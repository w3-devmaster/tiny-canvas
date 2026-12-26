export type ColoringCategory = "animals" | "dinosaurs" | "vehicles" | "nature" | "space";
export const COLORING_CATEGORIES: readonly ColoringCategory[] = ["animals", "dinosaurs", "vehicles", "nature", "space"];

/** `svg` is SVG children markup in a 1600x1200 viewBox. See LineArt in engine/types. */
export interface ColoringTemplate {
  /** e.g. "animals-cat" */
  id: string;
  category: ColoringCategory;
  name: { th: string; en: string };
  svg: string;
}

export interface TraceExercise {
  /** e.g. "trace-circle" */
  id: string;
  name: { th: string; en: string };
  svg: string;
}

/**
 * "@/content" exports:
 *   COLORING_TEMPLATES: readonly ColoringTemplate[]
 *   TRACE_EXERCISES: readonly TraceExercise[]
 *   getTemplate(id): ColoringTemplate | undefined
 *   getExercise(id): TraceExercise | undefined
 *   getLineArt(templateId): LineArt | undefined   (outline for templates, guide for exercises)
 */
