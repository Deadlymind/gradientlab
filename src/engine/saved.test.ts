import { describe, expect, it } from "vitest";
import { MAX_NAME, MAX_SAVED, type Saved, cleanSaved, findSaved, mergeSaved, readSaved, sameWork, writeSaved } from "./saved";
import { type ToolData, applyToolData, asNew, cleanState, defaultState } from "./state";

const state = defaultState();
const one = (id: string, name: string, item: ToolData = { tool: "gradient", data: state.gradient }, at = 1000): Saved => ({ ...item, id, name, at });

describe("the shelf of saved designs", () => {
  it("writes a file that it can read again", () => {
    const list = [one("a", "Sea"), one("b", "Fog", { tool: "glass", data: state.glass }, 2000)];
    expect(readSaved(writeSaved(list))).toEqual(list);
  });

  it("refuses files of other apps, and drops entries that are no designs", () => {
    expect(readSaved('{"a":1}')).toBeNull();
    expect(readSaved("not json")).toBeNull();
    expect(readSaved('{"app":"palettelab","designs":[]}')).toBeNull();
    expect(readSaved('{"app":"gradientlab","designs":[]}')).toEqual([]);
    expect(readSaved(JSON.stringify({ app: "gradientlab", designs: [{ tool: "teapot", data: {} }, 7, one("a", "Sea")] }))?.map((item) => item.name)).toEqual(["Sea"]);
  });

  it("repairs names, dates and doubled ids", () => {
    const [first, second] = cleanSaved([{ ...one("a", `  ${"x".repeat(80)} `), at: -5 }, { ...one("a", ""), at: "soon" }]);
    expect(first.name).toHaveLength(MAX_NAME);
    expect([first.at, second.at]).toEqual([0, 0]);
    expect(second.id).not.toBe(first.id);
  });

  it("adds what is new, counts what is known, and pushes nothing off a full shelf", () => {
    const shelf = [one("a", "Sea")];
    const { list, added, known, full } = mergeSaved(shelf, [one("z", "Sea"), one("a", "Fog", undefined, 3000)]);
    expect([added.length, known, full]).toEqual([1, 1, 0]);
    expect(list.find((item) => item.id === added[0])?.name).toBe("Fog");
    expect(list.map((item) => item.name)).toEqual(["Fog", "Sea"]);
    expect(new Set(list.map((item) => item.id)).size).toBe(2);
    const crowded = Array.from({ length: MAX_SAVED }, (_, i) => one(`n${i}`, `Design ${i}`));
    expect(mergeSaved(crowded, [one("late", "Late")])).toMatchObject({ added: [], known: 0, full: 1 });
  });

  it("finds every word in any order, without accents", () => {
    const list = [one("a", "Été à la mer"), one("b", "Mer noire", { tool: "mesh", data: state.mesh })];
    expect(findSaved(list, "MER ete").map((item) => item.id)).toEqual(["a"]);
    expect(findSaved(list, "mesh mer").map((item) => item.id)).toEqual(["b"]);
    expect(findSaved(list, " ")).toHaveLength(2);
  });

  it("knows whether a design has changed, whatever part of it is chosen", () => {
    const mesh: ToolData = { tool: "mesh", data: state.mesh };
    expect(sameWork(mesh, { tool: "mesh", data: { ...state.mesh, activeId: state.mesh.blobs[2].id } })).toBe(true);
    expect(sameWork(mesh, { tool: "mesh", data: { ...state.mesh, base: "#123456" } })).toBe(false);
    expect(sameWork(mesh, { tool: "gradient", data: state.gradient })).toBe(false);
  });
});

describe("where a design came from", () => {
  it("is remembered for each tool, also in what is kept", () => {
    const opened = applyToolData(applyToolData(state, one("sea", "Sea"), "sea"), { tool: "mesh", data: state.mesh });
    expect(cleanState(JSON.parse(JSON.stringify(opened))).from).toEqual({ gradient: "sea" });
    expect(asNew({ ...opened, tool: "gradient" }).from.gradient).toBeUndefined();
    expect(cleanState({ from: { gradient: 5, teapot: "x" } }).from).toEqual({});
  });
});
