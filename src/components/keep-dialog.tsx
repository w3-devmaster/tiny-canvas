"use client";
import { useState } from "react";
import type { Strings } from "@/i18n/strings";
import { Modal } from "./modal";
import type { KeepAnswer } from "./studio-controller";

interface Props {
  t: Strings;
  /** The picture did not exist before this visit: not keeping it removes it altogether. */
  isNew: boolean;
  onAnswer(answer: KeepAnswer, remember: boolean): void;
}

/** Shown when leaving a picture that was painted on. */
export function KeepDialog({ t, isNew, onAnswer }: Props) {
  const [remember, setRemember] = useState(false);
  return (
    <Modal title={t.keepTitle} closeLabel={t.close} onClose={() => onAnswer("stay", false)} testId="keep-dialog">
      <p className="mb-4">{isNew ? t.keepBodyNew : t.keepBodyChanged}</p>
      <label className="row mb-5">
        <input type="checkbox" className="size-6 shrink-0" checked={remember} data-testid="keep-remember" onChange={(e) => setRemember(e.target.checked)} />
        {t.keepRemember}
      </label>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className="btn" data-testid="keep-stay" onClick={() => onAnswer("stay", false)}>{t.keepStay}</button>
        <button type="button" className="btn btn-danger" data-testid="keep-discard" disabled={remember} onClick={() => onAnswer("discard", false)}>{t.keepDiscard}</button>
        <button type="button" className="btn btn-primary" data-testid="keep-keep" autoFocus onClick={() => onAnswer("keep", remember)}>{t.keepKeep}</button>
      </div>
    </Modal>
  );
}
