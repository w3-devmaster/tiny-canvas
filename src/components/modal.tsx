"use client";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

interface ModalProps {
  title: string;
  closeLabel: string;
  onClose(): void;
  children: ReactNode;
  variant?: "sheet" | "card" | "drawer";
  testId?: string;
}

/** Native modal dialog: the browser supplies the focus trap, Escape and inert background. */
export function Modal({ title, closeLabel, onClose, children, variant = "card", testId }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref} className={`modal modal-${variant}`} aria-labelledby={titleId} data-testid={testId}
      onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="modal-body">
        <header className="modal-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" aria-label={closeLabel} onClick={onClose}><X aria-hidden /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

interface ConfirmProps {
  title: string; body: string; confirm: string; cancel: string; closeLabel: string; danger?: boolean;
  onConfirm(): void; onCancel(): void; children?: ReactNode; testId?: string;
}

export function Confirm({ title, body, confirm, cancel, closeLabel, danger, onConfirm, onCancel, children, testId }: ConfirmProps) {
  return (
    <Modal title={title} closeLabel={closeLabel} onClose={onCancel} testId={testId}>
      <p className="mb-5">{body}</p>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" className="btn" onClick={onCancel} autoFocus>{cancel}</button>
        {children}
        <button type="button" className={danger ? "btn btn-danger" : "btn btn-primary"} onClick={onConfirm} data-testid="confirm">{confirm}</button>
      </div>
    </Modal>
  );
}
