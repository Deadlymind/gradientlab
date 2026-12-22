import { describe, expect, it } from "vitest";
import { chroma, formatColor, formatOklab, mixColors, oklabToRgb, parseColor, rgbToOklab } from "./color";

describe("colours", () => {
  it("agree with the published OKLab values", () => {
    // From the CSS Color 4 reference: red and white.
    rgbToOklab(255, 0, 0).forEach((v, i) => expect(v).toBeCloseTo([0.62796, 0.22486, 0.12585][i], 4));
    rgbToOklab(255, 255, 255).forEach((v, i) => expect(v).toBeCloseTo([1, 0, 0][i], 4));
  });
  it("come back from OKLab unchanged", () => {
    const samples: [number, number, number][] = [[27, 20, 48], [255, 122, 102], [1, 254, 3], [128, 128, 128]];
    for (const rgb of samples) oklabToRgb(...rgbToOklab(...rgb)).forEach((v, i) => expect(Math.abs(v - rgb[i])).toBeLessThan(0.01));
  });
  it("turn grey half way between blue and yellow in sRGB, but not in OKLCH", () => {
    const [blue, yellow] = [{ hex: "#0037ff", alpha: 1 }, { hex: "#ffe600", alpha: 1 }];
    expect(chroma(mixColors(blue, yellow, 0.5, "srgb").hex)).toBeLessThan(0.03);
    // The ends have 0.29 and 0.19. The grey has less than a tenth of that, the way round the wheel keeps at least half.
    expect(chroma(mixColors(blue, yellow, 0.5, "oklch").hex)).toBeGreaterThan((chroma(blue.hex) + chroma(yellow.hex)) / 4);
  });
  it("are read in every common spelling", () => {
    expect(parseColor("#F60")).toEqual({ hex: "#ff6600", alpha: 1 });
    expect(parseColor("#ff660080")?.alpha).toBeCloseTo(0.502, 3);
    expect(parseColor("rgb(100% 0% 0% / 50%)")).toEqual({ hex: "#ff0000", alpha: 0.5 });
    expect(parseColor("hsl(120deg 100% 25%)")).toEqual({ hex: "#008000", alpha: 1 });
    expect(parseColor("hsl(0.5turn, 100%, 50%)")).toEqual({ hex: "#00ffff", alpha: 1 });
    expect(parseColor("#12345")).toBeNull();
    expect(parseColor("var(--x)")).toBeNull();
    expect(parseColor("")).toBeNull();
  });
  it("are written as short as they can be", () => {
    expect(formatColor("#FF0000")).toBe("#ff0000");
    expect(formatColor("#ff0000", 0)).toBe("#ff000000");
    expect(formatColor("#ff0000", 0.25)).toBe("rgba(255, 0, 0, 0.25)");
    expect(formatOklab("#ff0000", 0.5)).toBe("oklab(62.8% 0.2249 0.1258 / 0.5)");
  });
});
