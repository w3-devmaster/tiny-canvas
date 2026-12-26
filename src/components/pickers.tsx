"use client";
import { Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ADULT_TEMPLATES, adultArtUrl, COLORING_TEMPLATES, MY_TEMPLATES, TRACE_EXERCISES } from "@/content";
import { ADULT_CATEGORIES, COLORING_CATEGORIES, MINE, TRACE_CATEGORIES, type AdultCategory, type ColoringCategory, type TraceCategory } from "@/content/types";
import type { Orientation } from "@/engine/types";
import type { Strings } from "@/i18n/strings";
import type { Language } from "@/storage/types";
import { Modal } from "./modal";

/** Markup comes only from the art bundled with the app, never from users. */
function LineArtPreview({ svg }: { svg: string }) {
  return <svg viewBox="0 0 1600 1200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** On/off control; the label is part of the button. */
export function Switch({ on, label, testId, icon, className, onChange }: { on: boolean; label: string; testId: string; icon?: ReactNode; className: string; onChange(on: boolean): void }) {
  return (
    <button type="button" className={className} role="switch" aria-checked={on} data-testid={testId} onClick={() => onChange(!on)}>
      {icon}{label}<i className="switch" aria-hidden />
    </button>
  );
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
  items: readonly { id: string; category: C; name: Record<Language, string>; svg?: string }[];
  /** Above the categories. */
  top?: ReactNode;
}

/** Up to this many pictures are shown together, without categories. */
const SHORT_LIST = 12;

function CategoryPicker<C extends string>({ t, language, onClose, currentId, onPick, title, testId, categories, labels, tints, items, top }: CategoryPickerProps<C>) {
  const short = items.length <= SHORT_LIST;
  const filled = categories.filter((c) => items.some((x) => x.category === c));
  const [category, setCategory] = useState<C>(() => items.find((x) => x.id === currentId)?.category ?? filled[0]);
  return (
    <Modal title={title} closeLabel={t.close} onClose={onClose} variant="sheet" testId={testId}>
      {top}
      {!short && <div className="chips" role="group" aria-label={title}>
        {filled.map((c) => (
          <button key={c} type="button" className="chip" aria-pressed={c === category} style={{ background: tints[c] }}
            data-testid={`category-${c}`} onClick={() => setCategory(c)}>{labels[c]}</button>
        ))}
      </div>}
      <div className="card-grid">
        {items.filter((x) => short || x.category === category).map((x) => (
          <button key={x.id} type="button" className="card" aria-current={x.id === currentId ? "true" : undefined} data-testid={`template-${x.id}`}
            onClick={() => onPick({ id: x.id, name: x.name[language] })}>
            {x.svg ? <LineArtPreview svg={x.svg} /> : (
              <span className="thumb">
                {/* eslint-disable-next-line @next/next/no-img-element -- static export, already small */}
                <img src={adultArtUrl(x.id, "webp")} alt="" loading="lazy" draggable={false} />
              </span>
            )}
            <span>{x.name[language]}</span>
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

const ADULT_TINT: Record<AdultCategory, string> = {
  mandala: "#e4e0fb", stars: "#d3ecfb", flowers: "#ffdbe0", wildlife: "#ffe3cf", ocean: "#d8f1ec",
  wings: "#fbe4f5", scenery: "#dff2d8", buildings: "#f6e6d2", siam: "#ffeeb8", waterfalls: "#e9efc0",
};

const MINE_TINT = "#dfe8f5";

export function ColoringPicker({ adult, onAdult, ...props }: PickerProps & { adult: boolean; onAdult(on: boolean): void }) {
  const { t } = props;
  const top = (
    <div className="mb-3">
      <Switch className="row w-full" on={adult} label={t.adultMode} testId="picker-adult" icon={<Sparkles aria-hidden />} onChange={onAdult} />
      <p className="mt-1 px-1 text-sm">{t.adultHint}</p>
    </div>
  );
  const mine = MY_TEMPLATES.length ? [MINE] as const : [];
  // Different keys: each list remembers its own category.
  if (adult) return <CategoryPicker<AdultCategory | typeof MINE> key="adult" {...props} top={top} title={t.choosePicture} testId="coloring-picker" categories={[...ADULT_CATEGORIES, ...mine]} labels={{ ...t.adultCategory, mine: t.morePictures }} tints={{ ...ADULT_TINT, mine: MINE_TINT }} items={[...ADULT_TEMPLATES, ...MY_TEMPLATES]} />;
  return <CategoryPicker<ColoringCategory | typeof MINE> key="kids" {...props} top={top} title={t.choosePicture} testId="coloring-picker" categories={[...COLORING_CATEGORIES, ...mine]} labels={{ ...t.category, mine: t.morePictures }} tints={{ ...COLORING_TINT, mine: MINE_TINT }} items={[...COLORING_TEMPLATES, ...MY_TEMPLATES]} />;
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
