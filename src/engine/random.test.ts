import { describe, expect, it } from "vitest";
import { surprise } from "./random";
import { TOOLS, cleanToolData, defaultState } from "./state";

describe("a surprise", () => {
  it("changes the open tool and nothing else, and is always a design that the lab would accept", () => {
    for (const tool of TOOLS) {
      for (let i = 0; i < 40; i++) {
        const before = { ...defaultState(), tool };
        const after = surprise(before);
        expect(cleanToolData(tool, after[tool])?.data).toEqual(after[tool]);
        for (const other of TOOLS) if (other !== tool) expect(after[other]).toBe(before[other]);
      }
    }
  });
});
