import { describe, expect, it } from "vitest";
import { AA, coloursBelow, levelOf, mostReadable, veilFor, worstContrast } from "./contrast";
import { makeLayer, makeStop } from "./gradient";

const ramp = [makeLayer({ angle: 90, stops: [makeStop("#000000", 0), makeStop("#ffffff", 100)] })];
const flat = (color: string) => coloursBelow([], color, 100, 100);

describe("contrast below a text", () => {
  it("matches the values of WCAG", () => {
    expect(worstContrast("#ffffff", flat("#000000"))).toBeCloseTo(21, 5);
    // The grey that the guidelines name as the darkest passing one on white: 4.54.
    expect(worstContrast("#767676", flat("#ffffff"))).toBeCloseTo(4.54, 2);
    expect(worstContrast("#ffffff", flat("#ffffff"))).toBe(1);
  });

  it("looks at the area of the text only", () => {
    const left = coloursBelow(ramp, undefined, 1000, 100, { left: 0, top: 40, width: 10, height: 20 });
    // At a tenth of the way the grey is 25.5: luminance 0.0100, so 1.05 / 0.0600.
    expect(worstContrast("#ffffff", left)).toBeCloseTo(17.6, 0);
    expect(worstContrast("#ffffff", coloursBelow(ramp, undefined, 1000, 100))).toBeCloseTo(1, 5);
  });

  it("counts see-through parts as white paper", () => expect(worstContrast("#000000", coloursBelow([], undefined, 10, 10))).toBeCloseTo(21, 5));

  it("chooses the colour that holds out longest", () => {
    expect(mostReadable(["#ffffff", "#1b1430"], flat("#ffd98a")).color).toBe("#1b1430");
    expect(mostReadable(["#ffffff", "#1b1430"], flat("#3a2576")).color).toBe("#ffffff");
  });

  it("finds the thinnest veil that is enough", () => {
    const below = flat("#ff7a66");
    expect(worstContrast("#ffffff", below)).toBeLessThan(AA);
    const veil = veilFor("#ffffff", below);
    expect(veil?.color).toBe("#000000");
    expect(worstContrast("#ffffff", below, veil ?? undefined)).toBeGreaterThanOrEqual(AA);
    expect(worstContrast("#ffffff", below, { color: "#000000", alpha: (veil?.alpha ?? 0) - 0.01 })).toBeLessThan(AA);
    expect(veilFor("#000000", flat("#ffffff"))).toEqual({ color: "#ffffff", alpha: 0 });
    // Between the two no veil reaches 7 : 1 for a middle grey.
    expect(veilFor("#808080", flat("#808080"), 7)).toBeNull();
  });

  it("names the level", () => expect([7, 4.5, 4.49, 3, 2.99].map(levelOf)).toEqual(["AAA", "AA", "AA large", "AA large", "Fail"]));
});
