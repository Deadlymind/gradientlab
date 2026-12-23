"use client";
import { Blend, ClipboardPaste, Dices, Grip, ImageUp, type LucideIcon, Maximize2, Minimize2, PanelTop, Shapes, Square, SwatchBook, Type } from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { SAMPLE_LABEL } from "@/engine/designs";
import { moves } from "@/engine/finish";
import type { Side } from "@/engine/motion";
import { type Format, getOutput } from "@/engine/output";
import { surprise } from "@/engine/random";
import { mergeSaved, readSaved } from "@/engine/saved";
import { type LabState, TOOLS, TOOL_LABELS, type ToolData, type ToolId, applyToolData, asNew, cleanState, defaultState, readClassicState, workOf } from "@/engine/state";
import { plural, t } from "@/i18n";
import { copy, isWriting, toast, useClassicWork, useCommands, useDraft, useHistory, useIntake } from "@/kit";
import { StrokeProvider } from "@/ui/stroke";
import { useLocale } from "@/use-locale";
import { linkTo, readAddress } from "./address";
import { makeClock } from "./clock";
import { type Drawer, type HeadlineSize, type Lab as LabParts, LabContext, hasFinish, hasPicture } from "./context";
import { Corner } from "./Corner";
import { CodePlate } from "./drawers/CodePlate";
import { ImagePlate } from "./drawers/ImagePlate";
import { PastePlate } from "./drawers/PastePlate";
import { PicturePlate } from "./drawers/PicturePlate";
import { PresetsPlate } from "./drawers/PresetsPlate";
import { SavedPlate } from "./drawers/SavedPlate";
import { useFormat } from "./format";
import { LightStage } from "./Light";
import { readCss } from "./paste";
import { changeShelf } from "./shelf";
import { GlassBar, GlassPanel, GlassStage } from "./tools/glass";
import { GradientBar, GradientPanel } from "./tools/gradient";
import { MeshBar, MeshPanel } from "./tools/mesh";
import { ShadowBar, ShadowPanel, ShadowStage } from "./tools/shadow";
import { ShapeBar, ShapePanel, ShapeStage } from "./tools/shape";
import { TextBar, TextPanel, TextStage } from "./tools/text";
import "./lab.css";

const ICONS: Record<ToolId, LucideIcon> = { gradient: Blend, mesh: Grip, shadow: Square, text: Type, glass: PanelTop, shape: Shapes };
const PARTS: Record<ToolId, { stage: ReactNode; bar: ReactNode; panel: ReactNode }> = {
  gradient: { stage: <LightStage />, bar: <GradientBar />, panel: <GradientPanel /> },
  mesh: { stage: <LightStage />, bar: <MeshBar />, panel: <MeshPanel /> },
  shadow: { stage: <ShadowStage />, bar: <ShadowBar />, panel: <ShadowPanel /> },
  text: { stage: <TextStage />, bar: <TextBar />, panel: <TextPanel /> },
  glass: { stage: <GlassStage />, bar: <GlassBar />, panel: <GlassPanel /> },
  shape: { stage: <ShapeStage />, bar: <ShapeBar />, panel: <ShapePanel /> },
};
const COPIED: Record<Format, string> = { css: "CSS copied", vars: "Variables copied", tailwind: "Tailwind copied", svg: "SVG copied" };

/** So many characters of a style sheet are read. */
const LONGEST_CSS = 200_000;

/** The design that is open. A sample text goes out as it stands on the screen. */
const openDesign = (state: LabState): ToolData =>
  state.tool === "text" && state.text.sample ? { tool: "text", data: { ...state.text, text: t(SAMPLE_LABEL), sample: false } } : ({ tool: state.tool, data: state[state.tool] } as ToolData);

export function Lab() {
  useLocale();
  const history = useHistory<LabState>(defaultState, 100);
  const { value: state, set, amend, reset, undo } = history;
  /** The design everyone begins with. As long as nothing has been done, there is nothing to keep. */
  const [first] = useState(state);
  const [side, setSideOnly] = useState<Side>("start");
  const [part, setPart] = useState("");
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [peeked, peek] = useState<ToolData | null>(null);
  const format = useFormat();
  const [headline, measured] = useState<HeadlineSize>({ wide: 60, high: 12, width: 1072, height: 760 });
  const [file, setFile] = useState<File | null>(null);
  const [pasted, setPasted] = useState({ text: "", cut: false, turn: 0 });
  const [folded, setFolded] = useState(false);
  const [clock] = useState(makeClock);

  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  });
  // Messages stand right above the bar, however many lines it has.
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const root = document.documentElement.style;
    const watcher = new ResizeObserver(() => root.setProperty("--bar", `${element.offsetHeight}px`));
    watcher.observe(element);
    return () => {
      watcher.disconnect();
      root.removeProperty("--bar");
    };
  }, []);

  // One drag is one step to undo: its first change makes the step, and the others go into it.
  const held = useRef<"no" | "first" | "going">("no");
  const stroke = useMemo(() => ({ begin: () => void (held.current = "first"), end: () => void (held.current = "no") }), []);
  useEffect(() => {
    window.addEventListener("pointerup", stroke.end);
    window.addEventListener("pointercancel", stroke.end);
    return () => {
      window.removeEventListener("pointerup", stroke.end);
      window.removeEventListener("pointercancel", stroke.end);
    };
  }, [stroke]);
  const change = useCallback<LabParts["change"]>(
    (next, label) => {
      if (held.current === "going") return amend(next);
      set(next, held.current === "first" ? undefined : label);
      if (held.current === "first") held.current = "going";
    },
    [set, amend],
  );

  const setSide = useCallback(
    (next: Side) => {
      setSideOnly(next);
      clock.rest(next === "end" ? 1 : 0);
    },
    [clock],
  );
  const play = useCallback(() => clock.play(() => (latest.current.tool === "mesh" ? latest.current.mesh : latest.current.gradient).motion), [clock]);
  const open = useCallback((next: Drawer | null) => {
    setDrawer(next);
    peek(null);
  }, []);
  const take = useCallback(
    (item: ToolData, from?: string) => {
      setSide("start");
      setPart("");
      set((now) => applyToolData(now, item, from));
    },
    [set, setSide],
  );
  const chooseTool = (tool: ToolId) => {
    setSide("start");
    setPart("");
    amend((now) => ({ ...now, tool }));
    // A plate that has nothing for the next tool goes.
    setDrawer((now) => ((now === "image" && !hasPicture(tool)) || (now === "presets" && !hasFinish(tool)) ? null : now));
  };

  // --- What is kept, and what a link asks for ------------------------------------------------
  const untouched = state === first && !history.canUndo && !history.canRedo;
  const { ready, refused } = useDraft<LabState>("lab", untouched ? null : state, (stored) => reset(cleanState(stored)));
  useClassicWork("lab", {
    ready,
    empty: untouched,
    read: () => {
      const work = readClassicState(localStorage);
      return work && workOf(work);
    },
    open: () => {
      const work = readClassicState(localStorage);
      if (!work) return;
      setSide("start");
      setPart("");
      // Before anything has been done here there is nothing to go back to.
      if (untouched) reset(work);
      else set(() => work);
    },
  });
  useEffect(() => {
    if (!ready) return;
    const answer = () => {
      const asked = readAddress(window.location);
      if (!asked) return;
      // A second visit to this address should show the work, and not the link once more.
      window.history.replaceState(window.history.state, "", window.location.pathname);
      if (asked.kind === "broken") toast.error("This link is damaged or incomplete, so your own design stays.");
      else if (asked.kind === "tool") amend((now) => ({ ...now, tool: asked.tool }));
      else {
        take(asked.item);
        if (asked.kind === "design") toast("Opened the design from the link", { id: "link", action: { label: "Undo", onClick: undo } });
      }
    };
    // The work from the classic design opens first. A link replaces only what is in its own tool.
    const timer = setTimeout(answer);
    window.addEventListener("hashchange", answer);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("hashchange", answer);
    };
    // Only once the store has answered. What it says later is about our own writing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // --- Files and pasted code -------------------------------------------------------------------
  const showCss = useCallback(
    (text: string) => {
      setPasted(({ turn }) => ({ text: text.slice(0, LONGEST_CSS), cut: text.length > LONGEST_CSS, turn: turn + 1 }));
      open("paste");
    },
    [open],
  );
  const takeFile = async (next: File) => {
    if (/\.json$/i.test(next.name) || next.type === "application/json") {
      const designs = readSaved(await next.text());
      if (!designs?.length) return void toast.error("There are no designs from GradientLab in this file.");
      let result: { added: string[]; known: number; full: number } = { added: [], known: 0, full: 0 };
      const stored = await changeShelf((list) => {
        const { list: merged, ...counts } = mergeSaved(list, designs);
        result = counts;
        return merged;
      });
      if (!stored) return void toast.error("This browser does not let the site keep anything, so the designs were not imported.");
      open("saved");
      const more = [
        result.known ? plural(result.known, "{count} was there already.", "{count} were there already.") : "",
        result.full ? plural(result.full, "{count} did not fit: the shelf is full.", "{count} did not fit: the shelf is full.") : "",
      ].filter(Boolean);
      const { added } = result;
      toast.success(plural(added.length, "{count} design imported", "{count} designs imported"), {
        id: "imported",
        description: more.join(" ") || undefined,
        action: added.length ? { label: "Undo", onClick: () => void changeShelf((list) => list.filter((one) => !added.includes(one.id))) } : undefined,
      });
    } else if (/\.(css|txt)$/i.test(next.name)) {
      showCss(await next.text());
    } else {
      setFile(next);
      open("picture");
    }
  };
  const intake = useIntake({
    accept: "image/*,.png,.jpg,.jpeg,.webp,.avif,.gif,.svg,.json,.css,.txt",
    onFiles: ([next]) => void takeFile(next).catch(() => toast.error("This file could not be read.")),
    dropText: t("Drop a picture to read its colours"),
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData("text/plain") ?? "";
      if (event.defaultPrevented || isWriting(event.target) || !text || text.length > LONGEST_CSS || "error" in readCss(text)) return;
      event.preventDefault();
      showCss(text);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, [showCss]);

  // --- Everything that leaves the lab ------------------------------------------------------------
  const copyCode = async () => {
    const output = getOutput(state, t("Use it with:"));
    const shown = output[format] === null ? "css" : format;
    const lacks = output.lacks[shown];
    // Somebody who pastes it elsewhere would only find out there that a part is missing.
    if ((await copy(output[shown] ?? output.css, t(COPIED[shown]))) && lacks) toast.success(COPIED[shown], { id: "copied", description: lacks, duration: 7000 });
  };
  const share = () => void copy(linkTo(window.location, openDesign(state)), t("Share link copied"));
  const surpriseMe = () => {
    setSide("start");
    setPart("");
    set((now) => asNew(surprise(now)));
  };

  const light = hasFinish(state.tool) ? state[state.tool] : null;
  const canPlay = light !== null && moves(light.motion);
  useCommands([
    ...TOOLS.map((tool, i) => ({ id: `tool-${tool}`, title: t("Open {tool}", { tool: t(TOOL_LABELS[tool]) }), group: "Tools", keys: String(i + 1), run: () => chooseTool(tool) })),
    { id: "undo", title: "Undo", group: "Edit", keys: "mod+z", when: history.canUndo, run: undo },
    { id: "redo", title: "Redo", group: "Edit", keys: ["mod+shift+z", "mod+y"], when: history.canRedo, run: history.redo },
    { id: "random", title: "Random design", group: "Edit", keys: "r", run: surpriseMe },
    { id: "presets", title: "Presets", group: "Edit", keys: "p", when: light !== null, run: () => open("presets") },
    { id: "picture", title: "Make a gradient from a picture", group: "Edit", run: () => open("picture"), also: "photo image colours extract" },
    { id: "paste", title: "Paste CSS", group: "Edit", keys: "v", run: () => open("paste"), also: "import parse code" },
    { id: "move", title: "Arrow keys move what is chosen, with Shift in larger steps", group: "Edit", keys: ["left", "right", "up", "down"], onlyKeys: true },
    { id: "remove", title: "Remove the chosen stop, lamp or point", group: "Edit", keys: "delete", onlyKeys: true },
    { id: "play", title: "Play or stop the movement", group: "Motion", keys: "space", when: canPlay, run: () => (clock.get().playing ? clock.rest() : play()) },
    { id: "copy", title: "Copy CSS", group: "Export", keys: "mod+enter", when: drawer !== "paste", run: () => void copyCode() },
    { id: "save", title: "Save this design", group: "Export", keys: "mod+s", run: () => open("saved"), also: "favourites shelf" },
    { id: "open", title: "Open a picture or a file with designs", group: "Export", keys: "mod+o", run: intake.pick, also: "import" },
    { id: "code", title: "Code", group: "Export", keys: "c", run: () => open(drawer === "code" ? null : "code") },
    { id: "image", title: "Export image", group: "Export", keys: "i", when: hasPicture(state.tool), run: () => open("image"), also: "png svg download" },
    { id: "share", title: "Copy a link to this design", group: "Export", keys: "l", run: share },
    { id: "fold", title: folded ? "Show the controls" : "Hide the controls", group: "View", keys: "h", run: () => setFolded(!folded) },
    { id: "close", title: "Close what is open", group: "View", keys: "escape", when: drawer !== null, whileWriting: true, onlyKeys: true, run: () => open(null) },
  ]);

  const lab: LabParts = { state, change, choose: amend, side, setSide, clock, play, part, setPart, headline, measured, drawer, open, peek, take, pickFile: intake.pick, file };
  const seen = peeked ? applyToolData(state, peeked) : state;
  const Fold = folded ? Minimize2 : Maximize2;
  return (
    <LabContext.Provider value={lab}>
      <StrokeProvider value={stroke}>
        <div className="lab" data-folded={folded || undefined} data-drawer={drawer ?? undefined} data-tool={state.tool} onPointerDownCapture={stroke.begin}>
          <h1 className="sr">The lab: gradient, mesh, shadow, text, glass and shape tools</h1>
          <section className="stage" aria-label={t("Preview")} dir="ltr">
            <LabContext.Provider value={{ ...lab, state: seen }}>{PARTS[seen.tool].stage}</LabContext.Provider>
            {/* Nothing else tells where the controls went, so the way back is written on it. */}
            <button type="button" className="fold" aria-label={folded ? undefined : "Hide the controls"} title={folded ? undefined : "Hide the controls"} aria-expanded={!folded} onClick={() => setFolded(!folded)}>
              <Fold size={19} strokeWidth={2} aria-hidden="true" />
              {folded ? <span>{t("Show the controls")}</span> : null}
            </button>
          </section>
          {drawer ? (
            <div className="plates">
              {drawer === "code" ? <CodePlate /> : null}
              {drawer === "presets" ? <PresetsPlate /> : null}
              {drawer === "picture" ? <PicturePlate /> : null}
              {drawer === "paste" ? <PastePlate key={pasted.turn} first={pasted.text} cut={pasted.cut} /> : null}
              {drawer === "saved" ? <SavedPlate /> : null}
              {drawer === "image" ? <ImagePlate /> : null}
            </div>
          ) : null}
          <div className="tools">
            <div role="radiogroup" aria-label={t("Tool")} className="tool-list">
              {TOOLS.map((tool) => {
                const Icon = ICONS[tool];
                return (
                  <label key={tool} className="tool">
                    <input type="radio" name="tool" value={tool} checked={state.tool === tool} onChange={() => chooseTool(tool)} />
                    <Icon size={20} strokeWidth={2} aria-hidden="true" />
                    <span>{TOOL_LABELS[tool]}</span>
                  </label>
                );
              })}
            </div>
            <div className="starts" role="group" aria-label={t("Start from")}>
              {light ? <Start icon={SwatchBook} label="Presets" pressed={drawer === "presets"} onClick={() => open(drawer === "presets" ? null : "presets")} /> : null}
              <Start icon={Dices} label="Random" onClick={surpriseMe} />
              <Start icon={ImageUp} label="Picture" hint="Make a gradient from a picture" pressed={drawer === "picture"} onClick={() => open(drawer === "picture" ? null : "picture")} />
              <Start icon={ClipboardPaste} label="Paste CSS" pressed={drawer === "paste"} onClick={() => open(drawer === "paste" ? null : "paste")} />
            </div>
          </div>
          <section ref={bar} className="bar" aria-label={t("Main settings")}>
            {PARTS[state.tool].bar}
          </section>
          <section className="panel" aria-label={t("All settings")}>
            {PARTS[state.tool].panel}
            {refused ? <p className="hint panel-note">This browser does not let the site keep anything. Copy a link or export your work before you leave.</p> : null}
          </section>
          <Corner history={history} onCopy={() => void copyCode()} onShare={share} />
          {intake.field}
        </div>
      </StrokeProvider>
    </LabContext.Provider>
  );
}

function Start({ icon: Icon, label, hint, pressed, onClick }: { icon: LucideIcon; label: string; hint?: string; pressed?: boolean; onClick: () => void }) {
  return (
    <button type="button" className="door" title={hint} aria-expanded={pressed} onClick={onClick}>
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
