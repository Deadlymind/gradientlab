/** The code of a design in every format the lab offers. */
import { formatColor, hexToRgb, round } from "./color";
import { FONT_STACKS, clipCss, clipSvg, glassParts, meshLayers, radiusCss } from "./designs";
import { type Finish, grainUrl, moves, veilCss } from "./finish";
import { type GradientLayer, layerCss, visibleLayers } from "./gradient";
import { gradientMotionCss, meshMotionCss } from "./motion";
import { activeShadows, dropShadowCss, shadowCss, textShadowCss } from "./shadow";
import type { LabState } from "./state";
import { layersToSvg } from "./svg";

export const FORMATS = ["css", "vars", "tailwind", "svg"] as const;
export type Format = (typeof FORMATS)[number];

export type Output = {
  css: string;
  vars: string;
  tailwind: string;
  /** null when the design has no SVG form. */
  svg: string | null;
  /** One sentence for whoever copies this format, if there is something to know. */
  notes: Partial<Record<Format, string>>;
};

/** Tailwind arbitrary values use underscores for spaces. */
const tw = (value: string) => value.replace(/,\s+/g, ",").replace(/\s+/g, "_");

const block = (selector: string, lines: (string | false | null | undefined)[]) =>
  `${selector} {\n${lines.filter(Boolean).map((l) => `  ${l}`).join("\n")}\n}`;

export const EXPORT_PREVIEW = { w: 1600, h: 1000 };

const list = (images: readonly string[]) => (images.length > 1 ? `\n    ${images.join(",\n    ")}` : ` ${images[0] ?? "none"}`);

/** Grain and veil as custom properties, and their place at the top of the list. */
function finishVars({ grain, veil }: Finish, prefix: string): { vars: string[]; values: string[] } {
  const parts = [...(grain.amount > 0 ? [["grain", grainUrl(grain)]] : []), ...(veil.alpha > 0 ? [["veil", veilCss(veil)]] : [])];
  return { vars: parts.map(([key, value]) => `--${prefix}-${key}: ${value};`), values: parts.map(([key]) => `var(--${prefix}-${key})`) };
}

const GRAIN_LEFT_OUT = "The noise texture is a data URI and is left out of the class list. Copy it from the CSS tab if you need it.";
const MOTION_LEFT_OUT = "This is the still design. The movement is only part of the CSS.";
const STANDS_STILL = "Start and end are the same, so nothing moves yet. Choose End and change an angle, a place or a colour.";
const MOTION_SUPPORT = "Moving custom properties needs Chrome 85, Safari 16.4 or Firefox 128 and newer. Older browsers show the start and jump to the end.";

function finishNote({ grain, motion }: Finish): string | undefined {
  return moves(motion) ? MOTION_LEFT_OUT : grain.amount > 0 ? GRAIN_LEFT_OUT : undefined;
}

function layerVars(layers: GradientLayer[], prefix: string): { vars: string[]; value: string } {
  const vars: string[] = [];
  if (layers.length === 1 && !layers[0].smooth) {
    const layer = layers[0];
    if (layer.type !== "radial") vars.push(`--${prefix}-angle: ${round(layer.angle)}deg;`);
    const css = layerCss(layer, {
      angle: `var(--${prefix}-angle)`,
      color: (stop, i) => {
        vars.push(`--${prefix}-stop-${i + 1}: ${formatColor(stop.color, stop.alpha)};`);
        return `var(--${prefix}-stop-${i + 1})`;
      },
    });
    vars.push(`--${prefix}: ${css};`);
    return { vars, value: `var(--${prefix})` };
  }
  layers.forEach((l, i) => vars.push(`--${prefix}-layer-${i + 1}: ${layerCss(l)};`));
  vars.push(`--${prefix}: ${layers.map((_, i) => `var(--${prefix}-layer-${i + 1})`).join(", ")};`);
  return { vars, value: `var(--${prefix})` };
}

function gradientOutput(state: LabState): Output {
  const design = state.gradient;
  const layers = visibleLayers(design);
  const over = [...(design.grain.amount > 0 ? [grainUrl(design.grain)] : []), ...(design.veil.alpha > 0 ? [veilCss(design.veil)] : [])];
  const images = [...over, ...layers.map((l) => layerCss(l))];
  const { vars, value } = layers.length ? layerVars(layers, "gradient") : { vars: ["--gradient: none;"], value: "var(--gradient)" };
  const finish = finishVars(design, "gradient");
  const svg = layers.length ? layersToSvg(layers, EXPORT_PREVIEW.w, EXPORT_PREVIEW.h, design) : null;
  const moving = design.motion.on ? gradientMotionCss(design, { selector: ".gradient" }) : null;
  const newSyntax = layers.some((l) => l.space !== "srgb" && !l.smooth);
  return {
    css: moving ?? block(".gradient", [`background:${list(images)};`]),
    vars: `${block(":root", [...finish.vars, ...vars])}\n\n${block(".gradient", [`background: ${[...finish.values, value].join(", ")};`])}`,
    tailwind: `bg-[${tw([...(design.veil.alpha > 0 ? [veilCss(design.veil)] : []), ...layers.map((l) => layerCss(l))].join(", ") || "none")}]`,
    svg,
    notes: {
      svg: svg
        ? moving
          ? MOTION_LEFT_OUT
          : "SVG blends in sRGB, so OKLCH and OKLAB layers are baked into extra stops. Use Export image to pick a size."
        : layers.length
          ? "Conic gradients have no SVG equivalent. Use Export image to download a PNG instead."
          : "All layers are hidden, so there is nothing to draw.",
      css: design.motion.on && !moving ? STANDS_STILL : moving ? MOTION_SUPPORT : newSyntax ? "The “in oklch / oklab” syntax needs Chrome 111, Safari 16.2 or Firefox 127 and newer. Turn on Smooth for a version that works everywhere." : undefined,
      vars: moving ? MOTION_LEFT_OUT : undefined,
      tailwind: finishNote(design),
    },
  };
}

function meshOutput(state: LabState): Output {
  const mesh = state.mesh;
  const layers = meshLayers(mesh);
  const veil = mesh.veil.alpha > 0 ? [veilCss(mesh.veil)] : [];
  const images = [...(mesh.grain.amount > 0 ? [grainUrl(mesh.grain)] : []), ...veil, ...layers.map((l) => layerCss(l))];
  const finish = finishVars(mesh, "mesh");
  const colorVars = mesh.blobs.map((b, i) => `--mesh-color-${i + 1}: ${b.color};`);
  const varLayers = mesh.blobs.map(
    (b, i) => `radial-gradient(${b.x === 50 && b.y === 50 ? "" : `at ${round(b.x)}% ${round(b.y)}%, `}${b.alpha >= 0.999 ? `var(--mesh-color-${i + 1})` : `color-mix(in srgb, var(--mesh-color-${i + 1}) ${round(b.alpha * 100)}%, transparent)`} 0%, transparent ${round(b.size)}%)`,
  );
  const moving = mesh.motion.on ? meshMotionCss(mesh, { selector: ".mesh" }) : null;
  return {
    css: moving ?? block(".mesh", [`background-color: ${mesh.base};`, `background-image:${list(images)};`]),
    vars: `${block(":root", [...finish.vars, `--mesh-base: ${mesh.base};`, ...colorVars])}\n\n${block(".mesh", ["background-color: var(--mesh-base);", `background-image:${list([...finish.values, ...varLayers])};`])}`,
    tailwind: `bg-[${mesh.base}] bg-[${tw([...veil, ...layers.map((l) => layerCss(l))].join(", "))}]`,
    svg: layersToSvg(layers, EXPORT_PREVIEW.w, EXPORT_PREVIEW.h, mesh),
    notes: {
      svg: moving ? MOTION_LEFT_OUT : "Use Export image to download this SVG or a PNG at any size.",
      css: mesh.motion.on ? (moving ? MOTION_SUPPORT : STANDS_STILL) : undefined,
      vars: moving ? MOTION_LEFT_OUT : undefined,
      tailwind: finishNote(mesh),
    },
  };
}

function shadowOutput(state: LabState): Output {
  const layers = activeShadows(state.shadow);
  const value = shadowCss(layers);
  const pretty = layers.length > 1 ? `\n    ${value.split(/,\s(?![^(]*\))/).join(",\n    ")}` : ` ${value}`;
  const sameColor = layers.length > 0 && layers.every((l) => l.color === layers[0].color);
  const rgb = sameColor ? hexToRgb(layers[0].color).join(" ") : "";
  const varValue = sameColor ? shadowCss(layers, (l) => `rgb(var(--shadow-color) / ${round(l.alpha, 3)})`) : value;
  return {
    css: block(".shadow", [`box-shadow:${pretty};`]),
    vars: `${block(":root", [sameColor && `--shadow-color: ${rgb};`, `--shadow: ${varValue};`])}\n\n${block(".shadow", ["box-shadow: var(--shadow);"])}`,
    tailwind: `shadow-[${tw(value)}]`,
    svg: null,
    notes: {},
  };
}

function textOutput(state: LabState): Output {
  const t = state.text;
  const gradient = layerCss(t.gradient);
  const shadow = textShadowCss(t.shadows);
  const drop = dropShadowCss(t.shadows);
  const has = t.shadows.length > 0;
  const font = [`font: ${Math.round(t.weight)} ${round(t.fontSize)}px/1.1 ${FONT_STACKS[t.font]};`, t.letterSpacing !== 0 && `letter-spacing: ${round(t.letterSpacing, 1)}px;`];
  if (t.gradientOn) {
    return {
      css: block(".text", [...font, `background: ${gradient};`, "-webkit-background-clip: text;", "background-clip: text;", "color: transparent;", has && `filter: ${drop};`]),
      vars: `${block(":root", [`--text-gradient: ${gradient};`, has && `--text-shadow: ${drop};`])}\n\n${block(".text", ["background: var(--text-gradient);", "-webkit-background-clip: text;", "background-clip: text;", "color: transparent;", has && "filter: var(--text-shadow);"])}`,
      tailwind: [`bg-[${tw(gradient)}]`, "bg-clip-text", "text-transparent", has && `[filter:${tw(drop)}]`].filter(Boolean).join(" "),
      svg: null,
      notes: { css: has ? "Gradient text has a transparent fill, so a text-shadow would show through the letters. The shadow is written as filter: drop-shadow() instead." : undefined },
    };
  }
  return {
    css: block(".text", [...font, `color: ${t.color};`, has && `text-shadow: ${shadow};`]),
    vars: `${block(":root", [`--text-color: ${t.color};`, has && `--text-shadow: ${shadow};`])}\n\n${block(".text", ["color: var(--text-color);", has && "text-shadow: var(--text-shadow);"])}`,
    tailwind: [`text-[${t.color}]`, has && `[text-shadow:${tw(shadow)}]`].filter(Boolean).join(" "),
    svg: null,
    notes: {},
  };
}

function glassOutput(state: LabState): Output {
  const g = state.glass;
  const p = glassParts(g);
  return {
    css: block(".glass", [
      `background-color: ${p.tint};`,
      p.noise && `background-image: ${p.noise};`,
      `-webkit-backdrop-filter: ${p.filter};`,
      `backdrop-filter: saturate(1) ${p.filter};`,
      g.borderWidth > 0 && `border: ${p.border};`,
      `border-radius: ${p.radius};`,
      g.shadow && `box-shadow: ${p.shadow};`,
    ]),
    vars: `${block(":root", [`--glass-tint: ${p.tint};`, `--glass-blur: ${round(g.blur, 1)}px;`, `--glass-saturation: ${round(g.saturation)}%;`, `--glass-border: ${formatColor("#ffffff", g.borderAlpha)};`, `--glass-radius: ${p.radius};`])}\n\n${block(".glass", [
      "background-color: var(--glass-tint);",
      p.noise && `background-image: ${p.noise};`,
      "-webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation));",
      "backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturation));",
      g.borderWidth > 0 && `border: ${round(g.borderWidth, 1)}px solid var(--glass-border);`,
      "border-radius: var(--glass-radius);",
      g.shadow && `box-shadow: ${p.shadow};`,
    ])}`,
    tailwind: [
      `bg-[${tw(p.tint)}]`,
      `backdrop-blur-[${round(g.blur, 1)}px]`,
      `backdrop-saturate-[${round(g.saturation)}%]`,
      g.borderWidth > 0 && `border-[${round(g.borderWidth, 1)}px] border-[${tw(formatColor("#ffffff", g.borderAlpha))}]`,
      `rounded-[${p.radius}]`,
      g.shadow && `shadow-[${tw(p.shadow)}]`,
    ].filter(Boolean).join(" "),
    svg: null,
    notes: { tailwind: g.noise > 0 ? "The noise texture is a data URI and is left out of the class list. Copy it from the CSS tab if you need it." : undefined },
  };
}

function shapeOutput(state: LabState, usage: string): Output {
  if (state.shape.mode === "radius") {
    const value = radiusCss(state.shape.radius);
    return {
      css: block(".shape", [`border-radius: ${value};`]),
      vars: `${block(":root", [`--radius: ${value};`])}\n\n${block(".shape", ["border-radius: var(--radius);"])}`,
      tailwind: `rounded-[${tw(value)}]`,
      svg: null,
      notes: {},
    };
  }
  const value = clipCss(state.shape.clip);
  return {
    css: block(".shape", [`clip-path: ${value};`]),
    vars: `${block(":root", [`--clip: ${value};`])}\n\n${block(".shape", ["clip-path: var(--clip);"])}`,
    tailwind: `[clip-path:${tw(value)}]`,
    svg: clipSvg(state.shape.clip, usage),
    notes: {
      svg:
        state.shape.clip.type === "inset" && state.shape.clip.round > 0
          ? "The rounded corners of inset() are not part of the SVG version."
          : state.shape.clip.type === "circle"
            ? "On an element that is not square the SVG version becomes an ellipse. clip-path: circle() stays round."
            : undefined,
    },
  };
}

export function getOutput(state: LabState, usage = "Use it with:"): Output {
  switch (state.tool) {
    case "gradient": return gradientOutput(state);
    case "mesh": return meshOutput(state);
    case "shadow": return shadowOutput(state);
    case "text": return textOutput(state);
    case "glass": return glassOutput(state);
    case "shape": return shapeOutput(state, usage);
  }
}
