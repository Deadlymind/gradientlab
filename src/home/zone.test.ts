import { describe, expect, it } from "vitest";
import { PAIRS, onTheWay, ribbon, weakest } from "./zone";

describe("the dead zone", () => {
  it("is real for every pair on offer: sRGB loses most of the colour, OKLCH keeps most of it", () => {
    for (const [from, to] of PAIRS) {
      expect(weakest(from, to, "srgb").strength).toBeLessThan(0.35);
      expect(weakest(from, to, "oklch").strength).toBeGreaterThan(0.7);
    }
  });
  it("starts and ends with the two colours at full strength", () => {
    expect(onTheWay("#ff5a1f", "#1f8bff", 0, "oklch")).toEqual({ hex: "#ff5a1f", strength: 1 });
    expect(onTheWay("#ff5a1f", "#1f8bff", 1, "srgb").hex).toBe("#1f8bff");
  });
  it("does not divide by nothing between two greys", () => {
    expect(onTheWay("#000000", "#ffffff", 0.5, "oklch").strength).toBe(1);
    expect(ribbon("#808080", "#808080", "oklab")).not.toContain("NaN");
  });
});
