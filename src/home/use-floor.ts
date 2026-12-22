"use client";
import { type RefObject, useEffect, useState } from "react";
import type { Box, Floor } from "@/light/aside";

/** The page's own frame lies over the top of the light. */
const FRAME = 68;

/** What lies on the light: every text inside `words`, and the plate. Measured again whenever one of them grows. */
export function useFloor(stage: RefObject<HTMLElement | null>, words: RefObject<HTMLElement | null>, plate: RefObject<HTMLElement | null>): Floor | null {
  const [floor, setFloor] = useState<Floor | null>(null);
  useEffect(() => {
    const [box, text, solid] = [stage.current, words.current, plate.current];
    if (!box || !text || !solid) return;
    const lines = [...text.querySelectorAll("h1 span, p")];
    const watcher = new ResizeObserver(() => {
      const outer = box.getBoundingClientRect();
      if (!outer.width || !outer.height) return;
      const range = document.createRange();
      const taken = [...lines, solid].flatMap((part): Box[] => {
        // A line is as wide as its words and not as its box.
        range.selectNodeContents(part);
        const { left, top, right, bottom, width } = (part === solid ? part : range).getBoundingClientRect();
        return width ? [{ left: left - outer.left, top: top - outer.top, right: right - outer.left, bottom: bottom - outer.top }] : [];
      });
      setFloor({ width: outer.width, height: outer.height, taken: [{ left: 0, top: 0, right: outer.width, bottom: FRAME }, ...taken] });
    });
    for (const part of [box, text, solid, ...lines]) watcher.observe(part);
    return () => watcher.disconnect();
  }, [stage, words, plate]);
  return floor;
}
