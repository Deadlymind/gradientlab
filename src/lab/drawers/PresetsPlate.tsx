"use client";
import { type ReactNode, useEffect, useMemo } from "react";
import { GRADIENT_PRESETS, MESH_PRESETS, meshPresetDesign, presetDesign } from "@/engine/presets";
import type { ToolData } from "@/engine/state";
import { useLab } from "../context";
import { Thumb } from "../Thumb";
import { Plate } from "./Plate";

/** Shows a design on the stage while it is pointed at, and takes it with a click. */
export function Peek({ item, className, children }: { item: ToolData; className?: string; children: ReactNode }) {
  const { peek, take } = useLab();
  useEffect(() => () => peek(null), [peek]);
  return (
    <button
      type="button"
      className={className}
      onPointerEnter={(event) => event.pointerType === "mouse" && peek(item)}
      onPointerLeave={() => peek(null)}
      onFocus={(event) => event.currentTarget.matches(":focus-visible") && peek(item)}
      onBlur={() => peek(null)}
      onClick={() => {
        peek(null);
        take(item);
      }}
    >
      {children}
    </button>
  );
}

export function PresetsPlate() {
  const { state } = useLab();
  const mesh = state.tool === "mesh";
  const presets = useMemo(
    () =>
      mesh
        ? MESH_PRESETS.map((preset) => ({ name: preset.name, item: { tool: "mesh", data: meshPresetDesign(preset) } satisfies ToolData }))
        : GRADIENT_PRESETS.map((preset) => ({ name: preset.name, item: { tool: "gradient", data: presetDesign(preset) } satisfies ToolData })),
    [mesh],
  );
  return (
    <Plate title="Presets">
      <ul className="gels">
        {presets.map(({ name, item }) => (
          <li key={name}>
            <Peek item={item} className="gel">
              <Thumb item={item} />
              <span>{name}</span>
            </Peek>
          </li>
        ))}
      </ul>
    </Plate>
  );
}
