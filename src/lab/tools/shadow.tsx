"use client";
import { Copy, Layers, Plus, Trash2 } from "lucide-react";
import type { CSSProperties } from "react";
import { formatColor } from "@/engine/color";
import { uid } from "@/engine/gradient";
import { type ShadowDesign, type ShadowLayer, activeShadows, aimShadows, makeShadow, shadowCss } from "@/engine/shadow";
import { t } from "@/i18n";
import { Dial } from "@/ui/Dial";
import { Segmented } from "@/ui/Segmented";
import { ColorField, NumberField, Slider, Toggle } from "@/ui/fields";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { AngleGrip } from "../Light";
import { Group, LongSlider, Op, Parts } from "../parts";

const MAX_SHADOWS = 12;

function useShadow() {
  const { state, change, part, setPart } = useLab();
  const shadow = state.shadow;
  const edit = (next: (design: ShadowDesign) => ShadowDesign, label?: string) => change((now) => ({ ...now, shadow: next(now.shadow) }), label);
  const set = (next: Partial<ShadowDesign>, label?: string) => edit((now) => ({ ...now, ...next }), label);
  const chosen: ShadowLayer | undefined = shadow.layers.find((layer) => layer.id === part) ?? shadow.layers[0];
  const setLayer = (next: Partial<ShadowLayer>, label?: string) => edit((now) => ({ ...now, layers: now.layers.map((one) => (one.id === chosen?.id ? { ...one, ...next } : one)) }), label && `${label}-${chosen?.id}`);
  /** Shadows fall away from the light. Layers made by hand keep their distance. */
  const aim = (lightAngle: number) => edit((now) => ({ ...now, lightAngle, layers: now.mode === "layers" ? aimShadows(now.layers, lightAngle) : now.layers }), "light");
  return { shadow, edit, set, chosen, setLayer, setPart, aim };
}

export function ShadowStage() {
  useLocale();
  const { shadow, aim } = useShadow();
  return (
    <div className="scene" style={{ backgroundColor: shadow.canvasColor }}>
      <div className="aim sun" style={{ "--cx": "50%", "--cy": "50%", "--angle": `${shadow.lightAngle}deg` } as CSSProperties}>
        <div className="shadow-box" data-preview="shadow" style={{ backgroundColor: shadow.boxColor, borderRadius: shadow.radius, boxShadow: shadowCss(activeShadows(shadow)) }} />
        <AngleGrip label={t("Light direction")} angle={shadow.lightAngle} x={50} y={50} color="#ffd84a" onChange={aim} />
      </div>
    </div>
  );
}

export function ShadowPanel() {
  const { shadow, set, chosen, setLayer, setPart, aim } = useShadow();
  const smooth = shadow.mode === "smooth";
  return (
    <>
      <Group title="Shadow" open>
        <Segmented
          label="Mode"
          value={shadow.mode}
          options={[
            { value: "smooth", label: "Smooth" },
            { value: "layers", label: "Manual layers" },
          ]}
          onChange={(mode) => set({ mode })}
        />
        <div className="turn">
          <Dial sun label={t("Light direction")} value={shadow.lightAngle} onChange={aim} />
          <div>
            <Slider label="Light direction" value={shadow.lightAngle} min={0} max={360} unit="°" onChange={aim} />
            <p className="hint">{smooth ? "The dot is the light. Shadows fall on the opposite side." : "Turning it re-aims every layer and keeps its distance."}</p>
          </div>
        </div>
        {smooth ? (
          <>
            <Slider label="Strength" value={Math.round(shadow.intensity * 100)} min={0} max={100} unit="%" onChange={(value) => set({ intensity: value / 100 }, "strength")} />
            <Slider label="Softness" value={shadow.softness} min={0.5} max={4} step={0.1} onChange={(softness) => set({ softness }, "softness")} />
            <Slider label="Layers" value={shadow.smoothCount} min={2} max={8} onChange={(smoothCount) => set({ smoothCount }, "count")} />
            <ColorField label="Shadow colour" color={shadow.shadowColor} onChange={(shadowColor) => set({ shadowColor }, "shadow-colour")} />
            <button
              type="button"
              className="btn-quiet"
              onClick={() => {
                const layers = activeShadows(shadow).map((layer) => ({ ...layer, id: uid() }));
                set({ mode: "layers", layers });
                setPart(layers[0].id);
              }}
            >
              <Layers size={18} strokeWidth={2} aria-hidden="true" />
              Edit as layers
            </button>
          </>
        ) : chosen ? (
          <>
            <ColorField label="Shadow colour" color={chosen.color} alpha={chosen.alpha} onChange={(color, alpha) => setLayer(alpha === undefined ? { color } : { color, alpha }, "colour")} />
            <Slider label="Strength" value={Math.round(chosen.alpha * 100)} min={0} max={100} unit="%" onChange={(value) => setLayer({ alpha: value / 100 }, "alpha")} />
            <Slider label="Offset X" value={chosen.x} min={-100} max={100} unit="px" onChange={(x) => setLayer({ x }, "x")} />
            <Slider label="Offset Y" value={chosen.y} min={-100} max={100} unit="px" onChange={(y) => setLayer({ y }, "y")} />
            <Slider label="Blur" value={chosen.blur} min={0} max={200} unit="px" onChange={(blur) => setLayer({ blur }, "blur")} />
            <Slider label="Spread" value={chosen.spread} min={-60} max={60} unit="px" onChange={(spread) => setLayer({ spread }, "spread")} />
            <Toggle label="Inset" checked={chosen.inset} onChange={(inset) => setLayer({ inset })} />
          </>
        ) : (
          <p className="hint">No layers yet. Add one, or paste a box-shadow value with Paste CSS.</p>
        )}
      </Group>
      <Group title="Box" open value={<span className="dot" style={{ background: shadow.boxColor }} />}>
        <ColorField label="Box colour" color={shadow.boxColor} onChange={(boxColor) => set({ boxColor }, "box")} />
        <ColorField label="Preview background" color={shadow.canvasColor} onChange={(canvasColor) => set({ canvasColor }, "canvas")} />
        <Slider label="Corner radius" value={shadow.radius} min={0} max={120} unit="px" onChange={(radius) => set({ radius }, "radius")} />
      </Group>
    </>
  );
}

export function ShadowBar() {
  useLocale();
  const { shadow, set, edit, chosen, setLayer, setPart } = useShadow();
  if (shadow.mode === "smooth") return <LongSlider label="Elevation" value={shadow.elevation} min={0} max={120} unit="px" marks={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]} onChange={(elevation) => set({ elevation }, "elevation")} />;
  const full = shadow.layers.length >= MAX_SHADOWS;
  const why = t("{count} shadows are the most.", { count: MAX_SHADOWS });
  const add = (layer: ShadowLayer) => {
    edit((now) => ({ ...now, layers: [...now.layers, layer] }));
    setPart(layer.id);
  };
  const at = shadow.layers.findIndex((one) => one.id === chosen?.id);
  return (
    <>
      <Parts label={t("Shadows")} chosen={chosen?.id ?? ""} onChoose={setPart} parts={shadow.layers.map((layer, i) => ({ id: layer.id, label: t("Shadow {index}", { index: i + 1 }), paint: formatColor(layer.color, layer.alpha) }))}>
        <div className="ops">
          <Op icon={Plus} label="Add shadow" disabled={full} why={why} onClick={() => add(makeShadow())} />
          <Op icon={Copy} label="Duplicate" disabled={full || !chosen} why={full ? why : undefined} onClick={() => chosen && add({ ...chosen, id: uid() })} />
          <Op
            icon={Trash2}
            label="Delete"
            disabled={!chosen}
            onClick={() => {
              edit((now) => ({ ...now, layers: now.layers.filter((one) => one.id !== chosen?.id) }));
              setPart((shadow.layers[at + 1] ?? shadow.layers[at - 1])?.id ?? "");
            }}
          />
        </div>
      </Parts>
      {chosen ? (
        <div className="ruler-fields">
          <ColorField label="Shadow colour" bare color={chosen.color} alpha={chosen.alpha} onChange={(color, alpha) => setLayer(alpha === undefined ? { color } : { color, alpha }, "colour")} />
          {(
            [
              ["Offset X", "x", -100, 100],
              ["Offset Y", "y", -100, 100],
              ["Blur", "blur", 0, 200],
              ["Spread", "spread", -60, 60],
            ] as const
          ).map(([label, key, min, max]) => (
            <label key={key} className="named">
              <span>{label}</span>
              <NumberField value={chosen[key]} min={min} max={max} unit="px" onChange={(value) => setLayer({ [key]: value }, key)} />
            </label>
          ))}
        </div>
      ) : null}
    </>
  );
}
