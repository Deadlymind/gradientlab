"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useState } from "react";
import { Layers, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { formatColor } from "@/lib/lab/color";
import { type ShadowDesign, type ShadowLayer, activeShadows, aimShadows, makeShadow, shadowCss, smoothShadow } from "@/lib/lab/shadow";
import { uid } from "@/lib/lab/gradient";
import { cn } from "@/lib/utils";
import { AngleDial, ColorField, Section, Segmented, SliderField, type ToolProps, labelClass } from "./controls";

export function ShadowControls({ value: d, onChange }: ToolProps<ShadowDesign>) {
  useLocale();
  const [openId, setOpenId] = useState<string | null>(null);
  const set = <K extends keyof ShadowDesign>(key: K, v: ShadowDesign[K]) => onChange((s) => ({ ...s, [key]: v }), `shadow-${key}`);
  const patch = (id: string, p: Partial<ShadowLayer>, tag: string) => onChange((s) => ({ ...s, layers: s.layers.map((l) => (l.id === id ? { ...l, ...p } : l)) }), `${tag}-${id}`);
  const open = d.layers.find((l) => l.id === openId) ?? d.layers[0];
  return (
    <>
      <Section title="Mode">
        <Segmented label="Shadow mode" value={d.mode} options={[{ value: "smooth", label: "Smooth (from elevation)" }, { value: "layers", label: "Manual layers" }]} onChange={(v) => set("mode", v)} />
      </Section>

      <Section title="Light direction">
        <div className="flex items-center gap-4">
          <AngleDial
            label="Light direction"
            value={d.lightAngle}
            onChange={(v) => onChange((s) => ({ ...s, lightAngle: v, layers: s.mode === "layers" ? aimShadows(s.layers, v) : s.layers }), "shadow-light")}
          />
          <p translate="no" className="text-xs text-muted-foreground">
            {t("The dot is the light. Shadows fall on the opposite side.")}
            {d.mode === "layers" ? ` ${t("Turning it re-aims every layer and keeps its distance.")}` : null}
          </p>
        </div>
      </Section>

      {d.mode === "smooth" ? (
        <Section
          title="Smooth layered shadow"
          action={
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => onChange((s) => ({ ...s, mode: "layers", layers: smoothShadow(s).map((l) => ({ ...l, id: uid() })) }))}
            >
              <Layers /> Edit as layers
            </Button>
          }
        >
          <SliderField label="Elevation" value={d.elevation} min={0} max={120} unit="px" onChange={(v) => set("elevation", v)} />
          <SliderField label="Layers" value={d.smoothCount} min={2} max={8} onChange={(v) => set("smoothCount", v)} />
          <SliderField label="Softness" value={d.softness} min={0.5} max={4} step={0.1} unit="×" onChange={(v) => set("softness", v)} />
          <SliderField label="Strength" value={Math.round(d.intensity * 100)} min={0} max={100} unit="%" onChange={(v) => set("intensity", v / 100)} />
          <div className="flex items-center justify-between gap-3">
            <span className={labelClass}>Shadow colour</span>
            <ColorField label="Shadow colour" color={d.shadowColor} onChange={(p) => p.color && set("shadowColor", p.color)} />
          </div>
        </Section>
      ) : (
        <Section
          title="Layers"
          action={
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={d.layers.length >= 12}
              onClick={() => {
                const layer = makeShadow();
                onChange((s) => ({ ...s, layers: [...s.layers, layer] }));
                setOpenId(layer.id);
              }}
            >
              <Plus /> Add layer
            </Button>
          }
        >
          {d.layers.length === 0 ? <p className="text-sm text-muted-foreground">No layers yet. Add one, or paste a box-shadow value with Paste CSS.</p> : null}
          <ul className="space-y-1.5">
            {d.layers.map((layer, i) => (
              <li key={layer.id} className={cn("rounded-lg border border-transparent", layer.id === open?.id && "border-border bg-muted/40")}>
                <div className="flex items-center gap-1 p-1">
                  <button type="button" aria-expanded={layer.id === open?.id} className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-start outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setOpenId(layer.id)}>
                    <span className="bg-checker relative size-6 shrink-0 overflow-hidden rounded border border-border">
                      <span className="absolute inset-0" style={{ background: formatColor(layer.color, layer.alpha) }} />
                    </span>
                    <span className="truncate font-mono text-xs">
                      {i + 1}. {layer.inset ? <span translate="no">{t("inset")} </span> : null}
                      <bdi dir="ltr">{layer.x} {layer.y} {layer.blur} {layer.spread}</bdi>
                    </span>
                  </button>
                  <Button type="button" variant="ghost" size="icon-sm" translate="no" aria-label={t("Remove layer {index}", { index: i + 1 })} onClick={() => onChange((s) => ({ ...s, layers: s.layers.filter((l) => l.id !== layer.id) }))}>
                    <Trash2 />
                  </Button>
                </div>
                {layer.id === open?.id ? (
                  <div className="space-y-3 px-2 pt-1 pb-3">
                    <div className="grid grid-cols-2 gap-3">
                      <SliderField label="Offset X" value={layer.x} min={-100} max={100} unit="px" onChange={(v) => patch(layer.id, { x: v }, "sh-x")} />
                      <SliderField label="Offset Y" value={layer.y} min={-100} max={100} unit="px" onChange={(v) => patch(layer.id, { y: v }, "sh-y")} />
                      <SliderField label="Blur" value={layer.blur} min={0} max={200} unit="px" onChange={(v) => patch(layer.id, { blur: v }, "sh-blur")} />
                      <SliderField label="Spread" value={layer.spread} min={-60} max={60} unit="px" onChange={(v) => patch(layer.id, { spread: v }, "sh-spread")} />
                    </div>
                    <ColorField label="Layer {index} colour" vars={{ index: i + 1 }} color={layer.color} alpha={layer.alpha} onChange={(p) => patch(layer.id, p, "sh-color")} />
                    <label className="flex items-center justify-between gap-3">
                      <span className={labelClass}>Inset</span>
                      <Switch checked={layer.inset} onCheckedChange={(v) => patch(layer.id, { inset: v }, "sh-inset")} aria-label="Inset shadow" />
                    </label>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Preview box">
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>Box</span>
          <ColorField label="Box colour" color={d.boxColor} onChange={(p) => p.color && set("boxColor", p.color)} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>Background</span>
          <ColorField label="Background colour" color={d.canvasColor} onChange={(p) => p.color && set("canvasColor", p.color)} />
        </div>
        <SliderField label="Corner radius" value={d.radius} min={0} max={120} unit="px" onChange={(v) => set("radius", v)} />
      </Section>
    </>
  );
}

export function ShadowPreview({ value: d }: ToolProps<ShadowDesign>) {
  return (
    <div className="relative grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-2xl border border-border" style={{ background: d.canvasColor }}>
      <div data-preview="shadow" className="h-[46%] w-[46%]" style={{ background: d.boxColor, borderRadius: d.radius, boxShadow: shadowCss(activeShadows(d)) }} />
    </div>
  );
}
