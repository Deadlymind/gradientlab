import { describe, expect, it } from "vitest";
import { defaultState, encodeShare } from "@/engine/state";
import { linkTo, readAddress } from "./address";

const state = defaultState();

describe("links to the lab", () => {
  it("carry the design where no server sees it, and bring it back", () => {
    const link = linkTo({ origin: "https://example.com", pathname: "/lab/" }, { tool: "mesh", data: state.mesh });
    const { hash, search } = new URL(link);
    // The server learns which look of the app is asked for, and nothing else.
    expect(search).toBe("?look=new");
    expect(readAddress({ hash, search })).toEqual({ kind: "design", item: { tool: "mesh", data: state.mesh } });
  });

  it("from earlier versions still open", () => {
    const search = `?d=${encodeShare({ tool: "glass", data: state.glass })}`;
    expect(readAddress({ hash: "", search })).toEqual({ kind: "design", item: { tool: "glass", data: state.glass } });
  });

  it("can ask for a preset or a tool", () => {
    expect(readAddress({ hash: "", search: "?preset=Peach%20Fizz" })).toMatchObject({ kind: "preset", item: { tool: "gradient" } });
    expect(readAddress({ hash: "", search: "?preset=Aurora" })).toMatchObject({ kind: "preset", item: { tool: "mesh" } });
    expect(readAddress({ hash: "", search: "?tool=shape" })).toEqual({ kind: "tool", tool: "shape" });
  });

  it("say when they are damaged, and leave other addresses alone", () => {
    expect(readAddress({ hash: "#d=%%%", search: "" })).toEqual({ kind: "broken" });
    expect(readAddress({ hash: "#d=abc", search: "" })).toEqual({ kind: "broken" });
    expect(readAddress({ hash: "", search: "?preset=Nothing" })).toEqual({ kind: "broken" });
    expect(readAddress({ hash: "#content", search: "?tool=hammer&k-theme=dark" })).toBe(null);
  });
});
