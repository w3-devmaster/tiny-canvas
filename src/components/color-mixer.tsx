"use client";
import { useState, type CSSProperties, type PointerEvent } from "react";
import { hexToHsv, hsvToHex, shadesOf, type Hsv } from "@/config/hsv";
import type { Strings } from "@/i18n/strings";
import { Modal } from "./modal";

interface Props { t: Strings; color: string; recent: readonly string[]; onClose(): void; onPick(color: string): void }

/** Every colour a screen can show. The sliders do the same as the plane, for keyboards and screen readers. */
export function ColorMixer({ t, color, recent, onClose, onPick }: Props) {
  // Kept as HSV, so that the hue survives a trip through grey or black.
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color));
  const [typed, setTyped] = useState<string>();
  const hex = hsvToHex(hsv);
  const change = (patch: Partial<Hsv>) => { setTyped(undefined); setHsv((old) => ({ ...old, ...patch })); };
  const choose = (next: string) => {
    const to = hexToHsv(next);
    change(to.s === 0 ? { ...to, h: hsv.h } : to);
  };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === "pointerdown") e.currentTarget.setPointerCapture(e.pointerId);
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const part = (at: number, size: number) => Math.min(1, Math.max(0, at / size));
    change({ s: part(e.clientX - box.left, box.width), v: 1 - part(e.clientY - box.top, box.height) });
  };
  const type = (text: string) => {
    const code = text.trim().replace(/^#?/, "#").toLowerCase();
    if (/^#[0-9a-f]{6}$/.test(code)) choose(code);
    setTyped(text);
  };
  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  const sliders = [
    { key: "h", label: t.hue, max: 360, step: 0.5, track: "linear-gradient(to right,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)" },
    { key: "s", label: t.saturation, max: 1, step: 0.002, track: `linear-gradient(to right,${hsvToHex({ ...hsv, s: 0 })},${hsvToHex({ ...hsv, s: 1 })})` },
    { key: "v", label: t.lightness, max: 1, step: 0.002, track: `linear-gradient(to right,#000,${hsvToHex({ ...hsv, v: 1 })})` },
  ] as const;
  const swatches = (label: string, colors: readonly string[], testId: string) => (
    <div>
      <p className="mb-1 text-sm">{label}</p>
      <div className="mix-swatches" role="group" aria-label={label} data-testid={testId}>
        {colors.map((c, i) => <button key={`${c}-${i}`} type="button" aria-label={c} aria-pressed={c === hex} style={{ background: c }} onClick={() => choose(c)} />)}
      </div>
    </div>
  );

  return (
    <Modal title={t.mixTitle} closeLabel={t.close} onClose={onClose} testId="color-mixer">
      <div className="grid gap-3">
        <div className="mix-plane" data-testid="mix-plane" aria-hidden="true" onPointerDown={drag} onPointerMove={drag}
          style={{ backgroundColor: pure }}>
          <i style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
        </div>
        {sliders.map(({ key, label, max, step, track }) => (
          <label key={key} className="mix-slider">
            <span>{label}</span>
            <input type="range" min={0} max={max} step={step} value={hsv[key]} data-testid={`mix-${key}`} style={{ "--track": track } as CSSProperties}
              onChange={(e) => change({ [key]: Number(e.target.value) })} />
          </label>
        ))}
        {swatches(t.shades, shadesOf(hsv), "mix-shades")}
        {recent.length > 0 && swatches(t.recentColors, recent, "mix-recent")}
        <div className="flex items-center gap-3">
          <span className="mix-preview" style={{ background: `linear-gradient(to right,${color} 50%,${hex} 50%)` }} />
          <input className="field w-32 min-w-0" aria-label={t.hexCode} data-testid="mix-hex" value={typed ?? hex} maxLength={7} autoCapitalize="off" autoCorrect="off" spellCheck={false}
            onChange={(e) => type(e.target.value)} onBlur={() => setTyped(undefined)} />
          <button type="button" className="btn btn-primary ml-auto" data-testid="mix-use" onClick={() => onPick(hex)}>{t.useColor}</button>
        </div>
      </div>
    </Modal>
  );
}
