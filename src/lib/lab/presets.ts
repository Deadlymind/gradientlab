import { oklchToHex } from "./color";
import { type MeshBlob, type MeshDesign, makeBlob, makeTextShadow } from "./designs";
import { type GradientDesign, type GradientLayer, makeLayer, makeStop } from "./gradient";
import { parseGradient } from "./parse";
import type { TextShadowLayer } from "./shadow";

export type GradientPreset = { name: string; css: string; smooth?: boolean };

/** Presets are plain CSS, read by the same parser as pasted code. */
export const GRADIENT_PRESETS: GradientPreset[] = [
  { name: "Ultraviolet", css: "linear-gradient(135deg in oklch, #5b2bff 0%, #00c2ff 55%, #b6ff3c 100%)" },
  { name: "Peach Fizz", css: "linear-gradient(120deg, #ffecd2 0%, #fcb69f 100%)" },
  { name: "Dusk", css: "linear-gradient(160deg, #0f2027 0%, #203a43 50%, #2c5364 100%)" },
  { name: "Citrus", css: "linear-gradient(90deg, #f7971e 0%, #ffd200 100%)" },
  { name: "Lagoon", css: "linear-gradient(135deg, #43e97b 0%, #38f9d7 100%)" },
  { name: "Grape Soda", css: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)" },
  { name: "Ember", css: "linear-gradient(45deg, #ff416c 0%, #ff4b2b 100%)" },
  { name: "Polar", css: "linear-gradient(180deg, #e0eafc 0%, #cfdef3 100%)" },
  { name: "Northern Lights", css: "linear-gradient(100deg in oklch, #00c9a7 0%, #845ec2 100%)" },
  { name: "Mint Cream", css: "linear-gradient(135deg, #d4fc79 0%, #96e6a1 100%)" },
  { name: "Rosewater", css: "linear-gradient(135deg, #ff9a9e 0%, #fecfef 100%)" },
  { name: "Midnight", css: "linear-gradient(135deg, #232526 0%, #414345 100%)" },
  { name: "Mango", css: "linear-gradient(135deg in oklch, #ffe259 0%, #ffa751 100%)" },
  { name: "Orchid", css: "linear-gradient(135deg, #da22ff 0%, #9114ff 100%)" },
  { name: "No Grey Zone", css: "linear-gradient(90deg, #0037ff 0%, #ffe600 100%)", smooth: true },
  { name: "Sunrise", css: "radial-gradient(circle at 50% 100%, #fff1a8 0%, #ff9a5a 35%, #d6336c 70%, #3b1c6e 100%)" },
  { name: "Spotlight", css: "radial-gradient(circle at 30% 30%, #ffffff 0%, #a5b4fc 40%, #312e81 100%)" },
  { name: "Colour Wheel", css: "conic-gradient(from 0deg in oklch longer hue, #ff0055 0%, #ff0055 100%)" },
  { name: "Pie Chart", css: "conic-gradient(#ff6b6b 0% 25%, #ffd93d 25% 50%, #6bcb77 50% 75%, #4d96ff 75% 100%)" },
  { name: "Hazard Stripes", css: "repeating-linear-gradient(45deg, #111827 0px, #111827 12px, #fbbf24 12px, #fbbf24 24px)" },
  { name: "Vinyl", css: "repeating-radial-gradient(circle, #18181b 0px, #18181b 4px, #3f3f46 4px, #3f3f46 8px)" },
  { name: "Sunburst", css: "repeating-conic-gradient(from 0deg, #fde68a 0% 5%, #f59e0b 5% 10%)" },
  {
    name: "Neon Glow",
    css: "radial-gradient(circle at 20% 20%, rgba(255, 0, 128, 0.85) 0%, rgba(255, 0, 128, 0) 55%), radial-gradient(circle at 80% 80%, rgba(0, 194, 255, 0.85) 0%, rgba(0, 194, 255, 0) 55%), linear-gradient(135deg, #1e1b4b 0%, #0f172a 100%)",
  },
  {
    name: "Blueprint",
    css: "repeating-linear-gradient(0deg, rgba(255, 255, 255, 0.18) 0px, rgba(255, 255, 255, 0.18) 1px, rgba(255, 255, 255, 0) 1px, rgba(255, 255, 255, 0) 24px), repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.18) 0px, rgba(255, 255, 255, 0.18) 1px, rgba(255, 255, 255, 0) 1px, rgba(255, 255, 255, 0) 24px), linear-gradient(135deg, #1d4ed8 0%, #1e3a8a 100%)",
  },
];

export function presetDesign(preset: GradientPreset): GradientDesign {
  const parsed = parseGradient(preset.css);
  const layers = parsed?.layers ?? [makeLayer()];
  if (preset.smooth) layers.forEach((l) => (l.smooth = true));
  return { layers, activeId: layers[0].id };
}

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

/** Two to four colours that step around the hue wheel by a fixed amount, built in OKLCH so they stay vivid. */
function harmony(count: number): string[] {
  const start = rand(0, 360);
  const step = pick([25, 40, 60, 90, 120, -40, -60]);
  const light = rand(0.62, 0.82);
  const chroma = rand(0.12, 0.24);
  return Array.from({ length: count }, (_, i) => oklchToHex(Math.min(0.95, Math.max(0.3, light + (i - (count - 1) / 2) * rand(-0.12, 0.12))), chroma, start + step * i));
}

export function randomGradient(): GradientDesign {
  const type = pick<GradientLayer["type"]>(["linear", "linear", "linear", "radial", "conic"]);
  const colors = harmony(pick([2, 2, 3, 3, 4]));
  // A conic gradient ends where it began, so it closes without a seam.
  if (type === "conic") colors.push(colors[0]);
  const stops = colors.map((c, i) => makeStop(c, Math.round((i / (colors.length - 1)) * 100)));
  const layer = makeLayer({
    type,
    angle: Math.round(rand(0, 360) / 15) * 15,
    shape: pick(["circle", "ellipse"]),
    x: type === "linear" ? 50 : Math.round(rand(15, 85)),
    y: type === "linear" ? 50 : Math.round(rand(15, 85)),
    space: pick(["srgb", "oklch", "oklch", "oklab"]),
    stops,
  });
  return { layers: [layer], activeId: layer.id };
}

export function randomMesh(): MeshDesign {
  const count = pick([4, 5, 6]);
  const colors = harmony(count);
  const blobs: MeshBlob[] = colors.map((c) => makeBlob(c, Math.round(rand(5, 95)), Math.round(rand(5, 95)), Math.round(rand(45, 70))));
  return { base: oklchToHex(rand(0.9, 0.97), 0.03, rand(0, 360)), blobs, activeId: blobs[0].id };
}

export const MESH_PRESETS: { name: string; base: string; blobs: [string, number, number, number][] }[] = [
  { name: "Aurora", base: "#0b1026", blobs: [["#5b2bff", 12, 18, 60], ["#00c2ff", 85, 12, 55], ["#b6ff3c", 70, 90, 50], ["#ff3d8b", 10, 85, 55]] },
  { name: "Sorbet", base: "#fff7ed", blobs: [["#ff9a9e", 15, 20, 60], ["#fad0c4", 85, 15, 60], ["#a18cd1", 80, 85, 55], ["#fbc2eb", 15, 85, 60], ["#ffd86f", 50, 50, 45]] },
  { name: "Deep Sea", base: "#03111f", blobs: [["#0ea5e9", 20, 25, 60], ["#14b8a6", 80, 30, 55], ["#1d4ed8", 50, 90, 65], ["#a78bfa", 90, 85, 40]] },
  { name: "Paper", base: "#fafaf9", blobs: [["#fde68a", 10, 10, 50], ["#bfdbfe", 90, 20, 55], ["#fecaca", 80, 90, 50], ["#bbf7d0", 15, 85, 50]] },
  { name: "Lava", base: "#1c0a00", blobs: [["#ff4d00", 25, 75, 60], ["#ffb800", 75, 80, 50], ["#ff006a", 60, 15, 55], ["#7c2d12", 10, 10, 60]] },
];

export function meshPresetDesign(preset: (typeof MESH_PRESETS)[number]): MeshDesign {
  const blobs = preset.blobs.map(([c, x, y, size]) => makeBlob(c, x, y, size));
  return { base: preset.base, blobs, activeId: blobs[0].id };
}

type TextPreset = { name: string; color: string; bg: string; shadows: Omit<TextShadowLayer, "id">[] };

export const TEXT_SHADOW_PRESETS: TextPreset[] = [
  { name: "Soft", color: "#111827", bg: "#f8fafc", shadows: [{ x: 0, y: 4, blur: 12, color: "#0f172a", alpha: 0.3 }] },
  { name: "Retro", color: "#fde047", bg: "#1e1b4b", shadows: [{ x: 3, y: 3, blur: 0, color: "#f43f5e", alpha: 1 }, { x: 6, y: 6, blur: 0, color: "#22d3ee", alpha: 1 }] },
  { name: "Neon", color: "#ffffff", bg: "#0b0b12", shadows: [{ x: 0, y: 0, blur: 6, color: "#ffffff", alpha: 0.9 }, { x: 0, y: 0, blur: 18, color: "#ff2bd6", alpha: 0.9 }, { x: 0, y: 0, blur: 42, color: "#ff2bd6", alpha: 0.7 }] },
  { name: "Emboss", color: "#cbd5e1", bg: "#cbd5e1", shadows: [{ x: -1, y: -1, blur: 1, color: "#ffffff", alpha: 0.9 }, { x: 1, y: 1, blur: 1, color: "#475569", alpha: 0.7 }] },
  { name: "Outline", color: "#ffffff", bg: "#f1f5f9", shadows: [{ x: -1, y: -1, blur: 0, color: "#0f172a", alpha: 1 }, { x: 1, y: -1, blur: 0, color: "#0f172a", alpha: 1 }, { x: -1, y: 1, blur: 0, color: "#0f172a", alpha: 1 }, { x: 1, y: 1, blur: 0, color: "#0f172a", alpha: 1 }] },
  { name: "Long", color: "#ffffff", bg: "#2563eb", shadows: Array.from({ length: 8 }, (_, i) => ({ x: i + 1, y: i + 1, blur: 0, color: "#1e3a8a", alpha: 1 })) },
];

export function textPresetShadows(preset: TextPreset): TextShadowLayer[] {
  return preset.shadows.map((s) => makeTextShadow(s));
}
