"use client";
// What makes one gradient layer: its direction, and how its colours blend. The gradient tool and gradient text share it.
import type { Space } from "@/engine/color";
import { EASES, GRADIENT_TYPES, type GradientLayer, type GradientType, HUES, RADIAL_SIZES, SPACES } from "@/engine/gradient";
import { t } from "@/i18n";
import { Dial } from "@/ui/Dial";
import { Segmented } from "@/ui/Segmented";
import { Choice, Slider, Toggle } from "@/ui/fields";
import { useLocale } from "@/use-locale";
import type { EditLayer } from "../context";
import { Group } from "../parts";

const TYPE_NAMES: Record<GradientType, string> = { linear: "Linear", radial: "Radial", conic: "Conic" };
export const SPACE_NAMES: Record<Space, string> = { srgb: "sRGB", oklch: "OKLCH", oklab: "OKLAB" };
const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

export const describeLayer = (layer: GradientLayer): string => TYPE_NAMES[layer.type];

export function DirectionGroup({ layer, onChange }: { layer: GradientLayer; onChange: EditLayer }) {
  useLocale();
  const set = (change: Partial<GradientLayer>, label?: string) => onChange((now) => ({ ...now, ...change }), label);
  const turning = layer.type !== "radial";
  const pixels = layer.unit === "px" && layer.type !== "conic";
  return (
    <Group title="Direction" open value={turning ? <span translate="no">{Math.round(layer.angle)}°</span> : t(TYPE_NAMES[layer.type])}>
      <Segmented
        label="Gradient type"
        value={layer.type}
        options={GRADIENT_TYPES.map((value) => ({ value, label: TYPE_NAMES[value] }))}
        // A share of the turn cannot be more than all of it.
        onChange={(type) => onChange((now) => ({ ...now, type, scale: type === "conic" ? Math.min(100, now.scale) : now.scale }))}
      />
      {turning ? (
        <div className="turn">
          <Dial label={layer.type === "conic" ? t("Start angle") : t("Gradient angle")} value={layer.angle} onChange={(angle) => set({ angle }, "angle")} />
          <div>
            <Slider label={layer.type === "conic" ? "Start angle" : "Angle"} value={layer.angle} min={0} max={360} unit="°" onChange={(angle) => set({ angle }, "angle")} />
            <div className="quick" translate="no">
              {ANGLES.map((angle) => (
                <button key={angle} type="button" aria-pressed={layer.angle === angle} aria-label={t("{angle} degrees", { angle })} onClick={() => set({ angle })}>
                  <span style={{ rotate: `${angle}deg` }} />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          <Segmented
            label="Shape"
            value={layer.shape}
            options={[
              { value: "circle", label: "Circle" },
              { value: "ellipse", label: "Ellipse" },
            ]}
            onChange={(shape) => set({ shape })}
          />
          <Choice label="Radial size" value={layer.size} options={RADIAL_SIZES} onChange={(size) => set({ size })} />
        </>
      )}
      {layer.type === "linear" ? null : (
        <>
          <Slider label="Centre X" value={layer.x} min={0} max={100} unit="%" onChange={(x) => set({ x }, "centre-x")} />
          <Slider label="Centre Y" value={layer.y} min={0} max={100} unit="%" onChange={(y) => set({ y }, "centre-y")} />
        </>
      )}
      <Toggle label="Repeating" checked={layer.repeating} onChange={(repeating) => onChange((now) => ({ ...now, repeating, scale: repeating && now.scale === 100 && now.unit === "%" ? 20 : !repeating && now.unit === "%" ? 100 : now.scale }))} />
      {layer.repeating || layer.scale !== 100 || pixels ? (
        <>
          <Slider label={layer.repeating ? "Tile size" : "Stop range"} value={layer.scale} min={1} max={pixels ? Math.max(400, layer.scale) : 100} unit={pixels ? "px" : "%"} onChange={(scale) => set({ scale }, "scale")} />
          {layer.type === "conic" ? null : (
            <Segmented
              label="Size unit"
              value={layer.unit}
              options={[
                { value: "%", label: <span translate="no">%</span> },
                { value: "px", label: <span translate="no">px</span> },
              ]}
              onChange={(unit) => onChange((now) => (unit === now.unit ? now : { ...now, unit, scale: unit === "px" ? Math.max(8, Math.round(now.scale * 2)) : Math.min(100, Math.round(now.scale / 2)) }))}
            />
          )}
        </>
      ) : null}
    </Group>
  );
}

export function BlendGroup({ layer, onChange }: { layer: GradientLayer; onChange: EditLayer }) {
  const set = (change: Partial<GradientLayer>, label?: string) => onChange((now) => ({ ...now, ...change }), label);
  return (
    <Group title="Blending" open value={layer.smooth ? "Smooth" : <span translate="no">{SPACE_NAMES[layer.space]}</span>}>
      <Toggle
        label="Smooth"
        checked={layer.smooth}
        hint="Adds eased in-between stops so the middle never turns grey. Works in every browser."
        onChange={(smooth) => set({ smooth })}
      />
      {layer.smooth ? (
        <>
          <Slider label="Extra stops per segment" value={layer.smoothSteps} min={1} max={12} onChange={(smoothSteps) => set({ smoothSteps }, "steps")} />
          <Choice label="Easing" value={layer.ease} options={EASES} onChange={(ease) => set({ ease })} />
        </>
      ) : (
        <Segmented label="Colour space" value={layer.space} options={SPACES.map((value) => ({ value, label: <span translate="no">{SPACE_NAMES[value]}</span> }))} onChange={(space) => set({ space })} />
      )}
      {/* Only a mixture by hue can go around the colour wheel in two ways. */}
      {!layer.smooth && layer.space === "oklch" ? <Choice label="Hue direction" value={layer.hue} options={HUES} onChange={(hue) => set({ hue })} /> : null}
    </Group>
  );
}
