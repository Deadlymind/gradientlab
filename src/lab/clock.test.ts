import { afterEach, describe, expect, it, vi } from "vitest";
import { makeClock, wayAt } from "./clock";

describe("the way of a loop", () => {
  it("goes there and back, starts again, or stays at the end", () => {
    const ways = [0, 0.25, 1.25, 2.5];
    expect(ways.map((way) => wayAt("back", way))).toEqual([0, 0.25, 0.75, 0.5]);
    expect(ways.map((way) => wayAt("again", way))).toEqual([0, 0.25, 0.25, 0.5]);
    expect(ways.map((way) => wayAt("once", way))).toEqual([0, 0.25, 1, 1]);
  });
});

describe("the clock", () => {
  let step: ((now: number) => void) | null = null;
  const run = (milliseconds: number) => {
    for (let passed = 0; passed < milliseconds; passed += 50) {
      now += 50;
      step?.(now);
    }
  };
  let now = 0;
  const start = () => {
    now = 0;
    step = null;
    vi.stubGlobal("requestAnimationFrame", (next: (now: number) => void) => ((step = next), 1));
    vi.stubGlobal("cancelAnimationFrame", () => (step = null));
    vi.stubGlobal("performance", { now: () => now });
    return makeClock();
  };
  afterEach(() => vi.unstubAllGlobals());

  it("runs as long as the movement takes, and turns round at the end", () => {
    const clock = start();
    clock.play(() => ({ seconds: 2, loop: "back" }));
    run(1000);
    expect(clock.get().at).toBeCloseTo(0.5, 5);
    run(1500);
    expect(clock.get().at).toBeCloseTo(0.75, 5);
    clock.rest(1);
    expect(clock.get()).toEqual({ at: 1, playing: false });
    clock.play(() => ({ seconds: 2, loop: "back" }));
    run(500);
    expect(clock.get().at).toBeCloseTo(0.75, 5);
  });

  it("stops by itself after one time, and starts from the beginning when asked again", () => {
    const clock = start();
    clock.play(() => ({ seconds: 1, loop: "once" }));
    run(1200);
    expect(clock.get()).toEqual({ at: 1, playing: false });
    clock.play(() => ({ seconds: 1, loop: "once" }));
    expect(clock.get()).toEqual({ at: 0, playing: true });
  });

  it("does not jump ahead after the tab was away", () => {
    const clock = start();
    clock.play(() => ({ seconds: 10, loop: "again" }));
    now += 60_000;
    step?.(now);
    expect(clock.get().at).toBeCloseTo(0.01, 5);
  });
});
