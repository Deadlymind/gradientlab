/** Turns pasted CSS into something the lab can edit. */
import { makeTextShadow } from "@/engine/designs";
import { makeGradient, uid } from "@/engine/gradient";
import { parseGradient, parseShadows } from "@/engine/parse";
import type { LabState } from "@/engine/state";

export type Target = "auto" | "gradient" | "box" | "text";
export type Pasted = { kind: Exclude<Target, "auto">; count: number; warnings: string[]; apply: (state: LabState) => LabState };

/** What the text means, or one sentence about why it means nothing. */
export function readCss(text: string, target: Target = "auto"): Pasted | { error: string } {
  const input = text.trim();
  if (!input) return { error: "Paste a CSS value first." };
  if (target === "gradient" || (target === "auto" && /gradient\(/i.test(input))) {
    const parsed = parseGradient(input);
    if (!parsed) return { error: "No gradient found. Paste something like linear-gradient(90deg, #f00, #00f)." };
    const { layers, warnings } = parsed;
    // Grain, a veil or a movement belonged to the gradient before.
    return { kind: "gradient", count: layers.length, warnings, apply: (state) => ({ ...state, tool: "gradient", gradient: makeGradient(layers) }) };
  }
  const parsed = parseShadows(input);
  if (!parsed) return { error: "Could not read a shadow. Paste something like 0 4px 12px rgba(0, 0, 0, 0.2)." };
  const { shadows, warnings } = parsed;
  const kind = target === "auto" ? parsed.kind : target === "text" ? "text" : "box";
  return {
    kind,
    count: shadows.length,
    warnings,
    apply: (state) =>
      kind === "box"
        ? { ...state, tool: "shadow", shadow: { ...state.shadow, mode: "layers", layers: shadows.map((one) => ({ ...one, id: uid() })) } }
        : { ...state, tool: "text", text: { ...state.text, shadows: shadows.map(({ x, y, blur, color, alpha }) => makeTextShadow({ x, y, blur, color, alpha })) } },
  };
}
