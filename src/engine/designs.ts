/** Models and CSS for the mesh, text, glass and shape tools. */
import { formatColor, round } from "./color";
import { type Finish, finishCss, plainFinish, svgUrl } from "./finish";
import { type GradientLayer, layersCss, makeLayer, makeStop, uid } from "./gradient";
import type { TextShadowLayer } from "./shadow";

// --- Mesh ---------------------------------------------------------------------------------

export type MeshBlob = { id: string; x: number; y: number; color: string; alpha: number; /** Where the blob fades out, 10-100 */ size: number };
export type MeshDesign = { base: string; blobs: MeshBlob[]; activeId: string } & Finish;
export const MAX_BLOBS = 12;
export const MAX_BOX_SHADOWS = 12;
export const MAX_TEXT_SHADOWS = 16;

export const makeMesh = (base: string, blobs: MeshBlob[], finish: Partial<Finish> = {}): MeshDesign => ({ base, blobs, activeId: blobs[0].id, ...plainFinish(), ...finish });

export function makeBlob(color: string, x: number, y: number, size = 55, alpha = 1): MeshBlob {
  return { id: uid(), x, y, color, alpha, size };
}

/** A mesh is a stack of radial gradients that each fade from a colour to transparent. */
export function meshLayers(mesh: Pick<MeshDesign, "blobs">): GradientLayer[] {
  return mesh.blobs.map((b) =>
    makeLayer({ id: b.id, type: "radial", shape: "ellipse", size: "farthest-corner", x: b.x, y: b.y, stops: [makeStop(b.color, 0, b.alpha), makeStop(b.color, b.size, 0)] }),
  );
}

/** The `background-image` of a mesh. Its base is the `background-color` below. */
export const meshCss = (mesh: MeshDesign): string => [...finishCss(mesh), layersCss(meshLayers(mesh))].join(", ");

// --- Text ---------------------------------------------------------------------------------

export const SAMPLE_LABEL = "Gradient Lab";

export type TextDesign = {
  /** True while the text is the built-in example, which follows the language of the page. */
  sample?: boolean;
  text: string;
  fontSize: number;
  weight: number;
  font: "sans" | "serif" | "mono";
  letterSpacing: number;
  color: string;
  bg: string;
  gradientOn: boolean;
  gradient: GradientLayer;
  shadows: TextShadowLayer[];
};

export const FONT_STACKS: Record<TextDesign["font"], string> = {
  sans: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
  mono: "ui-monospace, 'SF Mono', Consolas, monospace",
};

/** `background-clip: text` paints nothing outside the box, so a gradient needs room around tall, deep and leaning letters. */
export const TEXT_ROOM = "0.2em 0.12em";

export function makeTextShadow(partial: Partial<TextShadowLayer> = {}): TextShadowLayer {
  return { id: uid(), x: 0, y: 4, blur: 12, color: "#000000", alpha: 0.35, ...partial };
}

// --- Glass --------------------------------------------------------------------------------

export const BACKDROPS = ["aurora", "sunset", "shapes", "grid", "gradient"] as const;
export type Backdrop = (typeof BACKDROPS)[number];

export type GlassDesign = {
  blur: number;
  saturation: number;
  tint: string;
  tintAlpha: number;
  borderWidth: number;
  borderAlpha: number;
  radius: number;
  noise: number;
  shadow: boolean;
  backdrop: Backdrop;
};

/** A tiny grayscale noise tile as a data URI. */
export function noiseUrl(opacity: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='160' height='160' filter='url(#n)' opacity='${round(opacity, 2)}'/></svg>`;
  return svgUrl(svg);
}

export const glassParts = (g: GlassDesign) => ({
  tint: formatColor(g.tint, g.tintAlpha),
  filter: `blur(${round(g.blur, 1)}px) saturate(${round(g.saturation)}%)`,
  border: `${round(g.borderWidth, 1)}px solid ${formatColor("#ffffff", g.borderAlpha)}`,
  radius: `${round(g.radius)}px`,
  shadow: "0 8px 32px rgba(15, 23, 42, 0.18)",
  noise: g.noise > 0 ? noiseUrl(g.noise) : null,
});

// --- Shape: border radius and clip-path ------------------------------------------------------

export type RadiusDesign = {
  mode: "corners" | "blob";
  unit: "px" | "%";
  linked: boolean;
  tl: number;
  tr: number;
  br: number;
  bl: number;
  /** Positions of the four edge handles (0-100) that make the 8-value form. */
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type ClipPoint = { id: string; x: number; y: number };
export type ClipDesign = {
  type: "polygon" | "circle" | "ellipse" | "inset";
  points: ClipPoint[];
  cx: number;
  cy: number;
  r: number;
  rx: number;
  ry: number;
  top: number;
  right: number;
  bottom: number;
  left: number;
  round: number;
};

export type ShapeDesign = { mode: "radius" | "clip"; radius: RadiusDesign; clip: ClipDesign };

export function radiusCss(r: RadiusDesign): string {
  if (r.mode === "blob") {
    const p = (v: number) => `${round(v)}%`;
    return `${p(r.top)} ${p(100 - r.top)} ${p(100 - r.bottom)} ${p(r.bottom)} / ${p(r.left)} ${p(r.right)} ${p(100 - r.right)} ${p(100 - r.left)}`;
  }
  const v = (n: number) => (n === 0 ? "0" : `${round(n)}${r.unit}`);
  if (r.tl === r.tr && r.tr === r.br && r.br === r.bl) return v(r.tl);
  return `${v(r.tl)} ${v(r.tr)} ${v(r.br)} ${v(r.bl)}`;
}

export function clipCss(c: ClipDesign): string {
  const p = (v: number) => `${round(v, 1)}%`;
  if (c.type === "polygon") return `polygon(${c.points.map((pt) => `${p(pt.x)} ${p(pt.y)}`).join(", ")})`;
  if (c.type === "circle") return `circle(${p(c.r)} at ${p(c.cx)} ${p(c.cy)})`;
  if (c.type === "ellipse") return `ellipse(${p(c.rx)} ${p(c.ry)} at ${p(c.cx)} ${p(c.cy)})`;
  return `inset(${p(c.top)} ${p(c.right)} ${p(c.bottom)} ${p(c.left)}${c.round > 0 ? ` round ${round(c.round)}px` : ""})`;
}

/** The clip shape as an SVG `<clipPath>` that scales with the element it is applied to. */
export function clipSvg(c: ClipDesign, usage = "Use it with:"): string {
  const n = (v: number) => round(v / 100, 4);
  let shape: string;
  if (c.type === "polygon") shape = `<polygon points="${c.points.map((pt) => `${n(pt.x)},${n(pt.y)}`).join(" ")}"/>`;
  else if (c.type === "circle") shape = `<circle cx="${n(c.cx)}" cy="${n(c.cy)}" r="${n(c.r)}"/>`;
  else if (c.type === "ellipse") shape = `<ellipse cx="${n(c.cx)}" cy="${n(c.cy)}" rx="${n(c.rx)}" ry="${n(c.ry)}"/>`;
  else shape = `<rect x="${n(c.left)}" y="${n(c.top)}" width="${n(100 - c.left - c.right)}" height="${n(100 - c.top - c.bottom)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0">\n  <defs>\n    <clipPath id="shape" clipPathUnits="objectBoundingBox">\n      ${shape}\n    </clipPath>\n  </defs>\n</svg>\n\n<!-- ${usage.replace(/-{2,}/g, "—")} clip-path: url(#shape); -->`;
}

const pts = (list: number[][]): ClipPoint[] => list.map(([x, y]) => ({ id: uid(), x, y }));

export const CLIP_PRESETS: { name: string; points: () => ClipPoint[] }[] = [
  { name: "Triangle", points: () => pts([[50, 0], [100, 100], [0, 100]]) },
  { name: "Rhombus", points: () => pts([[50, 0], [100, 50], [50, 100], [0, 50]]) },
  { name: "Trapezoid", points: () => pts([[20, 0], [80, 0], [100, 100], [0, 100]]) },
  { name: "Parallelogram", points: () => pts([[25, 0], [100, 0], [75, 100], [0, 100]]) },
  { name: "Pentagon", points: () => pts([[50, 0], [100, 38], [82, 100], [18, 100], [0, 38]]) },
  { name: "Hexagon", points: () => pts([[25, 0], [75, 0], [100, 50], [75, 100], [25, 100], [0, 50]]) },
  { name: "Octagon", points: () => pts([[30, 0], [70, 0], [100, 30], [100, 70], [70, 100], [30, 100], [0, 70], [0, 30]]) },
  { name: "Star", points: () => pts([[50, 0], [61, 35], [98, 35], [68, 57], [79, 91], [50, 70], [21, 91], [32, 57], [2, 35], [39, 35]]) },
  { name: "Arrow", points: () => pts([[0, 30], [60, 30], [60, 0], [100, 50], [60, 100], [60, 70], [0, 70]]) },
  { name: "Chevron", points: () => pts([[75, 0], [100, 50], [75, 100], [0, 100], [25, 50], [0, 0]]) },
  { name: "Message", points: () => pts([[0, 0], [100, 0], [100, 75], [75, 75], [75, 100], [50, 75], [0, 75]]) },
  { name: "Cross", points: () => pts([[35, 0], [65, 0], [65, 35], [100, 35], [100, 65], [65, 65], [65, 100], [35, 100], [35, 65], [0, 65], [0, 35], [35, 35]]) },
  { name: "Slant", points: () => pts([[0, 0], [100, 0], [100, 80], [0, 100]]) },
  { name: "Frame", points: () => pts([[0, 0], [0, 100], [20, 100], [20, 20], [80, 20], [80, 80], [20, 80], [20, 100], [100, 100], [100, 0]]) },
];
