"use client";
import { type Format, getOutput } from "@/engine/output";
import { t } from "@/i18n";
import { Code } from "@/ui/Code";
import { Segmented } from "@/ui/Segmented";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { chooseFormat, useFormat } from "../format";
import { Plate } from "./Plate";

export const FORMAT_NAMES: Record<Format, string> = { css: "CSS", vars: "Variables", tailwind: "Tailwind", svg: "SVG" };
const USUAL_NOTES: Partial<Record<Format, string>> = {
  vars: "Custom properties make it easy to use the same value in several places, or to change it later.",
  tailwind: "Tailwind CSS v4 arbitrary-value classes. Paste them into a class attribute.",
};

export function CodePlate() {
  useLocale();
  const { state } = useLab();
  const format = useFormat();
  const output = getOutput(state, t("Use it with:"));
  // A design without an SVG form is shown as CSS, and the choice comes back with the next one that has one.
  const shown = output[format] === null ? "css" : format;
  const code = output[shown] ?? "";
  const notes = [output.lacks[shown], ...(output.notes[shown] ?? []), USUAL_NOTES[shown]].filter((note) => note !== undefined);
  return (
    <Plate title="Code" className="plate-code">
      <Segmented
        label="Code format"
        value={shown}
        options={(["css", "vars", "tailwind", "svg"] as const).map((value) => ({ value, label: value === "vars" ? FORMAT_NAMES[value] : <span translate="no">{FORMAT_NAMES[value]}</span>, disabled: output[value] === null }))}
        onChange={chooseFormat}
      />
      <Code text={code} label={t("Code")} className="code-wrap" />
      {output.svg === null
        ? output.notes.svg?.map((note) => (
            <p key={note} className="hint">
              {note}
            </p>
          ))
        : null}
      {notes.map((note) => (
        <p key={note} className="hint">
          {note}
        </p>
      ))}
    </Plate>
  );
}
