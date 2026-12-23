"use client";
import { useState } from "react";
import { asNew } from "@/engine/state";
import { plural, t } from "@/i18n";
import { toast } from "@/kit";
import { Choice } from "@/ui/fields";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { type Pasted, type Target, readCss } from "../paste";
import { Plate } from "./Plate";

const EXAMPLES = [
  { name: "Linear gradient", css: "background: linear-gradient(to right, #ff7e5f, #feb47b);" },
  { name: "Radial gradient", css: "radial-gradient(circle at 30% 20%, hsl(280 90% 60%), rgb(20 20 60) 70%)" },
  { name: "Box shadow", css: "box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 12px 32px -4px rgba(0,0,0,.24), inset 0 1px 0 #fff;" },
  { name: "Text shadow", css: "text-shadow: 2px 2px 0 #ff0080, 4px 4px 0 #00c2ff;" },
];
/** Code, so it reads the same in every language. */
const LIKE_THIS = "background: linear-gradient(…);";
const TARGETS: { value: Target; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "gradient", label: "Gradient" },
  { value: "box", label: "Box shadow" },
  { value: "text", label: "Text shadow" },
];

const found = ({ kind, count }: Pasted) => {
  if (kind === "mesh") return plural(count, "Parsed a mesh with {count} lamp", "Parsed a mesh with {count} lamps");
  if (kind === "gradient") return plural(count, "Parsed {count} gradient layer", "Parsed {count} gradient layers");
  if (kind === "box") return plural(count, "Parsed {count} box-shadow layer", "Parsed {count} box-shadow layers");
  return plural(count, "Parsed {count} text-shadow layer", "Parsed {count} text-shadow layers");
};

export function PastePlate({ first, cut }: { first: string; /** There was more of it than the lab reads. */ cut: boolean }) {
  useLocale();
  const { change, open, setSide } = useLab();
  const [text, setText] = useState(first);
  const [target, setTarget] = useState<Target>("auto");
  const [problem, setProblem] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<readonly string[]>(cut ? [t("This file is very long, so only its beginning was read.")] : []);
  /** Whether the code has been changed since. What was said about it then leaves the screen, but keeps its room, so that the field stays where it is. */
  const [old, setOld] = useState(false);
  const write = (next: string) => {
    setText(next);
    setOld(true);
  };
  const apply = () => {
    const pasted = readCss(text, target);
    setOld(false);
    if ("error" in pasted) {
      setProblem(pasted.error);
      setWarnings([]);
      return;
    }
    setSide("start");
    change((now) => asNew(pasted.apply(now)));
    toast.success(found(pasted), { id: "parsed" });
    setProblem(null);
    setWarnings([...new Set(pasted.warnings)]);
    // What could not be read stays on screen, next to the code it is about.
    if (!pasted.warnings.length) open(null);
  };
  return (
    <Plate title="Paste CSS">
      <p className="hint">Paste a gradient, box-shadow or text-shadow value (with or without the property name) and edit it visually.</p>
      <p className="hint">The Tailwind classes that this lab writes can be read too.</p>
      <textarea
        dir="ltr"
        className="code-field"
        rows={6}
        spellCheck={false}
        aria-label="CSS to parse"
        placeholder={LIKE_THIS}
        aria-describedby="paste-problem"
        aria-invalid={problem && !old ? true : undefined}
        value={text}
        onChange={(event) => write(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.ctrlKey || event.metaKey)) return;
          event.preventDefault();
          apply();
        }}
      />
      <div id="paste-problem" aria-live="polite">
        {problem ? (
          <p className="problem" data-old={old || undefined}>
            {problem}
          </p>
        ) : null}
        {warnings.length ? (
          <ul className="problem" data-old={old || undefined}>
            {warnings.map((warning) => (
              <li key={warning} translate="no">
                {warning}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      <div className="plate-row">
        <Choice label="Read as" value={target} options={TARGETS} onChange={setTarget} />
        <button type="button" className="btn" onClick={apply}>
          Edit this CSS
        </button>
      </div>
      <h3>Examples</h3>
      <ul className="examples">
        {EXAMPLES.map(({ name, css }) => (
          <li key={name}>
            <button type="button" onClick={() => write(css)}>
              <span>{name}</span>
              <code dir="ltr">{css}</code>
            </button>
          </li>
        ))}
      </ul>
    </Plate>
  );
}
