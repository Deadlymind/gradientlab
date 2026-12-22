import { describe, expect, it } from "vitest";
import { activeLayer } from "@/engine/gradient";
import { cleanState, defaultState } from "@/engine/state";
import { type Pasted, readCss } from "./paste";

const read = (text: string, target?: Parameters<typeof readCss>[1]): Pasted => {
  const pasted = readCss(text, target);
  if ("error" in pasted) throw new Error(pasted.error);
  return pasted;
};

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
