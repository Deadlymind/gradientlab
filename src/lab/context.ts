"use client";
// What every part of the lab can see and change.
import { createContext, useContext, useMemo } from "react";
import type { Area } from "@/engine/contrast";
import { type Below, coloursBelow, joined, mostReadable, worstContrast } from "@/engine/contrast";
import { type MeshDesign, meshLayers } from "@/engine/designs";
import { type Finish, moves } from "@/engine/finish";
import { type GradientDesign, type GradientLayer, activeLayer, visibleLayers } from "@/engine/gradient";
import { type Side, gradientAt, gradientEnd, meshAt, meshEnd, writeGradient, writeMesh } from "@/engine/motion";
import type { Format } from "@/engine/output";
import type { LabState, ToolData, ToolId } from "@/engine/state";
import type { Clock } from "./clock";

/** How large the headline of the text checker is, in per cent of the stage, and the stage in pixels. */
export type HeadlineSize = { wide: number; high: number; width: number; height: number };

/** The plates that can lie on the corner of the light, one at a time. */
export type Drawer = "code" | "presets" | "picture" | "paste" | "saved" | "image";

export type Lab = {
  state: LabState;
  /** Changes the work: one step to undo, or part of the stroke that is going on. */
  change: (next: (state: LabState) => LabState, label?: string) => void;
  /** Changes what is chosen, which is no step to undo. */
  choose: (next: (state: LabState) => LabState) => void;
  /** Which end of a movement is being edited. */
  side: Side;
  setSide: (side: Side) => void;
  clock: Clock;
  /** Runs the movement as it is set, also when it is changed meanwhile. */
  play: () => void;
  /** The chosen stop, shadow or corner. */
  part: string;
  setPart: (id: string) => void;
  headline: HeadlineSize;
  measured: (size: HeadlineSize) => void;
  drawer: Drawer | null;
  open: (drawer: Drawer | null) => void;
  /** Lays another design on the stage for a moment, without touching the work. */
  peek: (item: ToolData | null) => void;
  /** Puts a design in the place of the one in its tool. One step to undo. */
  take: (item: ToolData) => void;
  /** The language the code is copied in. */
  format: Format;
  setFormat: (format: Format) => void;
  /** Asks for a picture or a file with designs. */
  pickFile: () => void;
  /** The picture that came last, for the plate that reads it. */
  file: File | null;
};

export const LabContext = createContext<Lab | null>(null);
export function useLab(): Lab {
  const lab = useContext(LabContext);
  if (!lab) throw new Error("This belongs inside the lab.");
  return lab;
}

export type EditLayer = (next: (layer: GradientLayer) => GradientLayer, label?: string) => void;

/** The gradient of the gradient tool, seen from the end of the movement that is being edited. */
export function useGradient() {
  const { state, change, choose, side, clock } = useLab();
  const design = state.gradient;
  const seen = (one: GradientDesign) => (one.motion.on && side === "end" ? gradientEnd(one) : one);
  const shown = seen(design);
  const edit = (next: (design: GradientDesign) => GradientDesign, label?: string) => {
    if (design.motion.on) clock.rest(side === "end" ? 1 : 0);
    change(({ gradient, ...rest }) => {
      const after = next(seen(gradient));
      return { ...rest, gradient: gradient.motion.on ? writeGradient(gradient, after, side) : after };
    }, label);
  };
  const editLayer: EditLayer = (next, label) => edit((one) => ({ ...one, layers: one.layers.map((layer) => (layer.id === activeLayer(one).id ? next(layer) : layer)) }), label);
  return { design, shown, layer: activeLayer(shown), edit, editLayer, chooseLayer: (activeId: string) => choose((now) => ({ ...now, gradient: { ...now.gradient, activeId } })) };
}

export function useMesh() {
  const { state, change, choose, side, clock } = useLab();
  const design = state.mesh;
  const seen = (one: MeshDesign) => (one.motion.on && side === "end" ? meshEnd(one) : one);
  const shown = seen(design);
  const edit = (next: (design: MeshDesign) => MeshDesign, label?: string) => {
    if (design.motion.on) clock.rest(side === "end" ? 1 : 0);
    change(({ mesh, ...rest }) => {
      const after = next(seen(mesh));
      return { ...rest, mesh: mesh.motion.on ? writeMesh(mesh, after, side) : after };
    }, label);
  };
  return { design, shown, lamp: shown.blobs.find((blob) => blob.id === shown.activeId) ?? shown.blobs[0], edit, chooseLamp: (activeId: string) => choose((now) => ({ ...now, mesh: { ...now.mesh, activeId } })) };
}

/** What a gradient and a mesh have in common on top of their colours: grain, veil and movement. */
export function useFinish(): { finish: Finish; editFinish: (next: (finish: Finish) => Partial<Finish>, label?: string) => void } {
  const { state, change } = useLab();
  const tool = state.tool === "mesh" ? "mesh" : "gradient";
  return {
    finish: state[tool],
    editFinish: (next, label) => change((now) => ({ ...now, [tool]: { ...now[tool], ...next(now[tool]) } }), label),
  };
}

export const hasFinish = (tool: ToolId): tool is "gradient" | "mesh" => tool === "gradient" || tool === "mesh";

/** The layers and the ground of the light at a moment of its movement. */
export function lightAt(state: Pick<LabState, "tool" | "gradient" | "mesh">, at: number): { layers: GradientLayer[]; base?: string } {
  if (state.tool === "mesh") {
    const mesh = state.mesh.motion.on ? meshAt(state.mesh, at) : state.mesh;
    return { layers: meshLayers(mesh), base: mesh.base };
  }
  return { layers: visibleLayers(state.gradient.motion.on ? gradientAt(state.gradient, at) : state.gradient) };
}

/** Where to look when a movement is judged: at both ends and in between. */
const MOMENTS = [0, 0.25, 0.5, 0.75, 1];

/** The colours of the light below an area, over the whole movement if there is one. */
export function useColoursBelow(area: Area, width: number, height: number): Below {
  const { state } = useLab();
  const { tool, gradient, mesh } = state;
  const { left, top, width: wide, height: high } = area;
  return useMemo(() => {
    const light = { tool, gradient, mesh };
    const { motion } = tool === "mesh" ? mesh : gradient;
    return joined(
      (moves(motion) ? MOMENTS : [0]).map((at) => {
        const { layers, base } = lightAt(light, at);
        return coloursBelow(layers, base, width, height, { left, top, width: wide, height: high });
      }),
    );
  }, [tool, gradient, mesh, left, top, wide, high, width, height]);
}

const TEXT_COLOURS = ["#ffffff", "#000000"] as const;

/** How well the headline can be read where it stands, and in which colour it is set. */
export function useReading(): { color: string; below: Below; contrast: number } {
  const { state, headline } = useLab();
  const { check } = state;
  const { wide, high, width, height } = headline;
  const below = useColoursBelow({ left: check.x - wide / 2, top: check.y - high / 2, width: wide, height: high }, width, height);
  const tool = state.tool === "mesh" ? "mesh" : "gradient";
  // The colour is chosen for the light as it is, and the veil then helps it.
  const color = check.color === "auto" ? mostReadable(TEXT_COLOURS, below).color : check.color;
  return { color, below, contrast: worstContrast(color, below, state[tool].veil) };
}
