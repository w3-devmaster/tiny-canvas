"use client";
import { Download, Share2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Strings } from "@/i18n/strings";
import { BlobImage } from "./blob-image";
import { Modal } from "./modal";
import type { StudioController } from "./studio-controller";

function pngFile(blob: Blob, name: string): File {
  const safe = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").trim().slice(0, 60) || "drawing";
  return new File([blob], `${safe}.png`, { type: "image/png" });
}

function canShare(file: File): boolean {
  try { return typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** The PNG is made first, so that Share runs directly inside the tap (Safari requires this). */
export function ExportDialog({ t, controller, name, onClose }: { t: Strings; controller: StudioController; name: string; onClose(): void }) {
  const [file, setFile] = useState<File | "failed">();
  useEffect(() => {
    let live = true;
    controller.exportPng().then(
      (blob) => { if (live) setFile(pngFile(blob, name)); },
      () => { if (live) setFile("failed"); },
    );
    return () => { live = false; };
  }, [controller, name]);

  const share = async (f: File) => {
    try { await navigator.share({ files: [f], title: name }); }
    catch (e) { if (!(e instanceof DOMException && e.name === "AbortError")) download(f); }
  };

  return (
    <Modal title={t.savePicture} closeLabel={t.close} onClose={onClose} testId="export-dialog">
      {!file && <p role="status">{t.preparing}</p>}
      {file === "failed" && <p role="alert" className="note note-error">{t.exportFailed}</p>}
      {file instanceof File && (
        <>
          <BlobImage blob={file} alt={name} className="paper mx-auto max-h-[45dvh] max-w-full" />
          <p className="my-3 text-center">{t.exportHint}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {canShare(file) && <button type="button" className="btn btn-primary" data-testid="share" onClick={() => void share(file)}><Share2 aria-hidden />{t.share}</button>}
            <button type="button" className={canShare(file) ? "btn" : "btn btn-primary"} data-testid="download" onClick={() => download(file)}><Download aria-hidden />{t.download}</button>
          </div>
        </>
      )}
    </Modal>
  );
}
