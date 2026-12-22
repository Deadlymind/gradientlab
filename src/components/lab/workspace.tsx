"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Blend, ClipboardPaste, Grip, Heart, Link2, PanelTop, Redo2, Shapes, Shuffle, Square, Type, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { meshLayers, SAMPLE_TEXT } from "@/lib/lab/designs";
import { gradientCss, uid, visibleLayers } from "@/lib/lab/gradient";
import { getOutput } from "@/lib/lab/output";
import { randomGradient, randomMesh } from "@/lib/lab/presets";
import { makeTextShadow } from "@/lib/lab/designs";
import {
  type Favourite,
  type LabState,
  TOOLS,
  TOOL_LABELS,
  type ToolData,
  type ToolId,
  applyToolData,
  decodeShare,
  defaultState,
  encodeShare,
  loadFavourites,
  loadState,
  saveFavourites,
  saveState,
} from "@/lib/lab/state";
import { cn } from "@/lib/utils";
import { CodePanel } from "./code-panel";
import { copyText } from "./controls";
import { ExportDialog, FavouritesSheet, PasteDialog, type Pasted } from "./dialogs";
import { GlassControls, GlassPreview } from "./glass-tool";
import { GradientControls, GradientPreview } from "./gradient-tool";
import { MeshControls, MeshPreview } from "./mesh-tool";
import { ShadowControls, ShadowPreview } from "./shadow-tool";
import { ShapeControls, ShapePreview, randomBlob } from "./shape-tool";
import { TextControls, TextPreview, sampleText } from "./text-tool";

const TOOL_ICONS: Record<ToolId, React.ComponentType<{ className?: string }>> = { gradient: Blend, mesh: Grip, shadow: Square, text: Type, glass: PanelTop, shape: Shapes };

type History = { past: LabState[]; present: LabState; future: LabState[] };
type Action =
  | { type: "update"; recipe: (s: LabState) => LabState; coalesce: boolean }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "tool"; tool: ToolId };

const LIMIT = 100;

function reducer(h: History, action: Action): History {
  switch (action.type) {
    case "update": {
      const next = action.recipe(h.present);
      if (next === h.present) return h;
      return { past: action.coalesce ? h.past : [...h.past, h.present].slice(-LIMIT), present: next, future: [] };
    }
    case "undo":
      if (h.past.length === 0) return h;
      return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
    case "redo":
      if (h.future.length === 0) return h;
      return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
    case "tool":
      // Switching tools is navigation, not an edit, so it is not an undo step.
      return h.present.tool === action.tool ? h : { ...h, present: { ...h.present, tool: action.tool } };
  }
}

function initialHistory(params: URLSearchParams): History {
  const loaded = loadState() ?? defaultState();
  let present = loaded;
  const shared = params.get("d");
  const decoded = shared ? decodeShare(shared) : null;
  if (decoded) present = applyToolData(present, decoded);
  const tool = params.get("tool");
  if (!decoded && tool && (TOOLS as readonly string[]).includes(tool)) present = { ...present, tool: tool as ToolId };
  // A shared or preset link replaces the saved design of that tool; keep the old one as an undo step.
  return { past: decoded ? [loaded] : [], present, future: [] };
}

function currentToolData(state: LabState): ToolData {
  // Freeze the displayed sample in favourites and shared links, just like typed text.
  if (state.tool === "text" && state.text[SAMPLE_TEXT]) {
    return { tool: "text", data: { ...state.text, [SAMPLE_TEXT]: false, text: sampleText(state.text) } };
  }
  return { tool: state.tool, data: state[state.tool] } as ToolData;
}

function ToolbarButton({ label, shortcut, children, ...props }: React.ComponentProps<typeof Button> & { label: string; shortcut?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="outline" size="sm" aria-label={label} {...props}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut ? <bdi dir="ltr" className="ms-1.5 font-mono opacity-70">{shortcut}</bdi> : null}
      </TooltipContent>
    </Tooltip>
  );
}

export function Workspace() {
  useLocale();
  const params = useSearchParams();
  const [history, dispatch] = useReducer(reducer, params, initialHistory);
  const state = history.present;
  const lastEdit = useRef({ tag: "", time: 0, drag: -1 });
  const pointer = useRef({ down: false, drag: 0 });
  const [selectedStop, setSelectedStop] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [favOpen, setFavOpen] = useState(false);
  const [favourites, setFavourites] = useState<Favourite[]>(loadFavourites);

  /** Applies an edit. Edits that share a tag and belong to one drag, or arrive within 700 ms of each other, become one undo step. */
  const update = useCallback((recipe: (s: LabState) => LabState, tag?: string) => {
    const now = Date.now();
    const drag = pointer.current.down ? pointer.current.drag : -1;
    const coalesce = Boolean(tag) && lastEdit.current.tag === tag && ((drag !== -1 && drag === lastEdit.current.drag) || now - lastEdit.current.time < 700);
    lastEdit.current = { tag: tag ?? "", time: now, drag };
    dispatch({ type: "update", recipe, coalesce });
  }, []);

  const slice = useCallback(
    <K extends ToolId>(key: K) =>
      (recipe: (v: LabState[K]) => LabState[K], tag?: string) =>
        update((s) => ({ ...s, [key]: recipe(s[key]) }), tag ? `${key}:${tag}` : undefined),
    [update],
  );

  const undo = useCallback(() => {
    lastEdit.current = { tag: "", time: 0, drag: -1 };
    dispatch({ type: "undo" });
  }, []);
  const redo = useCallback(() => {
    lastEdit.current = { tag: "", time: 0, drag: -1 };
    dispatch({ type: "redo" });
  }, []);

  // A shared link or ?tool= has been applied, so drop it from the address bar.
  useEffect(() => {
    if (!params.has("d") && !params.has("tool")) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("d");
    url.searchParams.delete("tool");
    window.history.replaceState(window.history.state, "", url);
  }, [params]);

  // Everything changed while one pointer is held down is a single drag.
  useEffect(() => {
    const down = () => {
      pointer.current = { down: true, drag: pointer.current.drag + 1 };
    };
    const up = () => {
      pointer.current.down = false;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => saveState(state), 250);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      // Text fields keep their own undo.
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "TEXTAREA" || el.isContentEditable || (el.tagName === "INPUT" && ["text", "number", ""].includes((el as HTMLInputElement).type)))) return;
      e.preventDefault();
      if (key === "y" || e.shiftKey) redo();
      else undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo]);

  const usage = t("Use it with:");
  const output = useMemo(() => getOutput(state, usage), [state, usage]);
  const userGradient = useMemo(() => gradientCss(state.gradient), [state.gradient]);
  const exportLayers = useMemo(() => (state.tool === "mesh" ? meshLayers(state.mesh) : visibleLayers(state.gradient)), [state.tool, state.mesh, state.gradient]);
  const canExport = state.tool === "gradient" || state.tool === "mesh";
  const canRandom = state.tool === "gradient" || state.tool === "mesh" || (state.tool === "shape" && state.shape.mode === "radius" && state.shape.radius.mode === "blob");

  const randomize = () => {
    if (state.tool === "gradient") update((s) => ({ ...s, gradient: randomGradient() }));
    else if (state.tool === "mesh") update((s) => ({ ...s, mesh: randomMesh() }));
    else if (canRandom) update((s) => ({ ...s, shape: { ...s.shape, radius: { ...s.shape.radius, ...randomBlob() } } }));
  };

  const applyPasted = (pasted: Pasted) => {
    if (pasted.kind === "gradient") {
      update((s) => ({ ...s, tool: "gradient", gradient: { layers: pasted.layers, activeId: pasted.layers[0].id } }));
      toast.success(<span translate="no">{plural(pasted.layers.length, "Parsed {count} gradient layer", "Parsed {count} gradient layers")}</span>);
    } else if (pasted.kind === "box") {
      update((s) => ({ ...s, tool: "shadow", shadow: { ...s.shadow, mode: "layers", layers: pasted.shadows.map((l) => ({ ...l, id: uid() })) } }));
      toast.success(<span translate="no">{plural(pasted.shadows.length, "Parsed {count} box-shadow layer", "Parsed {count} box-shadow layers")}</span>);
    } else {
      update((s) => ({ ...s, tool: "text", text: { ...s.text, shadows: pasted.shadows.map((l) => makeTextShadow({ x: l.x, y: l.y, blur: l.blur, color: l.color, alpha: l.alpha })) } }));
      toast.success(<span translate="no">{plural(pasted.shadows.length, "Parsed {count} text-shadow layer", "Parsed {count} text-shadow layers")}</span>);
    }
  };

  const share = () => {
    const url = `${window.location.origin}${window.location.pathname}?d=${encodeShare(currentToolData(state))}`;
    void copyText(url, "Share link");
  };

  const storeFavourites = (list: Favourite[]) => {
    setFavourites(list);
    if (!saveFavourites(list)) toast.error("Could not save to this browser's storage.");
  };

  return (
    <div className="mx-auto w-full max-w-[1440px] px-3 py-4 sm:px-5">
      <h1 className="sr-only">GradientLab workspace</h1>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div role="tablist" aria-label="Tool" className="flex max-w-full gap-0.5 overflow-x-auto rounded-xl border border-border bg-card p-1 [scrollbar-width:none]">
          {TOOLS.map((tool) => {
            const Icon = TOOL_ICONS[tool];
            return (
              <button
                key={tool}
                type="button"
                role="tab"
                id={`tool-tab-${tool}`}
                aria-selected={state.tool === tool}
                aria-controls="tool-controls"
                onClick={() => dispatch({ type: "tool", tool })}
                className={cn(
                  "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                  state.tool === tool && "bg-brand text-brand-foreground hover:text-brand-foreground",
                )}
              >
                <Icon className="size-4" />
                {TOOL_LABELS[tool]}
              </button>
            );
          })}
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-1.5">
          <ToolbarButton label="Undo" shortcut="Ctrl+Z" size="icon-sm" disabled={history.past.length === 0} onClick={undo}>
            <Undo2 />
          </ToolbarButton>
          <ToolbarButton label="Redo" shortcut="Ctrl+Shift+Z" size="icon-sm" disabled={history.future.length === 0} onClick={redo}>
            <Redo2 />
          </ToolbarButton>
          <ToolbarButton label="Random design" disabled={!canRandom} onClick={randomize}>
            <Shuffle /> <span className="hidden sm:inline">Random</span>
          </ToolbarButton>
          <ToolbarButton label="Paste CSS to edit it" onClick={() => setPasteOpen(true)}>
            <ClipboardPaste /> <span className="hidden sm:inline">Paste CSS</span>
          </ToolbarButton>
          <ToolbarButton label="Favourites" onClick={() => setFavOpen(true)}>
            <Heart /> <span className="hidden sm:inline">Favourites</span>
            {favourites.length ? <span className="tabular rounded bg-muted px-1 font-mono text-[10px]">{favourites.length}</span> : null}
          </ToolbarButton>
          <ToolbarButton label="Copy a link to this design" onClick={share}>
            <Link2 /> <span className="hidden sm:inline">Share</span>
          </ToolbarButton>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_390px] lg:grid-rows-[auto_1fr]">
        <div className="min-w-0 lg:col-start-1 lg:row-start-1">
          {state.tool === "gradient" ? <GradientPreview value={state.gradient} onChange={slice("gradient")} /> : null}
          {state.tool === "mesh" ? <MeshPreview value={state.mesh} onChange={slice("mesh")} /> : null}
          {state.tool === "shadow" ? <ShadowPreview value={state.shadow} onChange={slice("shadow")} /> : null}
          {state.tool === "text" ? <TextPreview value={state.text} onChange={slice("text")} /> : null}
          {state.tool === "glass" ? <GlassPreview value={state.glass} onChange={slice("glass")} userGradient={userGradient} /> : null}
          {state.tool === "shape" ? <ShapePreview value={state.shape} onChange={slice("shape")} userGradient={userGradient} /> : null}
        </div>

        <aside
          id="tool-controls"
          role="tabpanel"
          aria-labelledby={`tool-tab-${state.tool}`}
          className="min-w-0 rounded-2xl border border-border bg-card lg:sticky lg:top-[4.5rem] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-5.5rem)] lg:self-start lg:overflow-y-auto"
        >
          {state.tool === "gradient" ? <GradientControls value={state.gradient} onChange={slice("gradient")} selectedStop={selectedStop} onSelectStop={setSelectedStop} /> : null}
          {state.tool === "mesh" ? <MeshControls value={state.mesh} onChange={slice("mesh")} /> : null}
          {state.tool === "shadow" ? <ShadowControls value={state.shadow} onChange={slice("shadow")} /> : null}
          {state.tool === "text" ? <TextControls value={state.text} onChange={slice("text")} selectedStop={selectedStop} onSelectStop={setSelectedStop} /> : null}
          {state.tool === "glass" ? <GlassControls value={state.glass} onChange={slice("glass")} userGradient={userGradient} /> : null}
          {state.tool === "shape" ? <ShapeControls value={state.shape} onChange={slice("shape")} /> : null}
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <CodePanel output={output} onExport={canExport ? () => setExportOpen(true) : undefined} />
        </div>
      </div>

      <PasteDialog open={pasteOpen} onOpenChange={setPasteOpen} onApply={applyPasted} />
      {exportOpen ? <ExportDialog open onOpenChange={setExportOpen} layers={exportLayers} base={state.tool === "mesh" ? state.mesh.base : undefined} name={state.tool === "mesh" ? "mesh" : "gradient"} /> : null}
      <FavouritesSheet
        open={favOpen}
        onOpenChange={setFavOpen}
        favourites={favourites}
        current={currentToolData(state)}
        userGradient={userGradient}
        onSave={(name) => {
          storeFavourites([{ ...currentToolData(state), id: uid(), name, at: Date.now() }, ...favourites]);
          toast.success(<span translate="no">{t("Saved “{name}”", { name })}</span>);
        }}
        onLoad={(item) => {
          update((s) => applyToolData(s, { tool: item.tool, data: item.data } as ToolData));
          setFavOpen(false);
          toast.success(<span translate="no">{t("Loaded “{name}”", { name: item.name || t("Untitled") })}</span>);
        }}
        onDelete={(id) => storeFavourites(favourites.filter((f) => f.id !== id))}
      />
    </div>
  );
}
