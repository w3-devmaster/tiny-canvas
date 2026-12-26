"use client";
import { useState } from "react";
import { COLORING_TEMPLATES, TRACE_EXERCISES } from "@/content";
import { COLORING_CATEGORIES, type ColoringCategory } from "@/content/types";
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
  onPick(item: { id: string; name: string }): void;
}

const CATEGORY_TINT: Record<ColoringCategory, string> = {
  animals: "#ffe3cf", dinosaurs: "#dff2d8", vehicles: "#ffeeb8", nature: "#d8f1ec", space: "#e4e0fb",
};

export function ColoringPicker({ t, language, onClose, onPick }: PickerProps) {
  const [category, setCategory] = useState<ColoringCategory>("animals");
  return (
    <Modal title={t.choosePicture} closeLabel={t.close} onClose={onClose} variant="sheet" testId="coloring-picker">
      <div className="chips" role="group" aria-label={t.choosePicture}>
        {COLORING_CATEGORIES.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={c === category} style={{ background: CATEGORY_TINT[c] }}
            data-testid={`category-${c}`} onClick={() => setCategory(c)}>{t.category[c]}</button>
        ))}
      </div>
      <div className="card-grid">
        {COLORING_TEMPLATES.filter((x) => x.category === category).map((x) => (
          <button key={x.id} type="button" className="card" data-testid={`template-${x.id}`} onClick={() => onPick({ id: x.id, name: x.name[language] })}>
            <LineArtPreview svg={x.svg} /><span>{x.name[language]}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function TracePicker({ t, language, onClose, onPick }: PickerProps) {
  return (
    <Modal title={t.chooseTrace} closeLabel={t.close} onClose={onClose} variant="sheet" testId="trace-picker">
      <div className="card-grid">
        {TRACE_EXERCISES.map((x) => (
          <button key={x.id} type="button" className="card" data-testid={`template-${x.id}`} onClick={() => onPick({ id: x.id, name: x.name[language] })}>
            <LineArtPreview svg={x.svg} /><span>{x.name[language]}</span>
          </button>
        ))}
      </div>
    </Modal>
  );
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
