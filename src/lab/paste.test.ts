import { describe, expect, it } from "vitest";
import { meshLayers } from "@/engine/designs";
import { activeLayer, visibleLayers } from "@/engine/gradient";
import { getOutput } from "@/engine/output";
import { rasterize } from "@/engine/raster";
import { activeShadows } from "@/engine/shadow";
import { type LabState, cleanState, defaultState } from "@/engine/state";
import { type Pasted, readCss } from "./paste";

const read = (text: string, target?: Parameters<typeof readCss>[1]): Pasted => {
  const pasted = readCss(text, target);
  if ("error" in pasted) throw new Error(pasted.error);
  return pasted;
};

/** What stands on the stage, as pixels. */
const look = ({ tool, gradient, mesh }: LabState) => (tool === "mesh" ? rasterize(meshLayers(mesh), 48, 30, mesh.base) : rasterize(visibleLayers(gradient), 48, 30, "#ffffff"));
const furthest = (a: ArrayLike<number>, b: ArrayLike<number>) => Array.from(a).reduce((most, value, i) => Math.max(most, Math.abs(value - b[i])), 0);
const pasted = (css: string) => read(css).apply(defaultState());

describe("the code of the lab, pasted back", () => {
  it.each(["css", "vars", "tailwind"] as const)("is the same gradient and the same mesh, from the format %s", (format) => {
    for (const tool of ["gradient", "mesh"] as const) {
      const before: LabState = { ...defaultState(), tool };
      const css = getOutput(before)[format] ?? "";
      const { warnings, kind } = read(css);
      expect({ warnings, kind }).toEqual({ warnings: [], kind: tool });
      expect(furthest(look(before), look(pasted(css)))).toBeLessThanOrEqual(1);
    }
  });

  it("is the same mesh with a veil over it", () => {
    const before: LabState = { ...defaultState(), tool: "mesh" };
    before.mesh = { ...before.mesh, veil: { color: "#000000", alpha: 0.4 } };
    const after = pasted(getOutput(before).css);
    expect(after.mesh).toMatchObject({ base: before.mesh.base, veil: { color: "#000000", alpha: 0.4 } });
    expect(after.mesh.blobs.map(({ x, y, color, size, alpha }) => [x, y, color, size, alpha])).toEqual(before.mesh.blobs.map(({ x, y, color, size, alpha }) => [x, y, color, size, alpha]));
  });

  it.each(["css", "vars", "tailwind"] as const)("is the same box shadow, from the format %s", (format) => {
    const before: LabState = { ...defaultState(), tool: "shadow" };
    const plain = (state: LabState) => activeShadows(state.shadow).map(({ x, y, blur, spread, color, alpha, inset }) => ({ x, y, blur, spread, color, alpha, inset }));
    expect(plain(pasted(getOutput(before)[format] ?? ""))).toEqual(plain(before));
  });

  it("begins where a movement begins, and says that the movement is left out", () => {
    const before: LabState = { ...defaultState(), tool: "gradient" };
    const { id } = before.gradient.layers[0];
    before.gradient = { ...before.gradient, motion: { ...before.gradient.motion, on: true, to: { [id]: { angle: 30 } } } };
    const { css } = getOutput(before);
    expect(css).toContain("@keyframes");
    expect(read(css).warnings).toEqual([expect.stringContaining("animation")]);
    expect(activeLayer(pasted(css).gradient).angle).toBe(before.gradient.layers[0].angle);
  });
});

describe("Tailwind classes", () => {
  const ends = (css: string) => activeLayer(pasted(css).gradient).stops.map((stop) => stop.color);

  it("are read out of the markup around them", () => {
    expect(ends('<div class="p-4 bg-[linear-gradient(90deg,#ff0000_0%,#0000ff_100%)] rounded-xl">')).toEqual(["#ff0000", "#0000ff"]);
    expect(read('<div className="shadow-[0_4px_12px_-2px_rgba(0,0,0,0.2)]">')).toMatchObject({ kind: "box", warnings: [] });
    expect(pasted("shadow-[0_4px_12px_-2px_rgba(0,0,0,0.2)]").shadow.layers).toMatchObject([{ x: 0, y: 4, blur: 12, spread: -2, alpha: 0.2 }]);
    expect(read("[text-shadow:1px_2px_3px_#ff0000]")).toMatchObject({ kind: "text", count: 1 });
  });

  it("count as they are without a pointer over them, if they say so", () => {
    expect(ends("bg-[linear-gradient(90deg,#ff0000,#0000ff)] hover:bg-[linear-gradient(90deg,#00ff00,#ffff00)]")).toEqual(["#ff0000", "#0000ff"]);
    expect(ends("hover:bg-[linear-gradient(90deg,#00ff00,#ffff00)]")).toEqual(["#00ff00", "#ffff00"]);
  });

  it("say what is left out, as CSS does", () => {
    const state: LabState = { ...defaultState(), tool: "text" };
    expect(read(getOutput(state).tailwind).warnings).toEqual(read(getOutput(state).css).warnings);
  });

  it("leave every other text alone", () => {
    expect(ends('.a[data-x="1"] { background: linear-gradient(90deg, #ff0000, #0000ff) }')).toEqual(["#ff0000", "#0000ff"]);
    expect("error" in readCss("bg-red-500 shadow-lg")).toBe(true);
  });
});

describe("a whole style sheet", () => {
  const ends = (css: string) => activeLayer(pasted(css).gradient).stops.map((stop) => stop.color);

  it.each([
    ["with semicolons", ".a { color: red; background: linear-gradient(90deg, #ff0000, #0000ff); } .b { background: linear-gradient(#00ff00, #ffff00); }"],
    ["without the last semicolons", ".a{background:linear-gradient(90deg,#ff0000,#0000ff)} .b{background:linear-gradient(#00ff00,#ffff00)}"],
    ["with values only", "linear-gradient(90deg, #ff0000, #0000ff);\nlinear-gradient(#00ff00, #ffff00);"],
    ["with nothing between them", "linear-gradient(90deg, #ff0000, #0000ff)\nlinear-gradient(#00ff00, #ffff00)"],
    ["with keyframes before them", "@keyframes a { to { background: linear-gradient(#111111, #222222) } } .a { background: linear-gradient(90deg, #ff0000, #0000ff) } .b { background: linear-gradient(#00ff00, #ffff00) }"],
  ])("%s gives its first gradient and says that there are more", (_, css) => {
    expect(ends(css)).toEqual(["#ff0000", "#0000ff"]);
    expect(read(css).warnings).toEqual([expect.stringContaining("more than one gradient")]);
  });

  it("lets the last line win inside one rule, and the standard one over prefixes", () => {
    const css = ".a { background: linear-gradient(#111111, #222222); background: linear-gradient(90deg, #ff0000, #0000ff); background: -moz-linear-gradient(left, #333333, #444444); }";
    expect([ends(css), read(css).warnings]).toEqual([["#ff0000", "#0000ff"], []]);
  });

  it("knows the variables of the same code, the first value of each", () => {
    const css = ":root { --from: #ff0000; --to: var(--Deep); --Deep: #0000ff } .dark { --from: #00ff00 } .a { background: linear-gradient(90deg, var(--from), var(--to, #123123)) }";
    expect([ends(css), read(css).warnings]).toEqual([["#ff0000", "#0000ff"], []]);
    expect(ends('@property --from { syntax: "<color>"; inherits: false; initial-value: #ff0000 } .a { background: linear-gradient(90deg, var(--from), #0000ff) }')).toEqual(["#ff0000", "#0000ff"]);
    expect(read(".a { --x: var(--x); background: linear-gradient(90deg, var(--x), #ff0000, #0000ff) }").warnings).toHaveLength(1);
  });

  it("gives its first set of shadows, or those that were asked for", () => {
    const css = ".a{box-shadow:0 4px 12px rgba(0,0,0,.2)} .b{box-shadow:inset 0 1px 0 #ffffff} h1{text-shadow:1px 2px 3px #ff0000}";
    expect(pasted(css).shadow.layers).toMatchObject([{ y: 4, blur: 12, inset: false }]);
    expect(read(css).warnings).toEqual([expect.stringContaining("more than one set")]);
    expect(read(css, "text")).toMatchObject({ kind: "text", warnings: [] });
  });

  it.each([
    ["background: linear-gradient(red, blue) no-repeat center / 50% 50%", "background-size"],
    ["background: linear-gradient(red, blue); background-size: 400% 400%; animation: move 15s infinite", "background-size, animation"],
    ["background: linear-gradient(red, blue); background-position: 10px 0", "background-position"],
    ["background: linear-gradient(red, transparent), linear-gradient(lime, blue); background-blend-mode: multiply, normal", "background-blend-mode"],
    ["background: linear-gradient(red, blue); -webkit-background-clip: text; color: transparent", "background-clip"],
    ["background: linear-gradient(red, blue); filter: blur(40px); opacity: 50%", "filter, opacity"],
    ["background: linear-gradient(red, blue); box-shadow: 0 1px 2px red", "box-shadow"],
  ])("names what is left out of %s", (css, list) => expect(read(css).warnings).toEqual([`Left out, so it may look different here: ${list}`]));

  it("stays quiet about what changes nothing", () =>
    expect(read("background: linear-gradient(red, rgb(0 0 255 / 50%)) no-repeat fixed center / cover border-box; background-size: 100% 100%; background-position: 0 0; background-blend-mode: normal; border-radius: 12px; filter: none; opacity: 1; animation: none; box-shadow: none").warnings).toEqual([]));
});

describe("the flat colour below a gradient", () => {
  const half = "linear-gradient(90deg, rgb(255 0 0 / 50%), rgb(0 0 255 / 50%))";
  const mix = (a: number, b: number) => Math.round((a + b) / 2);

  it.each([`background: ${half}, #204060`, `background: ${half} #204060`, `background-color: #204060; background-image: ${half}`, `background: ${half}; background-color: #204060`])("shows through: %s", (css) => {
    const { gradient } = pasted(css);
    const pixels = rasterize(visibleLayers(gradient), 200, 1, "#ffffff");
    [mix(255, 0x20), mix(0, 0x40), mix(0, 0x60)].forEach((value, i) => expect(Math.abs(pixels[i] - value)).toBeLessThanOrEqual(2));
    expect(read(css).warnings).toEqual([]);
  });

  it("is left alone where nobody would see it", () => {
    expect(pasted("background: linear-gradient(red, blue), #204060").gradient.layers).toHaveLength(1);
    // The shorthand takes back what was said before it.
    expect(pasted(`background-color: #204060; background: ${half}`).gradient.layers).toHaveLength(1);
  });

  it("makes a mesh of the lamps that other tools write, but not of a circle or a missing ground", () => {
    const lamps = "radial-gradient(at 40% 20%, hsla(28, 100%, 74%, 1) 0px, transparent 50%), radial-gradient(at 80% 0%, #1cd8ff 0px, transparent 50%)";
    expect(pasted(`background-color: #ff99cc; background-image: ${lamps};`)).toMatchObject({ tool: "mesh", mesh: { base: "#ff99cc", blobs: [{ x: 40, y: 20, size: 50 }, { x: 80, y: 0, color: "#1cd8ff", size: 50 }] } });
    expect(pasted(`background-image: ${lamps};`).tool).toBe("gradient");
    expect(pasted(`background-color: #ff99cc; background-image: ${lamps.replace("at 40%", "circle at 40%")};`)).toMatchObject({ tool: "gradient", gradient: { layers: [{}, {}, { stops: [{ color: "#ff99cc" }, {}] }] } });
    expect(read(`background-color: #ff99cc; background-image: ${lamps};`, "gradient").kind).toBe("gradient");
  });

  it("does not hide that a picture was skipped", () => expect(read(`background: ${half}, url(sky.jpg) #204060`).warnings).toEqual([expect.stringContaining("url(sky.jpg)")]));
});

describe("pasted CSS", () => {
  it("opens a gradient in the gradient tool, without the grain and the movement of the one before", () => {
    const before = defaultState();
    before.tool = "glass";
    before.gradient = { ...before.gradient, grain: { amount: 40, size: 1 }, motion: { ...before.gradient.motion, on: true, to: { x: { angle: 3 } } } };
    const after = read("background: linear-gradient(to right, #ff7e5f, #feb47b);").apply(before);
    expect(after.tool).toBe("gradient");
    expect(activeLayer(after.gradient)).toMatchObject({ type: "linear", angle: 90 });
    expect(activeLayer(after.gradient).stops.map((stop) => stop.color)).toEqual(["#ff7e5f", "#feb47b"]);
    expect(after.gradient.grain.amount).toBe(0);
    expect(after.gradient.motion).toMatchObject({ on: false, to: {} });
    expect(after.glass).toBe(before.glass);
  });

  it("tells box shadows and text shadows apart, and lets people decide", () => {
    const box = read("box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 12px 32px -4px rgba(0,0,0,.24)");
    expect([box.kind, box.count]).toEqual(["box", 2]);
    expect(box.apply(defaultState()).shadow).toMatchObject({ mode: "layers", layers: [{ y: 1 }, { y: 12, spread: -4 }] });
    const text = read("text-shadow: 2px 2px 0 #ff0080");
    expect(text.apply(defaultState())).toMatchObject({ tool: "text", text: { shadows: [{ x: 2, y: 2, blur: 0, color: "#ff0080" }] } });
    expect(read("2px 2px 0 #ff0080", "text").kind).toBe("text");
  });

  // Stored work is read back within the limits of the lab, so anything beyond them would look different after a reload.
  it.each([
    ["a shadow far larger than the lab allows", "box-shadow: 0 900px 4000px 500px red", true],
    ["more shadows than fit", `box-shadow: ${Array.from({ length: 20 }, (_, i) => `0 ${i}px 2px red`).join(", ")}`, true],
    ["a text shadow far away", "text-shadow: 0 400px 2px red", true],
    ["a centre far outside", "radial-gradient(circle at 400% 50%, red, blue)", true],
    ["stripes finer than the ruler", "repeating-linear-gradient(90deg, red 0, blue 0.1px)", true],
    ["a gradient longer than the ruler", "linear-gradient(90deg, red 0px, blue 5000px)", true],
    ["a cone of two turns", "conic-gradient(red, blue 200%)", false],
    ["an ordinary gradient", "radial-gradient(circle at 30% 20%, hsl(280 90% 60%), rgb(20 20 60) 70%)", false],
    ["ordinary shadows", "box-shadow: 0 1px 2px rgba(0,0,0,.08), 0 12px 32px -4px rgba(0,0,0,.24), inset 0 1px 0 #fff;", false],
  ])("%s is the same after a reload", (_, css, warns) => {
    const pasted = read(css);
    const after = pasted.apply(defaultState());
    expect(cleanState(JSON.parse(JSON.stringify(after)))).toEqual(after);
    expect(pasted.warnings.length > 0).toBe(warns);
  });

  it("says that a text shadow has no spread", () => expect(read("inset 0 1px 2px 3px red", "text").warnings).toEqual([expect.stringContaining("spread")]));

  it("says what is wrong instead of guessing", () => {
    expect(readCss("  ")).toEqual({ error: "Paste a CSS value first." });
    expect("error" in readCss("color: red", "gradient")).toBe(true);
    expect("error" in readCss("hello")).toBe(true);
  });
});
