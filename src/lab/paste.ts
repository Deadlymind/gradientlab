/** Turns pasted CSS into something the lab can edit. */
import { MAX_BOX_SHADOWS, MAX_TEXT_SHADOWS, makeMesh, makeTextShadow } from "@/engine/designs";
import { makeGradient } from "@/engine/gradient";
import { BEYOND, parseGradient, parseMesh, parseShadows } from "@/engine/parse";
import { type LabState, cleanLayer, cleanShadowLayer, cleanTextShadow } from "@/engine/state";
import { t } from "@/i18n";

export type Target = "auto" | "gradient" | "box" | "text";
export type Pasted = { kind: Exclude<Target, "auto"> | "mesh"; count: number; warnings: string[]; apply: (state: LabState) => LabState };

/** The same parts within the limits of the lab. Says so when a number had to change. */
function held<T extends object>(parts: readonly T[], clean: (part: unknown) => T, warnings: string[]): T[] {
  const kept = parts.map(clean);
  const changed = kept.some((one, i) => (Object.keys(one) as (keyof T)[]).some((key) => typeof one[key] === "number" && one[key] !== parts[i][key]));
  if (changed && !warnings.includes(t(BEYOND))) warnings.push(t(BEYOND));
  return kept;
}

/** What the text means, or one sentence about why it means nothing. */
export function readCss(text: string, target: Target = "auto"): Pasted | { error: string } {
  const input = text.trim();
  if (!input) return { error: "Paste a CSS value first." };
  if (target === "gradient" || (target === "auto" && /gradient\(/i.test(input))) {
    const mesh = target === "auto" ? parseMesh(input) : null;
    if (mesh) {
      const { base, blobs, veil, warnings } = mesh;
      return { kind: "mesh", count: blobs.length, warnings, apply: (state) => ({ ...state, tool: "mesh", mesh: makeMesh(base, blobs, veil ? { veil } : {}) }) };
    }
    const parsed = parseGradient(input);
    if (!parsed) return { error: "No gradient found. Paste something like linear-gradient(90deg, #f00, #00f)." };
    const { warnings } = parsed;
    const layers = held(parsed.layers, cleanLayer, warnings);
    // Grain, a veil or a movement belonged to the gradient before.
    return { kind: "gradient", count: layers.length, warnings, apply: (state) => ({ ...state, tool: "gradient", gradient: makeGradient(layers) }) };
  }
  const parsed = parseShadows(input, target === "auto" ? undefined : target === "text" ? "text" : "box");
  if (!parsed) return { error: "Could not read a shadow. Paste something like 0 4px 12px rgba(0, 0, 0, 0.2)." };
  const { warnings } = parsed;
  const kind = target === "auto" ? parsed.kind : target === "text" ? "text" : "box";
  const most = kind === "box" ? MAX_BOX_SHADOWS : MAX_TEXT_SHADOWS;
  if (parsed.shadows.length > most) warnings.push(t("Only the first {count} layers were taken. More do not fit.", { count: most }));
  const taken = parsed.shadows.slice(0, most);
  if (kind === "box") {
    const layers = held(taken, cleanShadowLayer, warnings);
    return { kind, count: layers.length, warnings, apply: (state) => ({ ...state, tool: "shadow", shadow: { ...state.shadow, mode: "layers", layers } }) };
  }
  if (taken.some((one) => one.inset || one.spread)) warnings.push(t("A text shadow knows neither spread nor inset, so they were left out."));
  const shadows = held(taken.map(({ x, y, blur, color, alpha }) => makeTextShadow({ x, y, blur, color, alpha })), cleanTextShadow, warnings);
  return { kind, count: shadows.length, warnings, apply: (state) => ({ ...state, tool: "text", text: { ...state.text, shadows } }) };
}
