import { describe, expect, it } from "vitest";
import { CLIP_PRESETS, type ShapeDesign } from "./designs";
import { outline } from "./outline";
import { defaultState } from "./state";
import { layersToSvg } from "./svg";

const base = defaultState().shape;
const radius = (change: Partial<ShapeDesign["radius"]>): ShapeDesign => ({ ...base, mode: "radius", radius: { ...base.radius, ...change } });
const clip = (change: Partial<ShapeDesign["clip"]>): ShapeDesign => ({ ...base, mode: "clip", clip: { ...base.clip, ...change } });

describe("the outline of a shape", () => {
  it("draws eight equal halves as an ellipse", () => {
    expect(outline(radius({ mode: "blob", top: 50, right: 50, bottom: 50, left: 50 }), 200, 100)).toBe("M100 0H100A100 50 0 0 1 200 50V50A100 50 0 0 1 100 100H100A100 50 0 0 1 0 50V50A100 50 0 0 1 100 0Z");
  });

  it("splits every edge of a blob at its handle", () => {
    // border-radius: 30% 70% 40% 60% / 20% 80% 20% 80%
    expect(outline(radius({ mode: "blob", top: 30, right: 80, bottom: 60, left: 20 }), 100, 100)).toBe("M30 0H30A70 80 0 0 1 100 80V80A40 20 0 0 1 60 100H60A60 80 0 0 1 0 20V20A30 20 0 0 1 30 0Z");
  });

  it("shrinks corners that are too large, and leaves square ones square", () => {
    const corners = { mode: "corners", unit: "px", linked: false } as const;
    expect(outline(radius({ ...corners, tl: 200, tr: 0, br: 0, bl: 0 }), 100, 100)).toBe("M100 0H100L100 0V100L100 100H0L0 100V100A100 100 0 0 1 100 0Z");
    expect(outline(radius({ ...corners, tl: 100, tr: 100, br: 100, bl: 100 }), 100, 100)).toBe(outline(radius({ ...corners, unit: "%", tl: 50, tr: 50, br: 50, bl: 50 }), 100, 100));
    expect(outline(radius({ ...corners, tl: 0, tr: 0, br: 0, bl: 0 }), 30, 20)).toBe("M0 0H30L30 0V20L30 20H0L0 20V0L0 0Z");
  });

  it("makes pixels smaller in a small picture, and leaves shares alone", () => {
    const px = radius({ mode: "corners", unit: "px", linked: true, tl: 40, tr: 40, br: 40, bl: 40 });
    expect(outline(px, 100, 100, 0.1)).toContain("A4 4 ");
    const share = radius({ mode: "corners", unit: "%", linked: true, tl: 10, tr: 10, br: 10, bl: 10 });
    expect(outline(share, 100, 100, 0.1)).toBe(outline(share, 100, 100));
  });

  it("measures the clip shapes as CSS does", () => {
    expect(outline(clip({ type: "polygon", points: CLIP_PRESETS[0].points() }), 200, 100)).toBe("M100 0L200 100L0 100Z");
    expect(outline(clip({ type: "ellipse", rx: 50, ry: 25, cx: 50, cy: 50 }), 200, 100)).toBe("M0 50a100 25 0 1 1 200 0a100 25 0 1 1 -200 0Z");
    // In a box of 300 by 100 a full share is √((300² + 100²) / 2) = 223.607.
    expect(outline(clip({ type: "circle", r: 10, cx: 0, cy: 0 }), 300, 100)).toBe("M-22.361 0a22.361 22.361 0 1 1 44.721 0a22.361 22.361 0 1 1 -44.721 0Z");
    expect(outline(clip({ type: "inset", top: 10, right: 20, bottom: 30, left: 40, round: 0 }), 100, 100)).toBe("M40 10H80L80 10V70L80 70H40L40 70V10L40 10Z");
  });

  it("cuts a gradient out in an SVG", () => {
    const svg = layersToSvg(defaultState().gradient.layers, 200, 100, { clip: "M0 0H10V10Z" });
    // Every name ends in a mark of the drawing, so that two of them can stand in one page.
    const mark = /id="shape-(\w+)"/.exec(svg ?? "")?.[1];
    expect(svg).toContain(`<clipPath id="shape-${mark}"><path d="M0 0H10V10Z"/></clipPath>`);
    expect(svg?.replaceAll(`-${mark}`, "")).toMatch(/<g clip-path="url\(#shape\)">\s+<rect[^>]+fill="url\(#g1\)"\/>\s+<\/g>\n<\/svg>$/);
  });
});
