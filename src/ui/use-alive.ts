"use client";
import { useSyncExternalStore } from "react";

const never = () => () => undefined;

/** False on the server and for the first picture in the browser, so that both draw the same. */
export const useAlive = (): boolean =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/** Whether a media query holds. On the server it does not. */
export const useMedia = (query: string): boolean =>
  useSyncExternalStore(
    (changed) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", changed);
      return () => list.removeEventListener("change", changed);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );

export const useStill = (): boolean => useMedia("(prefers-reduced-motion: reduce)");
