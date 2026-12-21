import { formatColor, hexToRgb, round } from "./color";
import { FONT_STACKS, clipCss, clipSvg, glassParts, meshLayers, radiusCss } from "./designs";
import { type GradientLayer, layerCss, layersToSvg, visibleLayers } from "./gradient";
import { activeShadows, dropShadowCss, shadowCss, textShadowCss } from "./shadow";
import type { LabState } from "./state";

export type Output = {
  css: string;
  vars: string;
  tailwind: string;
  /** null when the design has no SVG form. */
  svg: string | null;
  notes: { tailwind?: string; svg?: string; css?: string };
};

/** Tailwind arbitrary values use underscores for spaces. */
const tw = (value: string) => value.replace(/,\s+/g, ",").replace(/\s+/g, "_");

const block = (selector: string, lines: (string | false | null | undefined)[]) =>
  `${selector} {\n${lines.filter(Boolean).map((l) => `  ${l}`).join("\n")}\n}`;

export const EXPORT_PREVIEW = { w: 1600, h: 1000 };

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
  const layers = visibleLayers(state.gradient);
  const value = layers.length ? layers.map((l) => layerCss(l)).join(", ") : "none";
  const pretty = layers.length > 1 ? `\n    ${layers.map((l) => layerCss(l)).join(",\n    ")}` : ` ${value}`;
  const { vars, value: varValue } = layers.length ? layerVars(layers, "gradient") : { vars: ["--gradient: none;"], value: "var(--gradient)" };
  const svg = layers.length ? layersToSvg(layers, EXPORT_PREVIEW.w, EXPORT_PREVIEW.h) : null;
  return {
    css: block(".gradient", [`background:${pretty};`]),
    vars: `${block(":root", vars)}\n\n${block(".gradient", [`background: ${varValue};`])}`,
    tailwind: `bg-[${tw(value)}]`,
    svg,
    notes: {
      svg: svg ? "SVG blends in sRGB, so OKLCH and OKLAB layers are baked into extra stops. Use Export image to pick a size." : "Conic gradients have no SVG equivalent. Use Export image to download a PNG instead.",
      css: layers.some((l) => l.space !== "srgb" && !l.smooth) ? "The “in oklch / oklab” syntax needs Chrome 111, Safari 16.2 or Firefox 127 and newer. Turn on Smooth for a version that works everywhere." : undefined,
    },
  };
}

function meshOutput(state: LabState): Output {
  const layers = meshLayers(state.mesh);
  const images = layers.map((l) => layerCss(l));
  const colorVars = state.mesh.blobs.map((b, i) => `--mesh-color-${i + 1}: ${b.color};`);
  const varLayers = state.mesh.blobs.map(
    (b, i) => `radial-gradient(${b.x === 50 && b.y === 50 ? "" : `at ${round(b.x)}% ${round(b.y)}%, `}${b.alpha >= 0.999 ? `var(--mesh-color-${i + 1})` : `color-mix(in srgb, var(--mesh-color-${i + 1}) ${round(b.alpha * 100)}%, transparent)`} 0%, transparent ${round(b.size)}%)`,
  );
  return {
    css: block(".mesh", [`background-color: ${state.mesh.base};`, `background-image:\n    ${images.join(",\n    ")};`]),
    vars: `${block(":root", [`--mesh-base: ${state.mesh.base};`, ...colorVars])}\n\n${block(".mesh", ["background-color: var(--mesh-base);", `background-image:\n    ${varLayers.join(",\n    ")};`])}`,
    tailwind: `bg-[${state.mesh.base}] bg-[${tw(images.join(", "))}]`,
    svg: layersToSvg(layers, EXPORT_PREVIEW.w, EXPORT_PREVIEW.h, state.mesh.base),
    notes: { svg: "Use Export image to download this SVG or a PNG at any size." },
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
