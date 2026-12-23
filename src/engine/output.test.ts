import { describe, expect, it } from "vitest";
import { hexToRgb } from "./color";
import { TEXT_ROOM } from "./designs";
import { gradientCss, layersCss, makeGradient, makeLayer, makeStop, visibleLayers } from "./gradient";
import { getOutput } from "./output";
import { parseGradient, parseShadows } from "./parse";
import { GRADIENT_PRESETS, presetDesign } from "./presets";
import { rasterize } from "./raster";
import { defaultState } from "./state";

const state = defaultState();

/** What a browser paints at one place, worked out from the stops as they are written in the code. */
function painted(stops: readonly (readonly [string, number])[], at: number, repeating = false): number[] {
  const [first, last] = [stops[0][1], stops[stops.length - 1][1]];
  const span = last - first;
  const place = repeating ? first + ((((at - first) % span) + span) % span) : Math.min(last, Math.max(first, at));
  const next = Math.max(1, stops.findIndex(([, pos]) => pos > place));
  const [[from, a], [to, b]] = place >= last ? [stops[stops.length - 2], stops[stops.length - 1]] : [stops[next - 1], stops[next]];
  return hexToRgb(from).map((value, i) => value + (hexToRgb(to)[i] - value) * ((place - a) / (b - a)));
}

/** The largest difference between that and what the lab makes of the same code. */
function furthestOff(stops: readonly (readonly [string, number])[], repeating = false): number {
  const code = `${repeating ? "repeating-" : ""}linear-gradient(90deg, ${stops.map(([color, pos]) => `${color} ${pos}%`).join(", ")})`;
  const pixels = rasterize(parseGradient(code)?.layers ?? [], 200, 1, "#ffffff");
  let most = 0;
  for (let x = 0; x < 200; x++) painted(stops, (x + 0.5) / 2, repeating).forEach((value, i) => (most = Math.max(most, Math.abs(value - pixels[x * 4 + i]))));
  return most;
}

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
    const { css, vars, tailwind, svg, lacks } = getOutput({ ...state, tool: "gradient", gradient });
    expect(css.indexOf("data:image/svg+xml")).toBeLessThan(css.indexOf("rgba(0, 0, 0, 0.3)"));
    expect(css.indexOf("rgba(0, 0, 0, 0.3)")).toBeLessThan(css.indexOf("#ff0000"));
    expect(vars).toContain("background: var(--gradient-grain), var(--gradient-veil), var(--gradient);");
    expect(tailwind.indexOf("data:image/svg+xml")).toBeLessThan(tailwind.indexOf("rgba(0,0,0,0.3)"));
    expect(lacks).toEqual({});
    expect(svg).toContain('fill-opacity="0.3"');
    const [, filter] = /<filter id="([^"]+)"/.exec(svg ?? "") ?? [];
    expect(svg).toContain(`filter="url(#${filter})"`);
    // Inside url("…") a bare percent sign or hash would end the picture.
    const inside = /url\("data:image\/svg\+xml,([^"]*)"\)/.exec(gradientCss(gradient))?.[1] ?? "";
    expect(inside).not.toMatch(/%(?![0-9A-F]{2})|#|</);
    expect(decodeURIComponent(inside)).toMatch(/^<svg .*<\/svg>$/);
    // A class can hold neither quotation marks nor spaces, so there it is the same drawing in base64.
    expect(tailwind).not.toMatch(/["'\s]/);
    expect(atob(/;base64,([^)]+)\)/.exec(tailwind)?.[1] ?? "")).toBe(decodeURIComponent(inside));
  });

  it("says that nothing moves yet, and writes keyframes once something does", () => {
    const on = { ...state.gradient, motion: { ...state.gradient.motion, on: true } };
    expect(getOutput({ ...state, gradient: on }).notes.css?.join(" ")).toContain("Start and end are the same");
    expect(getOutput({ ...state, gradient: on }).lacks).toEqual({});
    const moving = { ...on, motion: { ...on.motion, to: { [on.layers[0].id]: { angle: 300 } } } };
    expect(getOutput({ ...state, gradient: moving }).css).toContain("@keyframes gradient-moves");
    expect(getOutput({ ...state, gradient: moving }).notes.css?.join(" ")).toContain("Older browsers show the start");
    // Colours on their way have to be blended in a space that is written out, which old browsers do not know.
    const coloured = { ...on, layers: [{ ...on.layers[0], space: "srgb" as const }], motion: { ...on.motion, to: { [on.layers[0].stops[0].id]: { color: "#ff0000" } } } };
    expect(getOutput({ ...state, gradient: coloured }).notes.css?.join(" ")).toContain("may not show it at all");
  });

  it("names what a format cannot hold", () => {
    const moving = { ...state.gradient, motion: { ...state.gradient.motion, on: true, to: { [state.gradient.layers[0].id]: { angle: 300 } } } };
    const { lacks } = getOutput({ ...state, gradient: moving });
    for (const format of ["vars", "tailwind", "svg"] as const) expect(lacks[format], format).toContain("The movement is only part of the CSS");
    expect(lacks.css).toBeUndefined();
  });

  it("takes the noise of the glass along, in the classes too", () => {
    const glass = (noise: number) => getOutput({ ...state, tool: "glass", glass: { ...state.glass, noise } });
    const drawing = /url\("data:image\/svg\+xml,([^"]*)"\)/.exec(glass(0.2).css)?.[1] ?? "";
    expect(atob(/ bg-\[url\(data:image\/svg\+xml;base64,([^)]+)\)\] /.exec(glass(0.2).tailwind)?.[1] ?? "")).toBe(decodeURIComponent(drawing));
    expect(glass(0.2).lacks).toEqual({});
    expect(glass(0).tailwind).not.toContain("url(");
  });

  it("gives every drawing names of its own, so that two of them can stand in one page", () => {
    const names = (code: string | null) => [...(code ?? "").matchAll(/ id="([^"]+)"/g)].map(([, name]) => name);
    const drawing = (name: string) => getOutput({ ...state, gradient: { ...presetDesign(GRADIENT_PRESETS.find((one) => one.name === name) ?? GRADIENT_PRESETS[0]), grain: { amount: 20, size: 1 } } }).svg;
    const [one, other] = [drawing("Ultraviolet"), drawing("Mango")];
    expect(names(one)).toHaveLength(2);
    expect(names(one).filter((name) => names(other).includes(name))).toEqual([]);
    for (const code of [one, other]) expect([...(code ?? "").matchAll(/url\(#([^)]+)\)/g)].map(([, name]) => name).sort()).toEqual(names(code).sort());
    // The same design gives the same code.
    expect(drawing("Mango")).toBe(other);
  });

  it("is no picture at all once every layer is hidden", () => {
    const hidden = { ...state.gradient, layers: state.gradient.layers.map((layer) => ({ ...layer, visible: false })) };
    expect(getOutput({ ...state, gradient: hidden })).toMatchObject({ tailwind: "bg-none", svg: null });
  });

  it("has no SVG for a conic gradient and says why", () => {
    const { svg, notes } = getOutput({ ...state, gradient: presetDesign(GRADIENT_PRESETS.find(({ name }) => name === "Pie Chart") ?? GRADIENT_PRESETS[0]) });
    expect(svg).toBeNull();
    expect(notes.svg?.join(" ")).toContain("Conic");
  });
});

describe("the code of a text", () => {
  const text = { ...state.text, font: "serif" as const, fontSize: 64, weight: 700, letterSpacing: -2 };

  it("has the letters as they stand on the stage, in every format", () => {
    for (const gradientOn of [true, false]) {
      const { css, vars, tailwind } = getOutput({ ...state, tool: "text", text: { ...text, gradientOn } });
      for (const code of [css, vars]) {
        expect(code).toContain("font: 700 64px/1.1 Georgia, 'Times New Roman', serif;");
        expect(code).toContain("letter-spacing: -2px;");
      }
      for (const one of ["[font:700_64px/1.1_Georgia,'Times_New_Roman',serif]", "tracking-[-2px]"]) expect(tailwind.split(" ")).toContain(one);
    }
  });

  it("leaves room for the ends of the letters, because nothing is painted outside the box", () => {
    const { css, vars, tailwind } = getOutput({ ...state, tool: "text", text: { ...text, gradientOn: true } });
    for (const code of [css, vars]) expect(code).toContain(`padding: ${TEXT_ROOM};`);
    // The largest overhang of Georgia, Times, Segoe UI, Consolas and Arial at this line height, measured in their files.
    const [above, beside] = TEXT_ROOM.split(" ").map(parseFloat);
    expect(above).toBeGreaterThan(0.16);
    expect(beside).toBeGreaterThan(0.117);
    for (const one of [`px-[${beside}em]`, `py-[${above}em]`, "w-fit", "bg-clip-text", "text-transparent"]) expect(tailwind.split(" ")).toContain(one);
    expect(getOutput({ ...state, tool: "text", text: { ...text, gradientOn: false } }).css).not.toContain("padding");
  });
});

describe("the code of a shadow", () => {
  it("has the corners of the box, because the shadow has them too", () => {
    const { css, vars, tailwind } = getOutput({ ...state, tool: "shadow", shadow: { ...state.shadow, radius: 18 } });
    for (const code of [css, vars]) expect(code).toMatch(/\.shadow \{\n {2}box-shadow:[^}]+;\n {2}border-radius: 18px;\n\}$/);
    expect(tailwind).toMatch(/^shadow-\[\S+\] rounded-\[18px\]$/);
    expect(getOutput({ ...state, tool: "shadow", shadow: { ...state.shadow, radius: 0 } }).css).not.toContain("radius");
    expect(parseShadows(css)?.warnings).toEqual([]);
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
  it.each([
    ["starts before the element", [["#ff0000", -20], ["#0000ff", 120]], false],
    ["has a whole part before it", [["#ff0000", -50], ["#00ff00", -10], ["#0000ff", 60]], false],
    ["is over before the element begins", [["#ff0000", -50], ["#0000ff", -10]], false],
    ["repeats from before the element", [["#ff0000", -20], ["#ffffff", 5], ["#0000ff", 20]], true],
    ["repeats and has an edge where the element begins", [["#ff0000", -30], ["#ff0000", 0], ["#0000ff", 0], ["#0000ff", 30]], true],
    ["repeats and stands far before the element", [["#ff0000", -130], ["#0000ff", -90]], true],
  ] as const)("paints the same when the gradient %s", (_, stops, repeating) => expect(furthestOff(stops, repeating)).toBeLessThanOrEqual(2));

  it("ends a cone where its turn ends, in the colour it has there", () => {
    expect(css("conic-gradient(red, blue 200%)")).toBe("conic-gradient(from 0deg, #ff0000 0%, #800080 100%)");
    expect(css("conic-gradient(red 0deg, blue 90deg, lime 540deg)")).toBe("conic-gradient(from 0deg, #ff0000 0%, #0000ff 25%, #009966 100%)");
  });

  it("knows how the prefixed spelling turns and names its sides", () => {
    expect(css("-webkit-linear-gradient(top, red, blue)")).toBe("linear-gradient(180deg, #ff0000 0%, #0000ff 100%)");
    expect(css("-webkit-linear-gradient(left, red, blue)")).toBe("linear-gradient(90deg, #ff0000 0%, #0000ff 100%)");
    expect(css("-moz-linear-gradient(0deg, red, blue)")).toBe("linear-gradient(90deg, #ff0000 0%, #0000ff 100%)");
    expect(css("-o-linear-gradient(120deg, red, blue)")).toBe("linear-gradient(330deg, #ff0000 0%, #0000ff 100%)");
    expect(css("-webkit-radial-gradient(30% 20%, circle contain, red, blue)")).toBe(css("radial-gradient(circle closest-side at 30% 20%, red, blue)"));
    expect(parseGradient("-webkit-linear-gradient(left top, red, blue)")).toMatchObject({ layers: [{ angle: 135 }], warnings: [expect.stringContaining("to bottom right")] });
  });

  it("keeps the shape of a gradient with more stops than fit", () => {
    const many = Array.from({ length: 81 }, (_, i): [string, number] => [`#${[128 + 127 * Math.sin(i / 9), 128 + 127 * Math.cos(i / 13), 3 * i].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`, i * 1.25]);
    const parsed = parseGradient(`linear-gradient(90deg, ${many.map(([color, pos]) => `${color} ${pos}%`).join(", ")})`);
    expect(parsed?.layers[0].stops).toHaveLength(40);
    expect(parsed?.warnings).toEqual([expect.stringContaining("81 stops")]);
    expect(furthestOff(many)).toBeLessThanOrEqual(4);
  });

  it("takes the fallback of a variable and says so, and has nothing for one without", () => {
    expect(parseGradient("linear-gradient(90deg, var(--from, rgb(18, 52, 86)), blue)")).toMatchObject({ layers: [{ stops: [{ color: "#123456" }, { color: "#0000ff" }] }], warnings: [expect.stringContaining("--from")] });
    expect(parseGradient("linear-gradient(90deg, var(--from), red, blue)")).toMatchObject({ layers: [{ stops: [{ color: "#ff0000" }, { color: "#0000ff" }] }], warnings: [expect.stringContaining("var(--from)")] });
  });

  it("takes as many layers as the lab has room for", () => {
    const parsed = parseGradient(Array.from({ length: 10 }, () => "linear-gradient(red, blue)").join(", "));
    expect(parsed?.layers).toHaveLength(8);
    expect(parsed?.warnings).toEqual([expect.stringContaining("first 8 layers")]);
  });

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
