import { describe, expect, it } from "vitest";
import { activeLayer } from "@/engine/gradient";
import { defaultState } from "@/engine/state";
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

  it("says what is wrong instead of guessing", () => {
    expect(readCss("  ")).toEqual({ error: "Paste a CSS value first." });
    expect("error" in readCss("color: red", "gradient")).toBe(true);
    expect("error" in readCss("hello")).toBe(true);
  });
});
