"use client";
import { type RefObject, useEffect, useState } from "react";
import type { Area } from "@/engine/contrast";
import type { Box, Floor } from "@/light/aside";

/** What lies on the light, and the part of it below the words, in per cent. */
export type Ground = Floor & { words: Area };
/** The page's own frame lies over the top of the light. */
const FRAME = 68;

/** Looks where every text inside `words` and the plate lie, again whenever one of them grows. Null until then. */
export function useFloor(stage: RefObject<HTMLElement | null>, words: RefObject<HTMLElement | null>, plate: RefObject<HTMLElement | null>): Ground | null {
  const [ground, setGround] = useState<Ground | null>(null);
  useEffect(() => {
    const [box, text, solid] = [stage.current, words.current, plate.current];
    if (!box || !text || !solid) return;
    const parts = [...text.querySelectorAll("h1 span, p")];
    const watcher = new ResizeObserver(() => {
      const outer = box.getBoundingClientRect();
      if (!outer.width || !outer.height) return;
      const boxOf = (part: Element | Range): Box[] => {
        const { left, top, right, bottom, width } = part.getBoundingClientRect();
        return width ? [{ left: left - outer.left, top: top - outer.top, right: right - outer.left, bottom: bottom - outer.top }] : [];
      };
      const range = document.createRange();
      const lines = parts.flatMap((part) => {
        // A line is as wide as its words and not as its box.
        range.selectNodeContents(part);
        return boxOf(range);
      });
      if (!lines.length) return;
      const { width, height } = outer;
      const [left, top] = [Math.min(...lines.map((line) => line.left)), Math.min(...lines.map((line) => line.top))];
      const [right, bottom] = [Math.max(...lines.map((line) => line.right)), Math.max(...lines.map((line) => line.bottom))];
      setGround({
        width,
        height,
        taken: [{ left: 0, top: 0, right: width, bottom: FRAME }, ...lines, ...boxOf(solid)],
        words: { left: (left / width) * 100, top: (top / height) * 100, width: ((right - left) / width) * 100, height: ((bottom - top) / height) * 100 },
      });
    });
    for (const part of [box, text, solid, ...parts]) watcher.observe(part);
    return () => watcher.disconnect();
  }, [stage, words, plate]);
  return ground;
}
