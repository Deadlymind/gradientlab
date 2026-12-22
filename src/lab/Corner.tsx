"use client";
// The corner that never moves: undo, everything that leaves the lab, and the one dark button.
import { Bookmark, CodeXml, ImageDown, Link2, type LucideIcon, Redo2, Undo2 } from "lucide-react";
import { FORMATS, type Format, getOutput } from "@/engine/output";
import { t } from "@/i18n";
import { type History, printed, useApple } from "@/kit";
import { useLocale } from "@/use-locale";
import type { LabState } from "@/engine/state";
import { type Drawer, hasPicture, useLab } from "./context";
import { FORMAT_NAMES } from "./drawers/CodePlate";
import { chooseFormat, useFormat } from "./format";
import { stopped, tell } from "./parts";

const COPY: Record<Format, string> = { css: "Copy CSS", vars: "Copy variables", tailwind: "Copy Tailwind", svg: "Copy SVG" };

const NO_PICTURE = "Only a gradient, a mesh or a shape can be exported as an image.";

const DOORS: { drawer: Drawer; label: string; hint: string; icon: LucideIcon }[] = [
  { drawer: "saved", label: "Save", hint: "Save this design, or open a saved one", icon: Bookmark },
  { drawer: "code", label: "Code", hint: "Shows the code while you change the design", icon: CodeXml },
  { drawer: "image", label: "Image", hint: "Export image", icon: ImageDown },
];

export function Corner({ history, onCopy, onShare }: { history: History<LabState>; onCopy: () => void; onShare: () => void }) {
  useLocale();
  useApple();
  const { state, drawer, open } = useLab();
  const format = useFormat();
  const output = getOutput(state);
  const shown = output[format] === null ? "css" : format;
  return (
    <div className="corner">
      <div className="corner-tools">
        <button type="button" className="icon-button" disabled={!history.canUndo} aria-label={t("Undo")} title={`${t("Undo")} (${printed("mod+z").join(" ")})`} translate="no" onClick={history.undo}>
          <Undo2 size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <button type="button" className="icon-button" disabled={!history.canRedo} aria-label={t("Redo")} title={`${t("Redo")} (${printed("mod+shift+z").join(" ")})`} translate="no" onClick={history.redo}>
          <Redo2 size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        {DOORS.map(({ drawer: one, label, hint, icon: Icon }) => {
          const off = one === "image" && !hasPicture(state.tool);
          return (
            // It stays in its place where it has nothing to give, and says why when it is pressed.
            <button key={one} type="button" className="door" {...stopped(off, NO_PICTURE)} aria-expanded={off ? undefined : drawer === one} title={off ? NO_PICTURE : hint} onClick={() => (off ? tell(NO_PICTURE) : open(drawer === one ? null : one))}>
              <Icon size={20} strokeWidth={2} aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
        <button type="button" className="door" title="Copy a link to this design" onClick={onShare}>
          <Link2 size={20} strokeWidth={2} aria-hidden="true" />
          <span>Link</span>
        </button>
      </div>
      <div className="corner-copy">
        <button type="button" className="btn" onClick={onCopy}>
          {COPY[shown]}
        </button>
        <select value={shown} aria-label="Code format" onChange={(event) => chooseFormat(event.target.value as Format)}>
          {FORMATS.map((one) => (
            <option key={one} value={one} disabled={output[one] === null}>
              {t(FORMAT_NAMES[one])}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
