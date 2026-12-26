"use client";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { Strings } from "@/i18n/strings";
import type { Language, ProjectMeta } from "@/storage/types";
import { BlobImage } from "./blob-image";
import { Confirm, Modal } from "./modal";
import type { StudioController } from "./studio-controller";

interface Props {
  t: Strings; language: Language; controller: StudioController; currentId?: string;
  onClose(): void;
  onOpen(id: string): void;
  onRemove(id: string): Promise<void>;
}

export function Gallery({ t, language, controller, currentId, onClose, onOpen, onRemove }: Props) {
  const [items, setItems] = useState<ProjectMeta[] | "loading" | "failed">("loading");
  const [renaming, setRenaming] = useState<ProjectMeta>();
  const [removing, setRemoving] = useState<ProjectMeta>();
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(() => controller.store.list().then(setItems, () => setItems("failed")), [controller]);
  useEffect(() => { void controller.flush().then(refresh); }, [controller, refresh]);

  const run = (action: Promise<unknown>) => {
    setFailed(false);
    void action.catch(() => setFailed(true)).then(refresh);
  };
  const date = new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  return (
    <Modal title={t.myArt} closeLabel={t.close} onClose={onClose} variant="sheet" testId="gallery">
      <p className="note">{t.storageNote}</p>
      {failed && <p role="alert" className="note note-error">{t.actionFailed}</p>}
      {items === "loading" && <p role="status">{t.loadingGallery}</p>}
      {items === "failed" && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p>{t.galleryFailed}</p><button type="button" className="btn" onClick={() => void refresh()}>{t.retry}</button>
        </div>
      )}
      {Array.isArray(items) && items.length === 0 && <p className="py-8 text-center text-lg">{t.emptyGallery}</p>}
      {Array.isArray(items) && (
        <ul className="card-grid">
          {items.map((p) => (
            <li key={p.id} className="art-card" data-testid="art-card" data-project-id={p.id}>
              <button type="button" className="card" onClick={() => onOpen(p.id)} aria-label={`${t.openNow} ${p.name}`}>
                <span className="thumb">{p.thumbnailBlob && <BlobImage blob={p.thumbnailBlob} alt="" />}</span>
                <span className="truncate" data-testid="art-name">{p.name}</span>
              </button>
              <p className="px-1 text-sm">{p.id === currentId ? t.current : date.format(p.updatedAt)}</p>
              <div className="flex justify-between">
                <button type="button" className="icon-btn" aria-label={`${t.rename} ${p.name}`} data-testid="art-rename" onClick={() => setRenaming(p)}><Pencil aria-hidden /></button>
                <button type="button" className="icon-btn" aria-label={`${t.duplicate} ${p.name}`} data-testid="art-duplicate" onClick={() => run(controller.duplicate(p.id, t.copyName(p.name)))}><Copy aria-hidden /></button>
                <button type="button" className="icon-btn text-danger" aria-label={`${t.remove} ${p.name}`} data-testid="art-remove" onClick={() => setRemoving(p)}><Trash2 aria-hidden /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {renaming && (
        <Modal title={t.renameTitle} closeLabel={t.close} onClose={() => setRenaming(undefined)}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const name = String(new FormData(e.currentTarget).get("name")).trim();
            setRenaming(undefined);
            if (name && name !== renaming.name) run(controller.rename(renaming.id, name));
          }}>
            <label className="grid gap-2">{t.nameLabel}
              <input name="name" className="field" defaultValue={renaming.name} maxLength={60} autoComplete="off" autoFocus />
            </label>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" className="btn" onClick={() => setRenaming(undefined)}>{t.cancel}</button>
              <button type="submit" className="btn btn-primary">{t.ok}</button>
            </div>
          </form>
        </Modal>
      )}
      {removing && (
        <Confirm danger title={t.removeTitle(removing.name)} body={t.removeBody} confirm={t.removeConfirm} cancel={t.cancel} closeLabel={t.close}
          testId="remove-dialog" onCancel={() => setRemoving(undefined)}
          onConfirm={() => { setRemoving(undefined); run(onRemove(removing.id)); }} />
      )}
    </Modal>
  );
}
