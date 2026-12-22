import Link from "next/link";
import type { CSSProperties } from "react";
import { CLIP_PRESETS, clipCss, glassParts, meshCss } from "@/engine/designs";
import { MESH_PRESETS, TEXT_SHADOW_PRESETS, meshPresetDesign, textPresetShadows } from "@/engine/presets";
import { shadowCss, smoothShadow, textShadowCss } from "@/engine/shadow";
import { defaultState } from "@/engine/state";

const start = defaultState();
const mesh = meshPresetDesign(MESH_PRESETS[1]);
const retro = TEXT_SHADOW_PRESETS[1];
const glass = glassParts({ ...start.glass, blur: 14, tint: "#ffffff", tintAlpha: 0.62, noise: 0.06, radius: 28 });
const slant = CLIP_PRESETS.find(({ name }) => name === "Parallelogram") ?? CLIP_PRESETS[0];

/** Each word is set with the effect it names, and every value comes out of the lab's own engine. */
const WORDS: readonly { tool: string; word: string; text: string; tile: CSSProperties; plate?: CSSProperties; style: CSSProperties }[] = [
  {
    tool: "gradient",
    word: "Gradient",
    text: "Linear, radial and conic, up to eight layers deep, at rest or in motion.",
    tile: {},
    style: { color: "transparent", backgroundClip: "text", WebkitBackgroundClip: "text", backgroundImage: "linear-gradient(90deg in oklch, #7b2fff 0%, #ff3d6e 45%, #ff8a00 100%)" },
  },
  { tool: "mesh", word: "Mesh", text: "Lamps you push around until the light is right.", tile: { backgroundColor: mesh.base, backgroundImage: meshCss(mesh), color: "#1b1430" }, style: {} },
  {
    tool: "shadow",
    word: "Box shadow",
    text: "Set one height, and a stack of soft shadows follows.",
    tile: { backgroundColor: "#eceaf4", color: "#1b1430" },
    plate: { backgroundColor: "#ffffff", borderRadius: 24, boxShadow: shadowCss(smoothShadow({ ...start.shadow, elevation: 60, lightAngle: 330, intensity: 0.34, shadowColor: "#1b1430" })) },
    style: {},
  },
  { tool: "text", word: "Text", text: "Neon, retro, embossed, or filled with a gradient.", tile: { backgroundColor: retro.bg, color: "#ffffff" }, style: { color: retro.color, textShadow: textShadowCss(textPresetShadows(retro)) } },
  {
    tool: "glass",
    word: "Glass",
    text: "Blur, tint, edge and grain, over five backdrops.",
    tile: { backgroundImage: "radial-gradient(circle at 22% 30%, #ff3d8b 0 17%, transparent 17.3%), radial-gradient(circle at 78% 74%, #ffd400 0 22%, transparent 22.3%), linear-gradient(120deg, #3b1c9e, #0d8bd9)", color: "#1b1430" },
    plate: { background: glass.noise ? `${glass.noise}, ${glass.tint}` : glass.tint, backdropFilter: glass.filter, WebkitBackdropFilter: glass.filter, border: glass.border, borderRadius: glass.radius },
    style: {},
  },
  {
    tool: "shape",
    word: "Shape",
    text: "Blobs from eight radii, and any polygon you can drag.",
    tile: {},
    plate: { backgroundImage: "linear-gradient(100deg in oklch, #ffd98a, #ff8066 55%, #d18cff)", color: "#1b1430", clipPath: clipCss({ ...start.shape.clip, type: "polygon", points: slant.points() }) },
    style: {},
  },
];

export function SixWords() {
  return (
    <section className="six" id="tools">
      <h2>Six tools, one workspace</h2>
      <ul>
        {WORDS.map(({ tool, word, text, tile, plate, style }) => (
          <li key={tool} data-tool={tool}>
            <Link href={`/lab/?tool=${tool}`} style={tile}>
              <span className="six-plate" style={plate}>
                <strong style={style}>{word}</strong>
                <span className="six-text">{text}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
