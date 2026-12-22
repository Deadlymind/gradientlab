import { formatColor, round } from "./color";
import { uid } from "./gradient";

export type ShadowLayer = { id: string; x: number; y: number; blur: number; spread: number; color: string; alpha: number; inset: boolean };

export type ShadowDesign = {
  /** "smooth" derives the layers from one elevation value; "layers" edits them by hand. */
  mode: "smooth" | "layers";
  layers: ShadowLayer[];
  elevation: number;
  /** Where the light is, in degrees clockwise from the top. Shadows fall the opposite way. */
  lightAngle: number;
  smoothCount: number;
  softness: number;
  intensity: number;
  shadowColor: string;
  boxColor: string;
  canvasColor: string;
  radius: number;
};

export function makeShadow(partial: Partial<ShadowLayer> = {}): ShadowLayer {
  return { id: uid(), x: 0, y: 8, blur: 24, spread: 0, color: "#0f172a", alpha: 0.18, inset: false, ...partial };
}

/** Offset of a shadow that sits `distance` away from a light at `angle`. */
export function lightOffset(angle: number, distance: number): { x: number; y: number } {
  const rad = (angle * Math.PI) / 180;
  return { x: round(-Math.sin(rad) * distance, 1), y: round(Math.cos(rad) * distance, 1) };
}

/** A stack of shadows that grow and fade with distance, which reads as one soft, realistic shadow. */
export function smoothShadow(d: Pick<ShadowDesign, "elevation" | "lightAngle" | "smoothCount" | "softness" | "intensity" | "shadowColor">): ShadowLayer[] {
  const count = Math.max(2, Math.min(8, Math.round(d.smoothCount)));
  const weights = Array.from({ length: count }, (_, i) => 1 - 0.6 * ((i + 1) / count));
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w, i) => {
    const t = (i + 1) / count;
    const distance = d.elevation * t * t;
    return {
      id: `smooth-${i}`,
      ...lightOffset(d.lightAngle, distance),
      blur: round(distance * d.softness, 1),
      spread: 0,
      color: d.shadowColor,
      alpha: round((d.intensity * w) / total, 3),
      inset: false,
    };
  });
}

export function activeShadows(d: ShadowDesign): ShadowLayer[] {
  return d.mode === "smooth" ? smoothShadow(d) : d.layers;
}

/** Points every layer away from the light while keeping its distance. */
export function aimShadows(layers: ShadowLayer[], angle: number): ShadowLayer[] {
  return layers.map((l) => ({ ...l, ...lightOffset(angle, Math.hypot(l.x, l.y)) }));
}

const px = (v: number) => (v === 0 ? "0" : `${round(v, 1)}px`);

export function shadowCss(layers: Pick<ShadowLayer, "x" | "y" | "blur" | "spread" | "color" | "alpha" | "inset">[], color?: (l: { color: string; alpha: number }) => string): string {
  if (layers.length === 0) return "none";
  return layers
    .map((l) => `${l.inset ? "inset " : ""}${px(l.x)} ${px(l.y)} ${px(l.blur)}${l.spread ? ` ${px(l.spread)}` : ""} ${color ? color(l) : formatColor(l.color, l.alpha)}`)
    .join(", ");
}

export type TextShadowLayer = { id: string; x: number; y: number; blur: number; color: string; alpha: number };

export function textShadowCss(layers: TextShadowLayer[]): string {
  if (layers.length === 0) return "none";
  return layers.map((l) => `${px(l.x)} ${px(l.y)} ${px(l.blur)} ${formatColor(l.color, l.alpha)}`).join(", ");
}

/** The same shadows as `filter: drop-shadow()` calls, for text whose fill is transparent. */
export function dropShadowCss(layers: TextShadowLayer[]): string {
  return layers.map((l) => `drop-shadow(${px(l.x)} ${px(l.y)} ${px(l.blur)} ${formatColor(l.color, l.alpha)})`).join(" ");
}
