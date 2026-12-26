"use client";
import { useState } from "react";
import { COLORING_TEMPLATES, TRACE_EXERCISES } from "@/content";
import { COLORING_CATEGORIES, TRACE_CATEGORIES, type ColoringCategory, type TraceCategory } from "@/content/types";
import type { Orientation } from "@/engine/types";
import type { Strings } from "@/i18n/strings";
import type { Language } from "@/storage/types";
import { Modal } from "./modal";

/** Markup comes only from the art bundled with the app, never from users. */
function LineArtPreview({ svg }: { svg: string }) {
  return <svg viewBox="0 0 1600 1200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

interface PickerProps {
  t: Strings; language: Language; onClose(): void;
  /** Page being drawn on: the picker opens at its category, so the next letter is one tap away. */
  currentId?: string;
  onPick(item: { id: string; name: string }): void;
}

interface CategoryPickerProps<C extends string> extends PickerProps {
  title: string; testId: string;
  categories: readonly C[];
  labels: Record<C, string>;
  tints: Record<C, string>;
  items: readonly { id: string; category: C; name: Record<Language, string>; svg: string }[];
}

function CategoryPicker<C extends string>({ t, language, onClose, currentId, onPick, title, testId, categories, labels, tints, items }: CategoryPickerProps<C>) {
  const [category, setCategory] = useState<C>(() => items.find((x) => x.id === currentId)?.category ?? categories[0]);
  return (
    <Modal title={title} closeLabel={t.close} onClose={onClose} variant="sheet" testId={testId}>
      <div className="chips" role="group" aria-label={title}>
        {categories.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={c === category} style={{ background: tints[c] }}
            data-testid={`category-${c}`} onClick={() => setCategory(c)}>{labels[c]}</button>
        ))}
      </div>
      <div className="card-grid">
        {items.filter((x) => x.category === category).map((x) => (
          <button key={x.id} type="button" className="card" aria-current={x.id === currentId ? "true" : undefined} data-testid={`template-${x.id}`}
            onClick={() => onPick({ id: x.id, name: x.name[language] })}>
            <LineArtPreview svg={x.svg} /><span>{x.name[language]}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

const COLORING_TINT: Record<ColoringCategory, string> = {
  animals: "#ffe3cf", sea: "#d3ecfb", dinosaurs: "#dff2d8", vehicles: "#ffeeb8", nature: "#d8f1ec",
  space: "#e4e0fb", food: "#ffdbe0", toys: "#fbe4f5", people: "#f6e6d2", thailand: "#e9efc0",
};
const TRACE_TINT: Record<TraceCategory, string> = {
  lines: "#d3f0d9", shapes: "#ffeeb8", numbers: "#d3ecfb", thai: "#ffdbe0", english: "#e4e0fb",
};

export function ColoringPicker(props: PickerProps) {
  const { t } = props;
  return <CategoryPicker {...props} title={t.choosePicture} testId="coloring-picker" categories={COLORING_CATEGORIES} labels={t.category} tints={COLORING_TINT} items={COLORING_TEMPLATES} />;
}

export function TracePicker(props: PickerProps) {
  const { t } = props;
  return <CategoryPicker {...props} title={t.chooseTrace} testId="trace-picker" categories={TRACE_CATEGORIES} labels={t.traceCategory} tints={TRACE_TINT} items={TRACE_EXERCISES} />;
}

const PAPER: Record<Orientation, string> = { landscape: "h-18 w-24", portrait: "h-24 w-18", square: "h-21 w-21" };

export function PaperPicker({ t, onClose, onPick }: { t: Strings; onClose(): void; onPick(o: Orientation): void }) {
  return (
    <Modal title={t.chooseShape} closeLabel={t.close} onClose={onClose} testId="paper-picker">
      <div className="grid grid-cols-3 gap-3">
        {(Object.keys(PAPER) as Orientation[]).map((o) => (
          <button key={o} type="button" className="paper-choice" data-testid={`paper-${o}`} onClick={() => onPick(o)}>
            <span className="grid h-26 place-items-center"><span className={`paper ${PAPER[o]}`} /></span>
            {t.orientation[o]}
          </button>
        ))}
      </div>
    </Modal>
  );
}
