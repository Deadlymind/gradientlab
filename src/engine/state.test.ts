import { describe, expect, it } from "vitest";
import { classicSaves, cleanState, cleanToolData, clearClassicSaves, decodeShare, defaultCheck, defaultState, encodeShare, plainText, readClassicFavourites, readClassicState, workOf } from "./state";
import { cleanSaved } from "./saved";

const state = defaultState();

describe("the state of the lab", () => {
  it("starts the same on every visit", () => expect(defaultState()).toEqual(defaultState()));
  it("passes its own check unchanged", () => expect(cleanState(state)).toEqual(state));

  it("survives a share link with every tool", () => {
    for (const tool of ["gradient", "mesh", "shadow", "glass", "shape"] as const) expect(decodeShare(encodeShare({ tool, data: state[tool] } as Parameters<typeof encodeShare>[0]))).toEqual({ tool, data: state[tool] });
    const text = { ...state.text, text: "Привет, 光 🌅", sample: false };
    expect(decodeShare(encodeShare({ tool: "text", data: text }))).toEqual({ tool: "text", data: text });
  });

  it("still opens a link from the old lab, which knew no grain, veil or movement", () => {
    const old = { t: "gradient", s: { layers: [{ id: "abc", type: "conic", scale: 400, unit: "px", angle: 45, stops: [{ id: "s", color: "#FF0000", alpha: 1, pos: 0 }, { id: "t", color: "#0000ff", alpha: 2, pos: 140 }] }], activeId: "abc" } };
    const link = btoa(JSON.stringify(old)).replace(/=+$/, "");
    const opened = decodeShare(link);
    expect(opened?.tool).toBe("gradient");
    expect(opened?.data).toMatchObject({ activeId: "abc", grain: { amount: 0 }, motion: { on: false, to: {} }, layers: [{ scale: 100, stops: [{ color: "#ff0000", pos: 0 }, { alpha: 1, pos: 100 }] }] });
  });

  it("turns hostile input into something harmless", () => {
    expect(decodeShare("%%%")).toBeNull();
    expect(decodeShare("")).toBeNull();
    expect(cleanToolData("rm", {})).toBeNull();
    const evil = cleanToolData("mesh", { base: "red;}</style><script>", blobs: Array.from({ length: 99 }, () => ({ color: "url(//x)", x: Infinity, size: -5, id: "a\"b" })), motion: { on: 1, seconds: 1e9, to: { base: { color: "javascript:" }, nobody: { x: 1 } } } });
    expect(JSON.stringify(evil)).not.toMatch(/script|url|javascript|nobody/);
    expect(evil?.tool === "mesh" && evil.data.blobs).toHaveLength(12);
  });

  it("lets a movement flash no more than people can bear, also when a link asks for more", () => {
    const seconds = (value: unknown) => {
      const opened = cleanToolData("gradient", { layers: [], motion: { on: true, loop: "again", seconds: value } });
      return opened?.tool === "gradient" && opened.data.motion.seconds;
    };
    // From the start again every 0.2 seconds are five flashes a second. WCAG allows three.
    expect([0.2, 0, -4, 0.5, 6.5, 500].map(seconds)).toEqual([0.5, 0.5, 0.5, 0.5, 6.5, 120]);
  });

  it("keeps the opacity of a text colour of one's own, and only of that", () => {
    const alpha = (check: unknown) => {
      const { check: found } = cleanState({ check });
      return [found.color, found.alpha];
    };
    expect(alpha({ color: "#FFFFFF", alpha: 0.6 })).toEqual(["#ffffff", 0.6]);
    expect(alpha({ color: "#ffffff" })).toEqual(["#ffffff", 1]);
    expect(alpha({ color: "#ffffff", alpha: -3 })).toEqual(["#ffffff", 0]);
    expect(alpha({ color: "auto", alpha: 0.6 })).toEqual(["auto", 1]);
    expect(alpha({ color: "url(//x)", alpha: 0.6 })).toEqual(["auto", 1]);
  });

  it("reads what the classic design keeps in this browser", () => {
    const store = (entries: Record<string, string>) => ({ getItem: (key: string) => entries[key] ?? null });
    expect(readClassicState(store({}))).toBeNull();
    expect(readClassicState(store({ "gradientlab:state:v1": "{oops" }))).toBeNull();
    const work = readClassicState(store({ "gradientlab:state:v1": JSON.stringify({ tool: "shadow", shadow: { elevation: 77 }, text: { text: "Gradient Lab" } }), "gradientlab:sampleText:v1": "1" }));
    expect(work).toMatchObject({ tool: "shadow", shadow: { elevation: 77 }, text: { sample: true }, check: defaultCheck() });
    expect(cleanSaved(readClassicFavourites(store({ "gradientlab:favourites:v1": JSON.stringify([{ id: "1", name: "Mine", at: 5, tool: "glass", data: { blur: 3 } }]) })))).toMatchObject([{ name: "Mine", tool: "glass", data: { blur: 3 } }]);
  });

  it("does not take the examples of the classic design for work", () => {
    // It keeps them as soon as it is opened, with new names for all parts, and in one tool other values than these here.
    const examples = { ...defaultState(), check: undefined, from: undefined };
    const kept = (change: (state: typeof examples) => void) => {
      const state = structuredClone({ ...examples, text: { ...examples.text, fontSize: 72, letterSpacing: -2 } });
      state.gradient.layers[0].id = "other";
      state.gradient.activeId = "other";
      change(state);
      return readClassicState({ getItem: (key) => (key === "gradientlab:state:v1" ? JSON.stringify(state) : null) });
    };
    expect(kept(() => undefined)).toBeNull();
    // Only looked at another tool.
    expect(kept((state) => void (state.tool = "glass"))).toBeNull();
    expect(kept((state) => void (state.glass.blur = 15))).toMatchObject({ glass: { blur: 15 } });
    expect(kept((state) => void (state.text.text = "Mine"))).toMatchObject({ text: { text: "Mine" } });
  });

  it("knows the same work again, whatever its parts are called and whichever tool is open", () => {
    const again = cleanState(JSON.parse(JSON.stringify(state).replace(/"id":"(\w+)"/g, '"id":"x$1"')));
    expect(workOf({ ...again, tool: "mesh" })).toBe(workOf(state));
    expect(workOf({ ...state, glass: { ...state.glass, blur: 3 } })).not.toBe(workOf(state));
    expect(plainText([{ id: "a", name: "Mine" }])).toBe(plainText([{ id: "b", name: "Mine" }]));
  });

  it("gives back letter by letter what was cleared", () => {
    const kept = new Map([["gradientlab:state:v1", "{ odd }"], ["gradientlab:favourites:v1", "[]"], ["gradientlab:format", "svg"], ["theme", "dark"]]);
    const storage = { getItem: (key: string) => kept.get(key) ?? null, removeItem: (key: string) => void kept.delete(key) };
    const saves = classicSaves(storage);
    expect(saves).toEqual({ "gradientlab:state:v1": "{ odd }", "gradientlab:favourites:v1": "[]" });
    clearClassicSaves(storage);
    expect([...kept.keys()]).toEqual(["gradientlab:format", "theme"]);
  });
});
