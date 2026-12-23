import { describe, expect, it } from "vitest";
import { AA, coloursBelow, coloursWhile, levelOf, mostReadable, shownRatio, strayOf, veilFor, worstContrast } from "./contrast";
import { makeGradient, makeLayer, makeStop, visibleLayers } from "./gradient";
import { gradientAt, writeGradient } from "./motion";
import { GRADIENT_PRESETS, presetDesign } from "./presets";

// The expected numbers were worked out apart from this code, with the formulas of WCAG 2.
const ramp = [makeLayer({ angle: 90, stops: [makeStop("#000000", 0), makeStop("#ffffff", 100)] })];
const flat = (base: string) => coloursBelow({ layers: [], base }, 100, 100);
const white = { color: "#ffffff" };

/** Lines of white, one pixel wide and 18 % opaque, `gap` pixels apart. */
const lines = (angle: number, gap: number) => makeLayer({ angle, repeating: true, unit: "px", scale: gap, stops: [makeStop("#ffffff", 0, 0.18), makeStop("#ffffff", 100 / gap, 0.18), makeStop("#ffffff", 100 / gap, 0), makeStop("#ffffff", 100, 0)] });

describe("contrast below a text", () => {
  it("matches the values of WCAG", () => {
    expect(worstContrast(white, flat("#000000"))).toBeCloseTo(21, 5);
    // The grey that the guidelines name as the darkest passing one on white: 4.54.
    expect(worstContrast({ color: "#767676" }, flat("#ffffff"))).toBeCloseTo(4.54, 2);
    expect(worstContrast(white, flat("#ffffff"))).toBe(1);
  });

  it("looks at the area of the text only", () => {
    const left = coloursBelow({ layers: ramp }, 1000, 100, { left: 0, top: 40, width: 10, height: 20 });
    // At a tenth of the way the grey is 25.5: luminance 0.0100, so 1.05 / 0.0600.
    expect(worstContrast(white, left)).toBeCloseTo(17.6, 0);
    expect(worstContrast(white, coloursBelow({ layers: ramp }, 1000, 100))).toBeCloseTo(1, 5);
  });

  it("counts see-through parts as white paper", () => expect(worstContrast({ color: "#000000" }, coloursBelow({ layers: [] }, 10, 10))).toBeCloseTo(21, 5));

  it("finds the single pixel where two thin lines cross", () => {
    const paper = { layers: [lines(90, 37), lines(0, 53)], base: "#1d4ed8" };
    // The ground alone gives 6.70, one line 4.62, two lines on top of each other 3.37.
    expect(worstContrast(white, coloursBelow(paper, 1600, 1000))).toBeCloseTo(3.372, 2);
    expect(worstContrast(white, coloursBelow(paper, 1072, 760, { left: 30, top: 44, width: 40, height: 12 }))).toBeCloseTo(3.372, 2);
    // Slanted ones too, and in a strip that no crossing reaches one line is the worst.
    expect(worstContrast(white, coloursBelow({ layers: [lines(30, 41), lines(300, 67)], base: "#1d4ed8" }, 900, 700))).toBeCloseTo(3.372, 1);
    expect(worstContrast(white, coloursBelow({ layers: [lines(90, 37)], base: "#1d4ed8" }, 800, 600, { left: 20, top: 20, width: 40, height: 5 }))).toBeCloseTo(4.617, 2);
  });

  it("does not call the preset Blueprint readable", () => {
    const blueprint = GRADIENT_PRESETS.find(({ name }) => name === "Blueprint");
    const layers = blueprint ? visibleLayers(presetDesign(blueprint)) : [];
    // Every single pixel of this area was looked at for this number. A grid of 24 by 15 places said 5.15.
    expect(worstContrast(white, coloursBelow({ layers }, 1072, 760, { left: 30, top: 44, width: 40, height: 12 }))).toBeCloseTo(3.656, 2);
  });

  it("finds the moment in which a bright line passes below the words", () => {
    // A thin white line wanders over black, and is below the words for a twentieth of the time only.
    const line = (at: number) => [makeStop("#000000", 0), makeStop("#000000", at), makeStop("#ffffff", at), makeStop("#ffffff", at + 1), makeStop("#000000", at + 1), makeStop("#000000", 100)].map((stop, i) => ({ ...stop, id: `s${i}` }));
    const start = makeGradient([makeLayer({ id: "a", angle: 90, stops: line(5) })]);
    const design = writeGradient({ ...start, motion: { ...start.motion, on: true } }, { ...start, layers: [{ ...start.layers[0], stops: line(90) }] }, "end");
    const lightAt = (at: number) => ({ layers: visibleLayers(gradientAt(design, at)) });
    const words = { left: 48, top: 40, width: 4, height: 20 };
    expect(worstContrast(white, coloursBelow(lightAt(0), 1000, 600, words))).toBeCloseTo(21, 5);
    expect(worstContrast(white, coloursWhile(lightAt, 1000, 600, words))).toBeCloseTo(1, 3);
  });

  it("mixes a see-through text with what lies below it", () => {
    // White at 60 % on #5b2bff is (189, 170, 255) on the screen: 3.21, and not the 6.49 of solid white.
    expect(worstContrast({ color: "#ffffff", alpha: 0.6 }, flat("#5b2bff"))).toBeCloseTo(3.21, 2);
    expect(worstContrast(white, flat("#5b2bff"))).toBeCloseTo(6.49, 2);
    // The veil lies below the text: half black makes the ground (46, 22, 128).
    expect(worstContrast({ color: "#ffffff", alpha: 0.6 }, flat("#5b2bff"), { color: "#000000", alpha: 0.5 })).toBeCloseTo(5.7, 1);
    expect(worstContrast({ color: "#ffffff", alpha: 0 }, flat("#5b2bff"))).toBe(1);
  });

  it("allows for a screen that shows every colour a little closer to the text", () => {
    // Four see-through layers: up to two and a half steps of 255, towards the text.
    expect([0, 1, 4, 7].map(strayOf)).toEqual([0, 1, 2.5, 3]);
    const ink = { color: "#1b1430" };
    expect(worstContrast(ink, flat("#ca98f9"))).toBeCloseTo(7.8787, 3);
    expect(worstContrast(ink, flat("#ca98f9"), undefined, 2.5)).toBeCloseTo(7.6595, 3);
    expect(worstContrast(white, flat("#be3f1e"))).toBeCloseTo(5.3583, 3);
    expect(worstContrast(white, flat("#be3f1e"), undefined, 2.5)).toBeCloseTo(5.1936, 3);
    expect(mostReadable(["#ffffff"], flat("#be3f1e"), undefined, 2.5).contrast).toBeCloseTo(5.1936, 3);
    // No colour gets lighter than white.
    expect(worstContrast(white, flat("#ffffff"), undefined, 2.5)).toBe(1);
  });

  it("chooses the colour that holds out longest", () => {
    expect(mostReadable(["#ffffff", "#1b1430"], flat("#ffd98a")).color).toBe("#1b1430");
    expect(mostReadable(["#ffffff", "#1b1430"], flat("#3a2576")).color).toBe("#ffffff");
  });

  it("chooses it for the light as the veil leaves it", () => {
    // Black reads better on this orange, white as soon as half of it is black.
    expect(mostReadable(["#ffffff", "#000000"], flat("#ff7a66")).color).toBe("#000000");
    expect(mostReadable(["#ffffff", "#000000"], flat("#ff7a66"), { color: "#000000", alpha: 0.5 }).color).toBe("#ffffff");
  });

  it("finds the thinnest veil that is enough", () => {
    const below = flat("#ff7a66");
    expect(worstContrast(white, below)).toBeLessThan(AA);
    const veil = veilFor(white, below);
    expect(veil?.color).toBe("#000000");
    expect(worstContrast(white, below, veil ?? undefined)).toBeGreaterThanOrEqual(AA);
    expect(worstContrast(white, below, { color: "#000000", alpha: (veil?.alpha ?? 0) - 0.01 })).toBeLessThan(AA);
    expect(veilFor({ color: "#000000" }, flat("#ffffff"))).toEqual({ color: "#ffffff", alpha: 0 });
    // Between the two no veil reaches 7 : 1 for a middle grey.
    expect(veilFor({ color: "#808080" }, flat("#808080"), 7)).toBeNull();
    // White at 30 % is no more than 2.46 : 1, even on solid black.
    expect(veilFor({ color: "#ffffff", alpha: 0.3 }, flat("#5b2bff"), 3)).toBeNull();
  });

  it("rounds down and names the level", () => {
    expect([4.46, 4.5, 20.999].map(shownRatio)).toEqual(["4.4", "4.5", "20.9"]);
    expect([7, 4.5, 4.49, 3, 2.99].map(levelOf)).toEqual(["AAA", "AA", "AA large", "AA large", "Fail"]);
  });
});
