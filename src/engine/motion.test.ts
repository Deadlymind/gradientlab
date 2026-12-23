import { describe, expect, it } from "vitest";
import { makeBlob, makeMesh } from "./designs";
import { moves } from "./finish";
import { layersCss, makeGradient, makeLayer, makeStop } from "./gradient";
import { eased, gradientAt, gradientEnd, gradientMotionCss, meshAt, meshEnd, meshMotionCss, withMovement, writeGradient, writeMesh } from "./motion";
import { GRADIENT_PRESETS, MESH_PRESETS, meshPresetDesign, presetDesign } from "./presets";

const design = makeGradient([makeLayer({ id: "a", angle: 90, stops: [{ ...makeStop("#0037ff", 0), id: "s1" }, { ...makeStop("#ffe600", 100), id: "s2" }] })]);
const turned = (angle: number) => {
  const end = gradientEnd(design);
  return writeGradient(design, { ...end, layers: end.layers.map((layer) => ({ ...layer, angle })) }, "end");
};
const selector = { selector: ".gradient" };

describe("two states", () => {
  it("keeps the start when the end is edited", () => {
    const moved = turned(270);
    expect(moved.layers[0].angle).toBe(90);
    expect(moved.motion.to).toEqual({ a: { angle: 270 } });
    expect(gradientEnd(moved).layers[0].angle).toBe(270);
  });

  it("keeps the end when the start is edited", () => {
    const moved = turned(270);
    const back = writeGradient(moved, { ...moved, layers: moved.layers.map((layer) => ({ ...layer, angle: 10 })) }, "start");
    expect(back.layers[0].angle).toBe(10);
    expect(gradientEnd(back).layers[0].angle).toBe(270);
  });

  it("forgets a difference that is taken back", () => {
    const moved = turned(270);
    const end = gradientEnd(moved);
    expect(writeGradient(moved, { ...end, layers: end.layers.map((layer) => ({ ...layer, angle: 90 })) }, "end").motion.to).toEqual({});
  });

  it("gives a stop added at the end the colour that the start has in that place", () => {
    const end = gradientEnd(design);
    const added = writeGradient(design, { ...end, layers: end.layers.map((layer) => ({ ...layer, stops: [...layer.stops, { ...makeStop("#ff0000", 50), id: "new" }] })) }, "end");
    expect(added.layers[0].stops[2]).toEqual({ id: "new", color: "#808f80", alpha: 1, pos: 50 });
    expect(added.motion.to.new).toEqual({ color: "#ff0000" });
  });

  it("drops the movement of a layer that was removed", () => {
    const two = { ...turned(270), layers: [...turned(270).layers, makeLayer({ id: "b" })] };
    const one = writeGradient(two, { ...two, layers: two.layers.slice(1), activeId: "b" }, "start");
    expect(one.motion.to).toEqual({});
  });

  it("does the same for a mesh and its ground", () => {
    const mesh = makeMesh("#ffffff", [{ ...makeBlob("#ff0000", 10, 10), id: "l" }]);
    const end = meshEnd(mesh);
    const moved = writeMesh(mesh, { ...end, base: "#000000", blobs: [{ ...end.blobs[0], x: 90, size: 80 }] }, "end");
    expect(moved.base).toBe("#ffffff");
    expect(moved.blobs[0].x).toBe(10);
    expect(moved.motion.to).toEqual({ base: { color: "#000000" }, l: { x: 90, size: 80 } });
    expect(meshAt(moved, 0.5).blobs[0]).toMatchObject({ x: 50, size: 67.5 });
  });
});

describe("a first movement", () => {
  it("makes every preset move, and stays inside the picture", () => {
    for (const preset of GRADIENT_PRESETS) {
      const moving = withMovement(presetDesign(preset));
      expect(gradientMotionCss({ ...moving, motion: { ...moving.motion, on: true } }, selector), preset.name).toContain("@keyframes");
      for (const { angle = 0 } of Object.values(moving.motion.to)) expect(angle >= 0 && angle <= 360).toBe(true);
    }
    for (const preset of MESH_PRESETS) {
      const moving = withMovement(meshPresetDesign(preset));
      expect(Object.keys(moving.motion.to)).toHaveLength(preset.blobs.length);
      for (const { x = -1, y = -1 } of Object.values(moving.motion.to)) expect(Math.min(x, y) >= 4 && Math.max(x, y) <= 96).toBe(true);
    }
  });
  it("leaves a movement that is there alone, but forgets parts that are gone", () => {
    const moved = turned(270);
    expect(withMovement({ ...moved, motion: { ...moved.motion, to: { ...moved.motion.to, gone: { x: 1 } } } }).motion.to).toEqual({ a: { angle: 270 } });
  });
});

describe("a moment in between", () => {
  it("is the start at 0 and the end at 1", () => {
    const moved = turned(270);
    expect(layersCss(gradientAt(moved, 0).layers)).toBe(layersCss(moved.layers));
    expect(layersCss(gradientAt(moved, 1).layers)).toBe(layersCss(gradientEnd(moved).layers));
    expect(gradientAt(moved, 0.25).layers[0].angle).toBe(135);
  });

  it("follows the curve that CSS uses for the word", () => {
    // From the formula of the curve, solved by hand for the middle: symmetrical curves pass through it.
    expect(eased("linear", 0.3)).toBeCloseTo(0.3, 6);
    expect(eased("ease-in-out", 0.5)).toBeCloseTo(0.5, 6);
    expect(eased("ease", 0.5)).toBeCloseTo(0.8024, 3);
    expect(eased("ease-in", 0.5)).toBeCloseTo(0.3154, 3);
    expect(eased("ease-out", 0.5)).toBeCloseTo(0.6846, 3);
  });
});

describe("the CSS of a movement", () => {
  it("is null while both states are the same", () => {
    expect(gradientMotionCss(design, selector)).toBeNull();
    expect(moves({ ...design.motion, on: true })).toBe(false);
  });

  it("registers only what moves and turns off when less movement is wanted", () => {
    const css = gradientMotionCss(turned(270), selector) ?? "";
    expect(css).toContain('@property --gradient-angle { syntax: "<angle>"; inherits: false; initial-value: 0deg; }');
    expect(css.match(/@property/g)).toHaveLength(1);
    expect(css).toContain("--gradient-angle: 90deg;");
    expect(css).toContain("linear-gradient(var(--gradient-angle), #0037ff 0%, #ffe600 100%)");
    expect(css).toContain("animation: gradient-moves 8s ease-in-out infinite alternate;");
    expect(css).toContain("--gradient-angle: 270deg;");
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s+\.gradient \{\s+animation: none;/);
  });

  it("writes the colour of the end as oklab(), so that the browser takes the way through OKLab", () => {
    const end = gradientEnd(design);
    const css = gradientMotionCss(writeGradient(design, { ...end, layers: end.layers.map((layer) => ({ ...layer, stops: layer.stops.map((stop) => (stop.id === "s1" ? { ...stop, color: "#ff0000" } : stop)) })) }, "end"), selector) ?? "";
    expect(css).toContain("--gradient-stop-1: #0037ff;");
    // Red in OKLab, from the paper that defined the space: 0.627955, 0.224863, 0.125846.
    expect(css).toContain("--gradient-stop-1: oklab(62.8% 0.2249 0.1258);");
  });

  it("says in which space the colours are blended, because a colour on its way is no plain RGB colour any more", () => {
    // Without the word a browser takes OKLab as soon as one of the colours is an oklab() one.
    const recoloured = (space: "srgb" | "oklch", smooth = false) => {
      const start = makeGradient([{ ...design.layers[0], space, smooth }]);
      const end = gradientEnd(start);
      return gradientMotionCss(writeGradient(start, { ...end, layers: end.layers.map((layer) => ({ ...layer, stops: layer.stops.map((stop) => (stop.id === "s2" ? { ...stop, color: "#ff0000" } : stop)) })) }, "end"), selector);
    };
    expect(recoloured("srgb")).toContain("linear-gradient(90deg in srgb, #0037ff 0%, var(--gradient-stop-2) 100%)");
    expect(recoloured("srgb", true)).toContain("linear-gradient(90deg in srgb, ");
    expect(recoloured("oklch")).toContain("linear-gradient(90deg in oklch, ");
    // Where only the direction moves, nothing has to be said.
    expect(gradientMotionCss(turned(270), selector)).not.toContain("in srgb");
  });

  it("gives the movement a name that CSS accepts, whatever the rule applies to", () => {
    const nameFor = (rule: string) => /@keyframes (.+) \{/.exec(gradientMotionCss(turned(270), { selector: rule }) ?? "")?.[1];
    expect(nameFor(".gradient")).toBe("gradient-moves");
    expect(nameFor(".hero.dawn")).toBe("hero-dawn-moves");
    expect(nameFor("#light > .wide")).toBe("light-wide-moves");
  });

  it("moves every extra stop of the smooth mode, also when a state has two equal colours", () => {
    const smooth = { ...design, layers: [{ ...design.layers[0], smooth: true, smoothSteps: 3 }] };
    const end = gradientEnd(smooth);
    const css = gradientMotionCss(writeGradient(smooth, { ...end, layers: end.layers.map((layer) => ({ ...layer, stops: layer.stops.map((stop) => ({ ...stop, color: "#ff0000" })) })) }, "end"), selector) ?? "";
    expect(css.match(/@property --gradient-stop-\d /g)).toHaveLength(5);
  });

  it("moves lamps and ground of a mesh", () => {
    const mesh = makeMesh("#ffffff", [{ ...makeBlob("#ff0000", 10, 10, 50), id: "l" }]);
    const end = meshEnd(mesh);
    const css = meshMotionCss(writeMesh(mesh, { ...end, base: "#000000", blobs: [{ ...end.blobs[0], x: 90 }] }, "end"), { selector: ".mesh" }) ?? "";
    expect(css).toContain("radial-gradient(at var(--lamp-1-x) 10%, #ff0000 0%, transparent 50%)");
    expect(css).toContain("background-color: oklab(0% 0 0);");
  });
});
