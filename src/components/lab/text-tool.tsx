"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FONT_STACKS, type TextDesign, makeTextShadow } from "@/lib/lab/designs";
import { type GradientLayer, layerCss } from "@/lib/lab/gradient";
import { TEXT_SHADOW_PRESETS, textPresetShadows } from "@/lib/lab/presets";
import { type TextShadowLayer, dropShadowCss, textShadowCss } from "@/lib/lab/shadow";
import { ColorField, Section, Segmented, SliderField, type ToolProps, labelClass } from "./controls";
import { LayerEditor } from "./gradient-tool";

/** Inline styles that reproduce the generated CSS. */
export function textStyle(t: TextDesign): React.CSSProperties {
  const base: React.CSSProperties = { fontFamily: FONT_STACKS[t.font], fontWeight: t.weight, fontSize: t.fontSize, lineHeight: 1.1, letterSpacing: t.letterSpacing };
  if (!t.gradientOn) return { ...base, color: t.color, textShadow: textShadowCss(t.shadows) };
  return { ...base, backgroundImage: layerCss(t.gradient), WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", filter: t.shadows.length ? dropShadowCss(t.shadows) : undefined };
}

export function TextControls({ value: t, onChange, selectedStop, onSelectStop }: ToolProps<TextDesign> & { selectedStop: string | null; onSelectStop: (id: string) => void }) {
  const set = <K extends keyof TextDesign>(key: K, v: TextDesign[K]) => onChange((s) => ({ ...s, [key]: v }), `text-${key}`);
  const patch = (id: string, p: Partial<TextShadowLayer>, tag: string) => onChange((s) => ({ ...s, shadows: s.shadows.map((l) => (l.id === id ? { ...l, ...p } : l)) }), `${tag}-${id}`);
  const setGradient: ToolProps<GradientLayer>["onChange"] = (recipe, tag) => onChange((s) => ({ ...s, gradient: recipe(s.gradient) }), tag ? `text-${tag}` : undefined);
  return (
    <>
      <Section title="Text">
        <Input aria-label="Sample text" value={t.text} maxLength={80} onChange={(e) => set("text", e.target.value)} />
        <Segmented label="Font" value={t.font} options={[{ value: "sans", label: "Sans" }, { value: "serif", label: "Serif" }, { value: "mono", label: "Mono" }]} onChange={(v) => set("font", v)} />
        <div className="grid grid-cols-2 gap-3">
          <SliderField label="Size" value={t.fontSize} min={16} max={160} unit="px" onChange={(v) => set("fontSize", v)} />
          <SliderField label="Weight" value={t.weight} min={100} max={900} step={100} onChange={(v) => set("weight", v)} />
        </div>
        <SliderField label="Letter spacing" value={t.letterSpacing} min={-8} max={24} step={0.5} unit="px" onChange={(v) => set("letterSpacing", v)} />
        <div className="flex items-center justify-between gap-3">
          <span className={labelClass}>Background</span>
          <ColorField label="Preview background" color={t.bg} onChange={(p) => p.color && set("bg", p.color)} />
        </div>
      </Section>

      <Section
        title="Text shadows"
        action={
          <Button type="button" variant="outline" size="xs" disabled={t.shadows.length >= 16} onClick={() => onChange((s) => ({ ...s, shadows: [...s.shadows, makeTextShadow()] }))}>
            <Plus /> Add shadow
          </Button>
        }
      >
        <div className="flex flex-wrap gap-1">
          {TEXT_SHADOW_PRESETS.map((preset) => (
            <Button key={preset.name} type="button" variant="secondary" size="xs" onClick={() => onChange((s) => ({ ...s, gradientOn: false, color: preset.color, bg: preset.bg, shadows: textPresetShadows(preset) }))}>
              {preset.name}
            </Button>
          ))}
        </div>
        {t.shadows.length === 0 ? <p className="text-sm text-muted-foreground">No shadows. Add one or pick a preset.</p> : null}
        <ul className="space-y-2">
          {t.shadows.map((shadow, i) => (
            <li key={shadow.id} className="space-y-2 rounded-lg border border-border p-2">
              <div className="flex items-center gap-1.5">
                <div className="min-w-0 flex-1">
                  <ColorField label={`Shadow ${i + 1}`} color={shadow.color} alpha={shadow.alpha} onChange={(p) => patch(shadow.id, p, "ts-color")} />
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove shadow ${i + 1}`} onClick={() => onChange((s) => ({ ...s, shadows: s.shadows.filter((l) => l.id !== shadow.id) }))}>
                  <Trash2 />
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <SliderField label="X" value={shadow.x} min={-40} max={40} onChange={(v) => patch(shadow.id, { x: v }, "ts-x")} />
                <SliderField label="Y" value={shadow.y} min={-40} max={40} onChange={(v) => patch(shadow.id, { y: v }, "ts-y")} />
                <SliderField label="Blur" value={shadow.blur} min={0} max={60} onChange={(v) => patch(shadow.id, { blur: v }, "ts-blur")} />
              </div>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Fill">
        <label className="flex items-center justify-between gap-3">
          <span className={labelClass}>Gradient text</span>
          <Switch checked={t.gradientOn} onCheckedChange={(v) => set("gradientOn", v)} aria-label="Gradient text" />
        </label>
        {!t.gradientOn ? (
          <div className="flex items-center justify-between gap-3">
            <span className={labelClass}>Colour</span>
            <ColorField label="Text colour" color={t.color} onChange={(p) => p.color && set("color", p.color)} />
          </div>
        ) : null}
      </Section>
      {t.gradientOn ? <LayerEditor value={t.gradient} onChange={setGradient} selectedStop={selectedStop} onSelectStop={onSelectStop} /> : null}
    </>
  );
}

export function TextPreview({ value: t }: ToolProps<TextDesign>) {
  return (
    <div className="@container grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-2xl border border-border p-6" style={{ background: t.bg }}>
      <span data-preview="text" className="max-w-full text-center break-words" style={{ ...textStyle(t), fontSize: `clamp(20px, ${t.fontSize}px, 14cqw)` }}>
        {t.text || "Text"}
      </span>
    </div>
  );
}
