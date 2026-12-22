"use client";
// One drag, one step to undo. While a stroke lasts, all changes belong together: from the moment a finger or the
// mouse button goes down until it goes up, or from the first colour tried in the system's picker until it closes.
import { createContext, useContext } from "react";

export type Stroke = { begin: () => void; end: () => void };

const nothing: Stroke = { begin: () => undefined, end: () => undefined };
const Strokes = createContext<Stroke>(nothing);

export const StrokeProvider = Strokes.Provider;
export const useStroke = (): Stroke => useContext(Strokes);
