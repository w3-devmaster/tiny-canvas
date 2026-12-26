import type { LineArt } from "@/engine/types";
import { ANIMALS } from "./animals";
import { DINOSAURS } from "./dinosaurs";
import { VEHICLES } from "./vehicles";
import { NATURE } from "./nature";
import { SPACE } from "./space";
import { TRACE_EXERCISES } from "./trace";
import type { ColoringTemplate, TraceExercise } from "./types";

export * from "./types";
export { TRACE_EXERCISES };

export const COLORING_TEMPLATES: readonly ColoringTemplate[] = [...ANIMALS, ...DINOSAURS, ...VEHICLES, ...NATURE, ...SPACE];

export const getTemplate = (id: string): ColoringTemplate | undefined => COLORING_TEMPLATES.find((t) => t.id === id);

export const getExercise = (id: string): TraceExercise | undefined => TRACE_EXERCISES.find((e) => e.id === id);

/** Outline for a colouring template, guide for a trace exercise. */
export function getLineArt(templateId: string): LineArt | undefined {
  const template = getTemplate(templateId);
  if (template) return { kind: "outline", svg: template.svg };
  const exercise = getExercise(templateId);
  return exercise && { kind: "guide", svg: exercise.svg };
}
