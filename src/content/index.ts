import type { LineArt } from "@/engine/types";
import { ANIMALS } from "./animals";
import { DINOSAURS } from "./dinosaurs";
import { VEHICLES } from "./vehicles";
import { NATURE } from "./nature";
import { SPACE } from "./space";
import { BASIC_TRACES } from "./trace";
import { ENGLISH_TRACES } from "./trace-english";
import { MORE_TRACES } from "./trace-more";
import { THAI_TRACES } from "./trace-thai";
import { PACK as ANIMALS_PACK } from "./pack/animals";
import { PACK as SEA_PACK } from "./pack/sea";
import { PACK as DINOSAURS_PACK } from "./pack/dinosaurs";
import { PACK as VEHICLES_PACK } from "./pack/vehicles";
import { PACK as NATURE_PACK } from "./pack/nature";
import { PACK as SPACE_PACK } from "./pack/space";
import { PACK as FOOD_PACK } from "./pack/food";
import { PACK as TOYS_PACK } from "./pack/toys";
import { PACK as PEOPLE_PACK } from "./pack/people";
import { PACK as THAILAND_PACK } from "./pack/thailand";
import type { ColoringTemplate, TraceExercise } from "./types";

export * from "./types";

export const COLORING_TEMPLATES: readonly ColoringTemplate[] = [
  ...ANIMALS, ...DINOSAURS, ...VEHICLES, ...NATURE, ...SPACE,
  ...ANIMALS_PACK, ...SEA_PACK, ...DINOSAURS_PACK, ...VEHICLES_PACK, ...NATURE_PACK, ...SPACE_PACK, ...FOOD_PACK, ...TOYS_PACK, ...PEOPLE_PACK, ...THAILAND_PACK,
];

export const TRACE_EXERCISES: readonly TraceExercise[] = [...BASIC_TRACES, ...MORE_TRACES, ...THAI_TRACES, ...ENGLISH_TRACES];

export const getTemplate = (id: string): ColoringTemplate | undefined => COLORING_TEMPLATES.find((t) => t.id === id);

export const getExercise = (id: string): TraceExercise | undefined => TRACE_EXERCISES.find((e) => e.id === id);

/** Outline for a colouring template, guide for a trace exercise. */
export function getLineArt(templateId: string): LineArt | undefined {
  const template = getTemplate(templateId);
  if (template) return { kind: "outline", svg: template.svg };
  const exercise = getExercise(templateId);
  return exercise && { kind: "guide", svg: exercise.svg };
}
