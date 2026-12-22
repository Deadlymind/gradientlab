import { describe, expect, it } from "vitest";
import { gradientCss, layersCss, makeGradient, makeLayer, makeStop, visibleLayers } from "./gradient";
import { getOutput } from "./output";
import { parseGradient, parseShadows } from "./parse";
import { GRADIENT_PRESETS, presetDesign } from "./presets";
import { rasterize } from "./raster";
import { defaultState } from "./state";

const state = defaultState();

describe("the code of a gradient", () => {
  it.each(GRADIENT_PRESETS.map((preset) => [preset.name, preset] as const))("%s paints the same after a round trip through its own CSS", (_, preset) => {
    const design = presetDesign(preset);
    const again = parseGradient(getOutput({ ...state, tool: "gradient", gradient: design }).css);
    expect(again?.warnings).toEqual([]);
    const before = rasterize(visibleLayers(design), 60, 40, "#ffffff");
    const after = rasterize(again?.layers ?? [], 60, 40, "#ffffff");
    let most = 0;
    for (let i = 0; i < before.length; i++) most = Math.max(most, Math.abs(before[i] - after[i]));
    expect(most).toBeLessThanOrEqual(2);
  });

  it("puts grain and veil on top, in every format that can hold them", () => {
    const gradient = makeGradient([makeLayer({ stops: [makeStop("#ff0000", 0), makeStop("#0000ff", 100)] })], { grain: { amount: 20, size: 1 }, veil: { color: "#000000", alpha: 0.3 } });
    const { css, vars, tailwind, svg, notes } = getOutput({ ...state, tool: "gradient", gradient });
    expect(css.indexOf("data:image/svg+xml")).toBeLessThan(css.indexOf("rgba(0, 0, 0, 0.3)"));
    expect(css.indexOf("rgba(0, 0, 0, 0.3)")).toBeLessThan(css.indexOf("#ff0000"));
    expect(vars).toContain("background: var(--gradient-grain), var(--gradient-veil), var(--gradient);");
    expect(tailwind).not.toContain("data:");
    expect(notes.tailwind).toContain("left out");
    expect(svg).toContain('fill-opacity="0.3"');
    expect(svg).toContain('filter="url(#grain)"');
    // Inside url("…") a bare percent sign or hash would end the picture.
    const inside = /url\("data:image\/svg\+xml,([^"]*)"\)/.exec(gradientCss(gradient))?.[1] ?? "";
    expect(inside).not.toMatch(/%(?![0-9A-F]{2})|#|</);
    expect(decodeURIComponent(inside)).toMatch(/^<svg .*<\/svg>$/);
  });

  it("says that nothing moves yet, and writes keyframes once something does", () => {
    const on = { ...state.gradient, motion: { ...state.gradient.motion, on: true } };
    expect(getOutput({ ...state, gradient: on }).notes.css).toContain("Start and end are the same");
    const moving = { ...on, motion: { ...on.motion, to: { [on.layers[0].id]: { angle: 300 } } } };
    expect(getOutput({ ...state, gradient: moving }).css).toContain("@keyframes gradient-moves");
  });

  it("has no SVG for a conic gradient and says why", () => {
    const { svg, notes } = getOutput({ ...state, gradient: presetDesign(GRADIENT_PRESETS.find(({ name }) => name === "Pie Chart") ?? GRADIENT_PRESETS[0]) });
    expect(svg).toBeNull();
    expect(notes.svg).toContain("Conic");
  });
});

describe("the parser", () => {
  const css = (input: string) => layersCss(parseGradient(input)?.layers ?? []);

  it("reads the usual spellings", () => {
    expect(css("background: linear-gradient(to right, #ff7e5f, #feb47b);")).toBe("linear-gradient(90deg, #ff7e5f 0%, #feb47b 100%)");
    expect(css("linear-gradient(red, blue)")).toBe("linear-gradient(180deg, #ff0000 0%, #0000ff 100%)");
    expect(css("linear-gradient(.25turn, red, 30%, blue)")).toBe("linear-gradient(90deg, #ff0000 0%, #0000ff 100%)");
    expect(css("radial-gradient(circle at 30% 20%, hsl(280 90% 60%), rgb(20 20 60) 70%)")).toBe("radial-gradient(circle at 30% 20%, #b83df5 0%, #14143c 70%)");
    expect(css("-webkit-linear-gradient(top, red, blue); background-image: linear-gradient(180deg, red 0%, blue 100%)")).toBe("linear-gradient(180deg, #ff0000 0%, #0000ff 100%)");
  });

  it("spaces stops without a place as CSS does", () => expect(css("linear-gradient(90deg, red, lime 20%, blue, white)")).toBe("linear-gradient(90deg, #ff0000 0%, #00ff00 20%, #0000ff 60%, #ffffff 100%)"));
  it("says what it had to change", () => expect(parseGradient("linear-gradient(to top right, red, notacolour, blue)")?.warnings).toHaveLength(2));
  it("refuses what is no gradient", () => {
    expect(parseGradient("color: red")).toBeNull();
    expect(parseGradient("linear-gradient()")).toBeNull();
    expect(parseGradient("")).toBeNull();
  });
  it("reads shadows with every part", () => {
    expect(parseShadows("box-shadow: 0 1px 2px rgba(0,0,0,.08), inset 0 .5rem 1rem -4px #fff;")?.shadows).toMatchObject([
      { x: 0, y: 1, blur: 2, spread: 0, color: "#000000", alpha: 0.08, inset: false },
      { x: 0, y: 8, blur: 16, spread: -4, color: "#ffffff", alpha: 1, inset: true },
    ]);
    expect(parseShadows("text-shadow: 2px 2px red")?.kind).toBe("text");
    expect(parseShadows("none")).toBeNull();
  });
});
