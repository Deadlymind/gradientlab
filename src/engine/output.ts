/** The code of a design in every format the lab offers. */
import { formatColor, hexToRgb, round } from "./color";
import { FONT_STACKS, TEXT_ROOM, clipCss, clipSvg, glassParts, meshLayers, radiusCss } from "./designs";
import { type Finish, grainUrl, veilCss } from "./finish";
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
  /** What this format has to leave out of the design. It is said wherever the code is taken. */
  lacks: Partial<Record<Format, string>>;
  /** What else there is to know about it. */
  notes: Partial<Record<Format, readonly string[]>>;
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
const BOTH_LEFT_OUT = "This is the still design without its grain. Copy the CSS if you want the movement and the grain.";
const STANDS_STILL = "Start and end are the same, so nothing moves yet. Choose End and change an angle, a place or a colour.";
const FITS_WORDS = "The box is as wide as its words, so that they get all the colours. To centre it, add margin-inline: auto.";
const DROP_SHADOW = "Gradient text has a transparent fill, so a text-shadow would show through the letters. The shadow is written as filter: drop-shadow() instead.";
const NEW_SYNTAX = "The “in oklch / oklab” syntax needs Chrome 111, Safari 16.2 or Firefox 127 and newer. Turn on Smooth for a version that works everywhere.";
const MOTION_SUPPORT = "Moving custom properties needs Chrome 85, Safari 16.4 or Firefox 128 and newer. Older browsers show the start and jump to the end.";

/** What the formats beside the CSS cannot hold. The grain is an address with quotation marks in it, which no class name can take. */
function finishLacks({ grain }: Finish, moving: boolean): Output["lacks"] {
  const still = moving ? MOTION_LEFT_OUT : undefined;
  return { vars: still, svg: still, tailwind: grain.amount > 0 ? (moving ? BOTH_LEFT_OUT : GRAIN_LEFT_OUT) : still };
}
const some = (...notes: (string | false | null | undefined)[]) => notes.filter((note): note is string => Boolean(note));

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
  const classImages = [...(design.veil.alpha > 0 ? [veilCss(design.veil)] : []), ...layers.map((l) => layerCss(l))];
  return {
    css: moving ?? block(".gradient", [`background:${list(images)};`]),
    vars: `${block(":root", [...finish.vars, ...vars])}\n\n${block(".gradient", [`background: ${[...finish.values, value].join(", ")};`])}`,
    tailwind: classImages.length ? `bg-[${tw(classImages.join(", "))}]` : "bg-none",
    svg,
    lacks: finishLacks(design, moving !== null),
    notes: {
      svg: [svg ? "SVG blends in sRGB, so OKLCH and OKLAB layers are baked into extra stops. Use Export image to pick a size." : layers.length ? "Conic gradients have no SVG equivalent. Use Export image to download a PNG instead." : "All layers are hidden, so there is nothing to draw."],
      css: some(design.motion.on && !moving ? STANDS_STILL : moving && MOTION_SUPPORT, newSyntax && NEW_SYNTAX),
      vars: some(newSyntax && NEW_SYNTAX),
      tailwind: some(newSyntax && NEW_SYNTAX),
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
    lacks: finishLacks(mesh, moving !== null),
    notes: {
      svg: ["Use Export image to download this SVG or a PNG at any size."],
      css: some(mesh.motion.on && (moving ? MOTION_SUPPORT : STANDS_STILL)),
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
  // A shadow has the shape of its box, so the corners belong to it.
  const radius = state.shadow.radius > 0 && `${round(state.shadow.radius)}px`;
  const corners = radius && `border-radius: ${radius};`;
  return {
    css: block(".shadow", [`box-shadow:${pretty};`, corners]),
    vars: `${block(":root", [sameColor && `--shadow-color: ${rgb};`, `--shadow: ${varValue};`])}\n\n${block(".shadow", ["box-shadow: var(--shadow);", corners])}`,
    tailwind: some(`shadow-[${tw(value)}]`, radius && `rounded-[${radius}]`).join(" "),
    svg: null,
    lacks: {},
    notes: {},
  };
}

function textOutput(state: LabState): Output {
  const t = state.text;
  const gradient = layerCss(t.gradient);
  const shadow = textShadowCss(t.shadows);
  const drop = dropShadowCss(t.shadows);
  const has = t.shadows.length > 0;
  const font = `${Math.round(t.weight)} ${round(t.fontSize)}px/1.1 ${FONT_STACKS[t.font]}`;
  const spacing = t.letterSpacing !== 0 && `${round(t.letterSpacing, 1)}px`;
  const type = [`font: ${font};`, spacing && `letter-spacing: ${spacing};`];
  const typeClasses = [`[font:${tw(font)}]`, spacing && `tracking-[${spacing}]`];
  if (t.gradientOn) {
    const box = ["width: fit-content;", `padding: ${TEXT_ROOM};`];
    const clip = ["-webkit-background-clip: text;", "background-clip: text;", "color: transparent;"];
    const [above, beside] = TEXT_ROOM.split(" ");
    const notes = some(FITS_WORDS, has && DROP_SHADOW);
    return {
      css: block(".text", [...type, ...box, `background: ${gradient};`, ...clip, has && `filter: ${drop};`]),
      vars: `${block(":root", [`--text-gradient: ${gradient};`, has && `--text-shadow: ${drop};`])}\n\n${block(".text", [...type, ...box, "background: var(--text-gradient);", ...clip, has && "filter: var(--text-shadow);"])}`,
      tailwind: some(...typeClasses, "w-fit", `px-[${beside}]`, `py-[${above}]`, `bg-[${tw(gradient)}]`, "bg-clip-text", "text-transparent", has && `[filter:${tw(drop)}]`).join(" "),
      svg: null,
      lacks: {},
      notes: { css: notes, vars: notes, tailwind: notes },
    };
  }
  return {
    css: block(".text", [...type, `color: ${t.color};`, has && `text-shadow: ${shadow};`]),
    vars: `${block(":root", [`--text-color: ${t.color};`, has && `--text-shadow: ${shadow};`])}\n\n${block(".text", [...type, "color: var(--text-color);", has && "text-shadow: var(--text-shadow);"])}`,
    tailwind: some(...typeClasses, `text-[${t.color}]`, has && `[text-shadow:${tw(shadow)}]`).join(" "),
    svg: null,
    lacks: {},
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
      `backdrop-filter: ${p.filter};`,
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
    lacks: { tailwind: g.noise > 0 ? GRAIN_LEFT_OUT : undefined },
    notes: {},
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
      lacks: {},
      notes: {},
    };
  }
  const value = clipCss(state.shape.clip);
  return {
    css: block(".shape", [`clip-path: ${value};`]),
    vars: `${block(":root", [`--clip: ${value};`])}\n\n${block(".shape", ["clip-path: var(--clip);"])}`,
    tailwind: `[clip-path:${tw(value)}]`,
    svg: clipSvg(state.shape.clip, usage),
    lacks: { svg: state.shape.clip.type === "inset" && state.shape.clip.round > 0 ? "The rounded corners of inset() are not part of the SVG version." : undefined },
    notes: { svg: some(state.shape.clip.type === "circle" && "On an element that is not square the SVG version becomes an ellipse. clip-path: circle() stays round.") },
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
