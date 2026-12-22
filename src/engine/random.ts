/** A surprise for every tool, within the limits of good taste. */
import { oklchToHex } from "./color";
import { BACKDROPS, CLIP_PRESETS } from "./designs";
import { activeLayer } from "./gradient";
import { randomGradient, randomMesh } from "./presets";
import type { LabState } from "./state";

const between = (min: number, max: number) => min + Math.random() * (max - min);
const whole = (min: number, max: number) => Math.round(between(min, max));
const pick = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export const randomBlob = () => ({ top: whole(25, 75), right: whole(25, 75), bottom: whole(25, 75), left: whole(25, 75) });

/** Another design for the tool that is open. The other tools keep theirs. */
export function surprise(state: LabState): LabState {
  switch (state.tool) {
    case "gradient":
      return { ...state, gradient: randomGradient() };
    case "mesh":
      return { ...state, mesh: randomMesh() };
    case "shadow": {
      const hue = between(0, 360);
      return {
        ...state,
        shadow: {
          ...state.shadow,
          mode: "smooth",
          elevation: whole(8, 80),
          lightAngle: whole(0, 359),
          smoothCount: whole(3, 7),
          softness: whole(10, 30) / 10,
          intensity: whole(18, 50) / 100,
          radius: whole(0, 60),
          shadowColor: oklchToHex(0.28, 0.09, hue),
          boxColor: oklchToHex(0.98, 0.012, hue),
          canvasColor: oklchToHex(0.9, 0.045, hue),
        },
      };
    }
    case "text":
      return { ...state, text: { ...state.text, gradientOn: true, gradient: { ...activeLayer(randomGradient()), type: "linear" } } };
    case "glass":
      return { ...state, glass: { ...state.glass, blur: whole(4, 30), saturation: whole(20, 44) * 5, tintAlpha: whole(5, 40) / 100, radius: whole(6, 48), noise: whole(0, 16) / 100, backdrop: pick(BACKDROPS) } };
    case "shape":
      return state.shape.mode === "radius"
        ? { ...state, shape: { ...state.shape, radius: { ...state.shape.radius, mode: "blob", ...randomBlob() } } }
        : { ...state, shape: { ...state.shape, clip: { ...state.shape.clip, type: "polygon", points: pick(CLIP_PRESETS).points() } } };
  }
}
