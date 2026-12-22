import { describe, expect, it } from "vitest";
import { onStep, readNumber } from "./number";

describe("typed numbers", () => {
  it("are read with a comma, a point, a sign and a unit", () => {
    expect(["12", "1,5", "1.5", ".5", "-3", "−3", " 40 % ", "8px", "90°", "2.5 s"].map(readNumber)).toEqual([12, 1.5, 1.5, 0.5, -3, -3, 40, 8, 90, 2.5]);
  });
  it("are not read before they are complete, and never guessed", () => {
    expect(["", "-", ",", "1e5", "1.2.3", "1,2,3", "abc", "0x10", "Infinity", "12 34"].map(readNumber)).toEqual(Array(10).fill(null));
    expect(readNumber("1.")).toBe(1);
  });
  it("fall on the steps of the scale", () => {
    expect(onStep(0.1 + 0.2, 0, 0.1)).toBe(0.3);
    expect(onStep(7.3, -8, 0.5)).toBe(7.5);
    expect(onStep(33.4, 0, 1)).toBe(33);
  });
});
