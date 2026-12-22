"use client";
// How the code is written. Like the theme it belongs to the person and not to one design, so undo leaves it alone.
import { useSyncExternalStore } from "react";
import { FORMATS, type Format } from "@/engine/output";

const KEY = "gradientlab:format";
let chosen: Format | null = null;
const listeners = new Set<() => void>();

const stored = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
const current = (): Format => {
  if (!chosen) {
    const kept = stored();
    chosen = FORMATS.find((one) => one === kept) ?? "css";
  }
  return chosen;
};

export function chooseFormat(next: Format): void {
  chosen = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // It then counts until the page is closed.
  }
  for (const listener of listeners) listener();
}

const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useFormat = (): Format => useSyncExternalStore(listen, current, () => "css");
