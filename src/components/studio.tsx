"use client";
import {
  CircleHelp, Download, FilePlus2, Hand, Images, Languages, Maximize, Menu, Minimize, Redo2, RefreshCw, Shrink, Smartphone, Sparkles, Trash2, Undo2, WifiOff, ZoomIn, ZoomOut,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { APP } from "@/config/app";
import { ADULT_PALETTE } from "@/config/hsv";
import { PALETTE, SIZE_MAX, SIZE_MIN, SIZE_PRESETS } from "@/config/palette";
import { STICKER_IDS, type ProjectMode, type ToolId, type ToolSettings } from "@/engine/types";
import { STRINGS, type Strings } from "@/i18n/strings";
import { usePwa } from "@/pwa";
import { getAdultTemplate } from "@/content";
import { loadPreferences, savePreferences } from "@/storage";
import type { Language } from "@/storage/types";
import { ColorMixer } from "./color-mixer";
import { ExportDialog } from "./export-dialog";
import { Gallery } from "./gallery";
import { KeepDialog } from "./keep-dialog";
import { Confirm, Modal } from "./modal";
import { ColoringPicker, PaperPicker, Switch, TracePicker } from "./pickers";
import { StudioController, type NewDocument } from "./studio-controller";
import { StickerIcon, ToolIcon } from "./tool-icons";

const TOOLS: readonly ToolId[] = ["pencil", "marker", "crayon", "brush", "fill", "eraser", "sticker"];
type Dialog = "menu" | "gallery" | "paper" | "coloring" | "trace" | "export" | "clear" | "ios" | "mixer";

function blankPage(t: Strings, language: Language, orientation: NewDocument["orientation"] = "landscape"): NewDocument {
  const day = new Intl.DateTimeFormat(language === "th" ? "th-TH" : "en-GB", { day: "numeric", month: "short" }).format(Date.now());
  return { name: `${t.draw} ${day}`, mode: "free-draw", orientation };
}

export default function Studio() {
  const [controller] = useState(() => new StudioController());
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  const [initial] = useState(loadPreferences);
  const [language, setLanguage] = useState<Language>(initial.language);
  const [settings, setSettings] = useState<ToolSettings>({ tool: initial.tool, color: initial.color, size: initial.size, sticker: initial.sticker });
  const [dialog, setDialog] = useState<Dialog>();
  const [askToKeep, setAskToKeep] = useState(initial.askToKeep);
  const [adult, setAdult] = useState(initial.adult);
  const [recentColors, setRecentColors] = useState(initial.recentColors);
  const [focusMode, setFocusMode] = useState(false);
  const [updateBlocked, setUpdateBlocked] = useState(false);
  const pwa = usePwa();
  const hostRef = useRef<HTMLDivElement>(null);
  const t = STRINGS[language];
  const { project, history, save, view } = state;
  const mode: ProjectMode = project?.mode ?? "free-draw";
  const close = () => setDialog(undefined);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    return controller.mount(host, blankPage(STRINGS[initial.language], initial.language));
  }, [controller, initial]);

  useEffect(() => {
    controller.setTool(settings);
    savePreferences(settings);
  }, [controller, settings]);

  useEffect(() => {
    document.documentElement.lang = language;
    savePreferences({ language });
  }, [language]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || document.querySelector("dialog[open]")) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) controller.redo(); else controller.undo();
    };
    const onFullscreen = () => { if (!document.fullscreenElement) setFocusMode(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFullscreen);
    };
  }, [controller]);

  const pick = (patch: Partial<ToolSettings>) => {
    controller.setHand(false); // choosing a tool means drawing again
    setSettings((s) => ({ ...s, ...patch }));
  };
  /** Choosing a colour while erasing means the child wants to draw again. */
  const pickColor = (color: string) => pick(settings.tool === "eraser" ? { color, tool: "crayon" } : { color });

  const changeAskToKeep = (ask: boolean) => {
    setAskToKeep(ask);
    savePreferences({ askToKeep: ask });
  };

  const changeAdult = (on: boolean) => {
    setAdult(on);
    savePreferences({ adult: on });
  };
  const mixed = (color: string) => {
    const recent = [color, ...recentColors.filter((c) => c !== color)].slice(0, 16);
    setRecentColors(recent);
    savePreferences({ recentColors: recent });
    pickColor(color);
    close();
  };

  const toggleFocus = () => {
    if (focusMode) {
      setFocusMode(false);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } else {
      // Where the platform refuses real fullscreen (iPhone), the distraction-free layout alone remains.
      setFocusMode(true);
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  };

  const chooseMode = (next: ProjectMode) => {
    if (next === "coloring") setDialog("coloring");
    else if (next === "trace") setDialog("trace");
    else if (mode !== "free-draw") void controller.create(blankPage(t, language));
  };
  const openTemplate = (templateMode: ProjectMode) => ({ id, name }: { id: string; name: string }) => {
    close();
    void controller.create({ name, mode: templateMode, templateId: id, orientation: getAdultTemplate(id)?.orientation ?? "landscape" });
  };
  const update = () => {
    setUpdateBlocked(false);
    void pwa.applyUpdate(async () => {
      const stored = await controller.flush();
      if (!stored) setUpdateBlocked(true);
      return stored;
    });
  };

  const saveText = save.state === "saved" ? t.saved : save.state === "saving" || save.state === "pending" ? t.saving : save.state === "error" ? t.notSaved : undefined;
  const modes = [
    { id: "free-draw", label: t.draw, tint: "#cfe6fb", icon: <ToolIcon tool="pencil" color="#2a5fd8" /> },
    { id: "coloring", label: t.color, tint: "#ffd9e3", icon: <ToolIcon tool="fill" color="#ee4f93" /> },
    { id: "trace", label: t.trace, tint: "#d3f0d9", icon: <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" strokeLinecap="round" strokeWidth="5"><path d="M6 34C12 6 22 6 25 24" stroke="#3fae49" /><path d="M27 32c3 8 11 8 15-14" stroke="#2e2a3b" strokeDasharray="0.1 9" /></svg> },
  ] as const;

  const zoomLabel = view.zoomed ? t.zoomWhole : t.zoom;
  const zoomButton = (testId: string) => (
    <button type="button" className="icon-btn" aria-label={zoomLabel} title={zoomLabel} data-testid={testId} onClick={controller.toggleZoom}>
      {view.zoomed ? <Shrink aria-hidden /> : <ZoomIn aria-hidden />}
    </button>
  );

  return (
    <div className="studio" data-focus={focusMode} data-testid="studio" data-ready={state.ready && !state.busy} data-save={save.state} data-project-id={project?.id}>
      <header className="topbar">
        <h1 className="sr-only">{APP.name}</h1>
        <div className="bar-group">
          <button type="button" className="icon-btn" aria-label={t.menu} title={t.menu} data-testid="menu" onClick={() => setDialog("menu")}><Menu aria-hidden /></button>
          <button type="button" className="icon-btn" aria-label={t.myArt} title={t.myArt} data-testid="open-gallery" onClick={() => setDialog("gallery")}><Images aria-hidden /></button>
          <button type="button" className="icon-btn" aria-label={t.newDrawing} title={t.newDrawing} data-testid="new" onClick={() => setDialog("paper")}><FilePlus2 aria-hidden /></button>
        </div>
        <div className="bar-group">
          {zoomButton("zoom")}
          <button type="button" className="icon-btn wide-only" aria-label={t.fullscreen} title={t.fullscreen} data-testid="fullscreen" onClick={toggleFocus}><Maximize aria-hidden /></button>
          <button type="button" className="icon-btn wide-only" aria-label={t.clear} title={t.clear} data-testid="clear" onClick={() => setDialog("clear")}><Trash2 aria-hidden /></button>
          <button type="button" className="icon-btn" aria-label={t.undo} title={t.undo} data-testid="undo" disabled={!history.canUndo} onClick={controller.undo}><Undo2 aria-hidden /></button>
          <button type="button" className="icon-btn" aria-label={t.redo} title={t.redo} data-testid="redo" disabled={!history.canRedo} onClick={controller.redo}><Redo2 aria-hidden /></button>
          <button type="button" className="btn btn-primary save-btn" aria-label={t.savePicture} title={t.savePicture} data-testid="export" disabled={!state.ready} onClick={() => setDialog("export")}><Download aria-hidden /><span>{t.savePicture}</span></button>
        </div>
      </header>

      <nav className="modes" aria-label={t.modes}>
        {modes.map((m) => (
          <button key={m.id} type="button" className="mode" style={{ "--tint": m.tint } as CSSProperties} aria-current={mode === m.id ? "true" : undefined}
            data-testid={`mode-${m.id}`} onClick={() => chooseMode(m.id)}>{m.icon}<span>{m.label}</span></button>
        ))}
      </nav>

      <main className="desk">
        <div className="art-area">
          <div ref={hostRef} role="img" aria-label={project?.name ?? t.artboard} className="art-host paper"
            style={{ "--ratio": (project?.width ?? 4) / (project?.height ?? 3) } as CSSProperties} />
          {state.busy && <div className="desk-cover" role="status">{!state.ready && t.loading}</div>}
        </div>
        {view.zoomed && (
          <div className="zoom-bar" role="group" aria-label={t.zoom}>
            <button type="button" className="icon-btn" aria-label={t.zoomOut} title={t.zoomOut} data-testid="zoom-out" onClick={() => controller.zoomBy(1 / 1.5)}><ZoomOut aria-hidden /></button>
            <button type="button" className="icon-btn" aria-label={t.movePaper} title={t.movePaper} aria-pressed={view.hand} data-testid="zoom-hand" onClick={() => controller.setHand(!view.hand)}><Hand aria-hidden /></button>
            <button type="button" className="icon-btn" aria-label={t.zoomIn} title={t.zoomIn} data-testid="zoom-in" disabled={!view.canZoomIn} onClick={() => controller.zoomBy(1.5)}><ZoomIn aria-hidden /></button>
          </div>
        )}
        <div className="banners">
          {save.state === "error" && (
            <div role="alert" className="banner banner-error" data-testid="save-error">
              <span>{save.error.kind === "quota" ? t.saveErrorQuota : t.saveErrorOther}</span>
              <button type="button" className="btn" onClick={() => setDialog("export")}>{t.savePicture}</button>
            </div>
          )}
          {state.notice && (
            <div role="alert" className="banner banner-error">
              <span>{t[state.notice]}</span>
              <button type="button" className="btn" onClick={() => controller.notify()}>{t.ok}</button>
            </div>
          )}
          {pwa.updateReady && !focusMode && (
            <div role="status" className="banner" data-testid="update-banner">
              <span>{updateBlocked ? t.updateBlocked : t.updateReady}</span>
              <button type="button" className="btn" onClick={update}><RefreshCw aria-hidden />{t.updateNow}</button>
            </div>
          )}
        </div>
        {focusMode && (
          <div className="focus-bar">
            {zoomButton("focus-zoom")}
            <button type="button" className="icon-btn" aria-label={t.undo} disabled={!history.canUndo} onClick={controller.undo}><Undo2 aria-hidden /></button>
            <button type="button" className="icon-btn" aria-label={t.exitFullscreen} data-testid="exit-fullscreen" onClick={toggleFocus}><Minimize aria-hidden /></button>
          </div>
        )}
      </main>

      <div className="tools" role="region" aria-label={t.tools}>
        {TOOLS.map((tool) => (
          <button key={tool} type="button" className="tool" aria-pressed={settings.tool === tool} data-testid={`tool-${tool}`} onClick={() => pick({ tool })}>
            <ToolIcon tool={tool} color={settings.color} /><span>{t.tool[tool]}</span>
          </button>
        ))}
      </div>

      <div className="tray" role="region" aria-label={`${t.brushSize}, ${t.colors}`}>
        <div className="sizes">
          {settings.tool === "sticker" ? (
            <div className="flex" role="group" aria-label={t.tool.sticker}>
              {STICKER_IDS.map((id) => (
                <button key={id} type="button" className="size" aria-label={t.sticker[id]} aria-pressed={settings.sticker === id} data-testid={`sticker-${id}`} onClick={() => pick({ sticker: id })}>
                  <StickerIcon id={id} color={settings.color} />
                </button>
              ))}
            </div>
          ) : (
            <>
              <span className="current-color" style={{ background: settings.color }} data-testid="current-color" data-color={settings.color} role="img" aria-label={`${t.colors} ${settings.color}`} />
              <div className="flex" role="group" aria-label={t.brushSize}>
                {SIZE_PRESETS.map((size, i) => (
                  <button key={size} type="button" className="size" aria-label={t.brushPreset(i + 1)} aria-pressed={settings.size === size} data-testid={`size-${size}`} onClick={() => pick({ size })}>
                    <i style={{ width: 6 + i * 7, height: 6 + i * 7 }} />
                  </button>
                ))}
              </div>
            </>
          )}
          <input type="range" className="slider" min={SIZE_MIN} max={SIZE_MAX} value={settings.size} aria-label={t.brushSize} data-testid="size-slider"
            onChange={(e) => pick({ size: Number(e.target.value) })} />
        </div>
        <div className="palette" role="group" aria-label={t.colors}>
          {adult ? (
            <button type="button" className="swatch custom" aria-label={t.mixTitle} title={t.mixTitle} data-testid="open-mixer" onClick={() => setDialog("mixer")} />
          ) : (
            <label className="swatch custom" title={t.customColor}>
              <input type="color" value={settings.color} aria-label={t.customColor} data-testid="custom-color" onChange={(e) => pickColor(e.target.value)} />
            </label>
          )}
          {adult ? [...new Set([...recentColors, ...ADULT_PALETTE])].map((color) => (
            <button key={color} type="button" className="swatch" aria-label={color} title={color} aria-pressed={settings.color === color}
              data-testid={`color-${color.slice(1)}`} onClick={() => pickColor(color)}><i style={{ background: color }} /></button>
          )) : PALETTE.map((color, i) => (
            <button key={color} type="button" className="swatch" aria-label={t.colorNames[i]} title={t.colorNames[i]} aria-pressed={settings.color === color}
              data-testid={`color-${color.slice(1)}`} onClick={() => pickColor(color)}><i style={{ background: color }} /></button>
          ))}
        </div>
      </div>

      {dialog === "menu" && (
        <Modal title={APP.name} closeLabel={t.close} onClose={close} variant="drawer" testId="menu-drawer">
          <div className="grid gap-2">
            <button type="button" className="row" onClick={() => setDialog("gallery")}><Images aria-hidden />{t.myArt}</button>
            <button type="button" className="row" onClick={() => setDialog("paper")}><FilePlus2 aria-hidden />{t.newDrawing}</button>
            <button type="button" className="row" onClick={() => setDialog("export")}><Download aria-hidden />{t.savePicture}</button>
            <button type="button" className="row" data-testid="menu-clear" onClick={() => setDialog("clear")}><Trash2 aria-hidden />{t.clear}</button>
            <button type="button" className="row" data-testid="menu-fullscreen" onClick={() => { close(); toggleFocus(); }}><Maximize aria-hidden />{t.fullscreen}</button>
            <button type="button" className="row" data-testid="language" onClick={() => setLanguage(language === "th" ? "en" : "th")}>
              <Languages aria-hidden />{t.language}<b className="ml-auto" lang={language === "th" ? "en" : "th"}>{language === "th" ? "English" : "ไทย"}</b>
            </button>
            <Switch className="row" on={adult} label={t.adultMode} testId="adult-mode" icon={<Sparkles aria-hidden />} onChange={(on) => { changeAdult(on); if (on) setDialog("coloring"); }} />
            <Switch className="row" on={askToKeep} label={t.askToKeep} testId="ask-to-keep" icon={<CircleHelp aria-hidden />} onChange={changeAskToKeep} />
            {pwa.canInstall && <button type="button" className="row" onClick={() => void pwa.promptInstall()}><Smartphone aria-hidden />{t.install}</button>}
            {pwa.showIosHint && <button type="button" className="row" onClick={() => setDialog("ios")}><Smartphone aria-hidden />{t.iosTitle}</button>}
          </div>
          <p className="note mt-4">{t.storageNote}</p>
          {saveText && <p className="mt-3 text-sm">{saveText}</p>}
          {pwa.offlineReady && <p className="mt-1 flex items-center gap-2 text-sm" data-testid="offline-ready"><WifiOff aria-hidden size={18} />{t.offlineReady}</p>}
        </Modal>
      )}
      {dialog === "gallery" && (
        <Gallery t={t} language={language} controller={controller} currentId={project?.id} onClose={close}
          onOpen={(id) => { close(); void controller.openProject(id); }}
          onRemove={(id) => controller.remove(id, blankPage(t, language))} />
      )}
      {dialog === "paper" && <PaperPicker t={t} onClose={close} onPick={(o) => { close(); void controller.create(blankPage(t, language, o)); }} />}
      {dialog === "coloring" && <ColoringPicker adult={adult} onAdult={changeAdult} t={t} language={language} currentId={project?.templateId} onClose={close} onPick={openTemplate("coloring")} />}
      {dialog === "trace" && <TracePicker t={t} language={language} currentId={project?.templateId} onClose={close} onPick={openTemplate("trace")} />}
      {dialog === "export" && <ExportDialog t={t} controller={controller} name={project?.name ?? APP.name} onClose={close} />}
      {dialog === "clear" && (
        <Confirm danger title={t.clearTitle} body={t.clearBody} confirm={t.clearConfirm} cancel={t.cancel} closeLabel={t.close} testId="clear-dialog"
          onCancel={close} onConfirm={() => { close(); controller.clear(); }} />
      )}
      {dialog === "mixer" && <ColorMixer t={t} color={settings.color} recent={recentColors} onClose={close} onPick={mixed} />}
      {dialog === "ios" && (
        <Modal title={t.iosTitle} closeLabel={t.close} onClose={close}>
          <ol className="grid list-decimal gap-3 pl-6 text-lg">{t.iosSteps.map((s) => <li key={s}>{s}</li>)}</ol>
        </Modal>
      )}
      {state.askKeep && (
        <KeepDialog t={t} isNew={state.askKeep.isNew} onAnswer={(answer, remember) => { if (remember) changeAskToKeep(false); controller.resolveKeep(answer); }} />
      )}
      {state.askUnsaved && (
        <Confirm danger title={t.unsavedTitle} body={t.unsavedBody} confirm={t.unsavedLeave} cancel={t.unsavedStay} closeLabel={t.close} testId="unsaved-dialog"
          onCancel={() => controller.resolveUnsaved(false)} onConfirm={() => controller.resolveUnsaved(true)}>
          <button type="button" className="btn btn-primary" onClick={() => { controller.resolveUnsaved(false); setDialog("export"); }}>{t.savePicture}</button>
        </Confirm>
      )}
    </div>
  );
}
