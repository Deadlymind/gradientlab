import { describe, expect, it } from "vitest";
import { onStep, readNumber } from "./number";

describe("typed numbers", () => {
  it("are read with a comma, a point, a sign and a unit", () => {
    expect(["12", "1,5", "1.5", ".5", "-3", "−3", " 40 % ", "8px", "90°", "2.5 s"].map((text) => readNumber(text))).toEqual([12, 1.5, 1.5, 0.5, -3, -3, 40, 8, 90, 2.5]);
  });
  it("are not read before they are complete, and never guessed", () => {
    expect(["", "-", ",", "1e5", "1.2.3", "1,2,3", "abc", "0x10", "Infinity", "12 34"].map((text) => readNumber(text))).toEqual(Array(10).fill(null));
    expect(readNumber("1.")).toBe(1);
  });
  it("may have a mark for the thousands where such numbers are usual", () => {
    expect(["1,920", "1.920", "1 920", "5’120 px", "1920", "12,5", "1,92"].map((text) => readNumber(text, true))).toEqual([1920, 1920, 1920, 5120, 1920, 12.5, 1.92]);
    expect(["1,920", "1.920"].map((text) => readNumber(text))).toEqual([1.92, 1.92]);
  });
  it("fall on the steps of the scale", () => {
    expect(onStep(0.1 + 0.2, 0, 0.1)).toBe(0.3);
    expect(onStep(7.3, -8, 0.5)).toBe(7.5);
    expect(onStep(33.4, 0, 1)).toBe(33);
  });
});
