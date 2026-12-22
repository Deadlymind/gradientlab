"use client";
import { type RefObject, useEffect, useState } from "react";
import type { Area } from "@/engine/contrast";

export type Below = { area: Area; width: number; height: number };

/** Where a text lies on its stage, in per cent, and how large the stage is. `first` counts until it is measured. */
export function useBelow(stage: RefObject<HTMLElement | null>, text: RefObject<HTMLElement | null>, first: Area): Below {
  const [found, setFound] = useState<Below>({ area: first, width: 1440, height: 900 });
  useEffect(() => {
    const box = stage.current;
    const words = text.current;
    if (!box || !words) return;
    const watcher = new ResizeObserver(() => {
      const outer = box.getBoundingClientRect();
      const inner = words.getBoundingClientRect();
      if (!outer.width || !outer.height) return;
      const area = { left: ((inner.left - outer.left) / outer.width) * 100, top: ((inner.top - outer.top) / outer.height) * 100, width: (inner.width / outer.width) * 100, height: (inner.height / outer.height) * 100 };
      setFound({ area, width: outer.width, height: outer.height });
    });
    watcher.observe(box);
    watcher.observe(words);
    return () => watcher.disconnect();
  }, [stage, text]);
  return found;
}
