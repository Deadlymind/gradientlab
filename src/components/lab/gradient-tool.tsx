"use client";

import { rtl, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useMemo } from "react";
import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, FlipHorizontal2, Plus, Rows3, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { contrastRatio, luminance } from "@/lib/lab/color";
import {
  EASES,
  type Ease,
  type GradientDesign,
  type GradientLayer,
  type GradientStop,
  HUES,
  RADIAL_SIZES,
  type RadialSize,
  colorAt,
  gradientCss,
  layerCss,
  makeLayer,
  makeStop,
  rasterize,
  sortedStops,
  uid,
  visibleLayers,
} from "@/lib/lab/gradient";
import { GRADIENT_PRESETS, presetDesign } from "@/lib/lab/presets";
import { cn } from "@/lib/utils";
import type { Hue } from "@/lib/lab/color";
import { AngleDial, ColorField, DragPoint, NumberInput, Section, Segmented, SliderField, type ToolProps, labelClass } from "./controls";

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** The bar of colour stops: click the bar to add a stop, drag a handle to move it, Delete to remove it. */
export function StopBar({ layer, selectedId, onSelect, onChange }: { layer: GradientLayer; selectedId: string | null; onSelect: (id: string) => void; onChange: ToolProps<GradientLayer>["onChange"] }) {
  useLocale();
  const strip = layerCss({ ...layer, type: "linear", angle: 90, repeating: false, scale: 100, unit: "%" });
  const posFromPointer = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    return Math.round(clamp(((clientX - rect.left) / rect.width) * 100, 0, 100));
  };
  const setPos = (id: string, pos: number) => onChange((l) => ({ ...l, stops: l.stops.map((s) => (s.id === id ? { ...s, pos } : s)) }), `stop-pos-${id}`);
  // Nothing to remove with two stops: no change, so no empty undo step that would also wipe redo.
  const remove = (id: string) => {
    if (layer.stops.length > 2) onChange((l) => ({ ...l, stops: l.stops.filter((s) => s.id !== id) }));
  };
  return (
    <div className="px-2.5 pt-1 pb-5">
      <div
        data-stop-track
        className="bg-checker relative h-9 cursor-copy rounded-md border border-border"
        title="Click to add a colour stop"
        onPointerDown={(e) => {
          if (e.target !== e.currentTarget && !(e.target as HTMLElement).dataset.stopFill) return;
          const pos = posFromPointer(e.clientX, e.currentTarget);
          const sample = colorAt(layer, pos);
          const stop = makeStop(sample.color, pos, sample.alpha);
          onChange((l) => ({ ...l, stops: [...l.stops, stop] }));
          onSelect(stop.id);
        }}
      >
        <div data-stop-fill="1" className="absolute inset-0 rounded-[5px]" style={{ backgroundImage: strip }} />
        {layer.stops.map((stop) => (
          <button
            key={stop.id}
            type="button"
            role="slider"
            translate="no"
            aria-label={t("Colour stop {color}", { color: stop.color })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(stop.pos)}
            aria-valuetext={`${Math.round(stop.pos)}%`}
            className={cn(
              "absolute top-full z-10 -mt-2 h-6 w-4 -translate-x-1/2 cursor-ew-resize touch-none rounded-[5px] border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5),0_1px_4px_rgba(0,0,0,0.3)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1",
              stop.id === selectedId && "z-20 shadow-[0_0_0_2px_var(--brand),0_1px_5px_rgba(0,0,0,0.4)]",
            )}
            style={{ left: `${stop.pos}%`, background: stop.color }}
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              onSelect(stop.id);
            }}
            onPointerMove={(e) => {
              const track = e.currentTarget.parentElement;
              if (track && e.currentTarget.hasPointerCapture(e.pointerId)) setPos(stop.id, posFromPointer(e.clientX, track));
            }}
            onFocus={() => onSelect(stop.id)}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 10 : 1;
              if (e.key === "ArrowLeft" || e.key === "ArrowDown") setPos(stop.id, clamp(stop.pos - step, 0, 100));
              else if (e.key === "ArrowRight" || e.key === "ArrowUp") setPos(stop.id, clamp(stop.pos + step, 0, 100));
              else if (e.key === "Delete" || e.key === "Backspace") remove(stop.id);
              else return;
              e.preventDefault();
            }}
          />
        ))}
      </div>
    </div>
  );
}

function StopRows({ layer, selectedId, onSelect, onChange }: { layer: GradientLayer; selectedId: string | null; onSelect: (id: string) => void; onChange: ToolProps<GradientLayer>["onChange"] }) {
  const patch = (id: string, p: Partial<GradientStop>, tag: string) => onChange((l) => ({ ...l, stops: l.stops.map((s) => (s.id === id ? { ...s, ...p } : s)) }), `${tag}-${id}`);
  return (
    <ul className="space-y-1.5">
      {sortedStops(layer).map((stop) => (
        <li
          key={stop.id}
          className={cn("flex items-center gap-1.5 rounded-lg border border-transparent p-1", stop.id === selectedId && "border-border bg-muted/50")}
          onPointerDown={() => onSelect(stop.id)}
        >
          <div className="min-w-0 flex-1">
            <ColorField label="Stop at {position}%" vars={{ position: Math.round(stop.pos) }} color={stop.color} alpha={stop.alpha} onChange={(p) => patch(stop.id, p, "stop-color")} />
          </div>
          <NumberInput label="Stop position in percent" className="w-14" value={stop.pos} min={0} max={100} onChange={(pos) => patch(stop.id, { pos }, "stop-pos")} />
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Remove stop"
            disabled={layer.stops.length <= 2}
            onClick={() => onChange((l) => ({ ...l, stops: l.stops.filter((s) => s.id !== stop.id) }))}
          >
            <Trash2 />
          </Button>
        </li>
      ))}
    </ul>
  );
}

const typeOptions = [
  { value: "linear" as const, label: "Linear" },
  { value: "radial" as const, label: "Radial" },
  { value: "conic" as const, label: "Conic" },
];

const spaceOptions = [
  { value: "srgb" as const, label: "sRGB" },
  { value: "oklch" as const, label: "OKLCH" },
  { value: "oklab" as const, label: "OKLAB" },
];

/** Everything about one gradient layer. Also used for the text fill. */
export function LayerEditor({ value: layer, onChange, selectedStop, onSelectStop }: ToolProps<GradientLayer> & { selectedStop: string | null; onSelectStop: (id: string) => void }) {
  useLocale();
  const set = <K extends keyof GradientLayer>(key: K, v: GradientLayer[K], tag?: string) => onChange((l) => ({ ...l, [key]: v }), tag ?? `layer-${key}`);
  const showTile = layer.repeating || layer.unit === "px" || layer.scale !== 100;
  return (
    <>
      <Section title="Type">
        <Segmented label="Gradient type" value={layer.type} options={typeOptions} onChange={(v) => onChange((l) => ({ ...l, type: v, unit: v === "conic" ? "%" : l.unit }))} />
        <label className="flex items-center justify-between gap-3">
          <span className={labelClass}>Repeating</span>
          <Switch
            checked={layer.repeating}
            onCheckedChange={(v) => onChange((l) => ({ ...l, repeating: v, scale: v && l.scale === 100 && l.unit === "%" ? 20 : !v && l.unit === "%" ? 100 : l.scale }))}
            aria-label="Repeating gradient"
          />
        </label>
        {showTile ? (
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <SliderField label={layer.repeating ? "Tile size" : "Stop range"} value={layer.scale} min={1} max={layer.unit === "px" ? 400 : 100} step={1} unit={layer.type === "conic" ? "%" : layer.unit} onChange={(v) => set("scale", v)} />
            </div>
            {layer.type !== "conic" ? (
              <Segmented
                className="w-20"
                label="Tile unit"
                value={layer.unit}
                options={[{ value: "%", label: "%" }, { value: "px", label: "px" }]}
                onChange={(v) => onChange((l) => ({ ...l, unit: v, scale: v === "px" ? Math.max(8, Math.round(l.scale * 2)) : Math.min(100, Math.round(l.scale / 2)) }))}
              />
            ) : null}
          </div>
        ) : null}
      </Section>

      <Section
        title="Colour stops"
        action={
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon-sm" aria-label="Reverse stops" title="Reverse stops" onClick={() => onChange((l) => ({ ...l, stops: sortedStops(l).reverse().map((s) => ({ ...s, pos: 100 - s.pos })) }))}>
              <FlipHorizontal2 />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Space stops evenly"
              title="Space stops evenly"
              onClick={() =>
                onChange((l) => {
                  const order = sortedStops(l).map((s) => s.id);
                  return { ...l, stops: l.stops.map((s) => ({ ...s, pos: Math.round((order.indexOf(s.id) / Math.max(1, order.length - 1)) * 100) })) };
                })
              }
            >
              <Rows3 className="rotate-90" />
            </Button>
          </div>
        }
      >
        <StopBar layer={layer} selectedId={selectedStop} onSelect={onSelectStop} onChange={onChange} />
        <StopRows layer={layer} selectedId={selectedStop} onSelect={onSelectStop} onChange={onChange} />
        <p className="text-xs text-muted-foreground">Click the bar to add a stop. Drag a handle or use the arrow keys to move it, Delete to remove it.</p>
      </Section>

      <Section title={layer.type === "linear" ? "Direction" : "Geometry"}>
        {layer.type !== "radial" ? (
          <div className="flex items-center gap-4">
            <AngleDial label={layer.type === "linear" ? "Gradient angle" : "Start angle"} value={layer.angle} onChange={(v) => set("angle", v, "layer-angle")} />
            <div className="flex-1 space-y-2">
              <SliderField label={layer.type === "linear" ? "Angle" : "Start angle"} value={layer.angle} min={0} max={360} unit="°" onChange={(v) => set("angle", v, "layer-angle")} />
              <div className="flex flex-wrap gap-1">
                {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => set("angle", a)}
                    className={cn("h-6 rounded border border-border px-1.5 font-mono text-[10px] text-muted-foreground hover:text-foreground", layer.angle === a && "border-brand text-foreground")}
                  >
                    {a}°
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <>
            <Segmented label="Shape" value={layer.shape} options={[{ value: "ellipse", label: "Ellipse" }, { value: "circle", label: "Circle" }]} onChange={(v) => set("shape", v)} />
            <div className="flex items-center justify-between gap-3">
              <span className={labelClass}>Size</span>
              <Select dir={rtl() ? "rtl" : "ltr"} value={layer.size} onValueChange={(v) => set("size", v as RadialSize)}>
                <SelectTrigger size="sm" className="min-h-8 data-[size=sm]:h-auto w-52 max-w-[65%] whitespace-normal" aria-label="Radial size">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RADIAL_SIZES.map((s) => (
                    <SelectItem key={s} value={s}>
                      <span translate="no">{t(s)}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        )}
        {layer.type !== "linear" ? (
          <div className="grid grid-cols-2 gap-3">
            <SliderField label="Centre X" value={layer.x} min={0} max={100} unit="%" onChange={(v) => set("x", v, "layer-pos")} />
            <SliderField label="Centre Y" value={layer.y} min={0} max={100} unit="%" onChange={(v) => set("y", v, "layer-pos")} />
          </div>
        ) : null}
      </Section>

      <Section title="Blending">
        <label className="flex items-center justify-between gap-3">
          <span>
            <span className={labelClass}>Smooth</span>
            <span className="block text-xs text-muted-foreground">Adds eased in-between stops so the middle never turns grey. Works in every browser.</span>
          </span>
          <Switch checked={layer.smooth} onCheckedChange={(v) => set("smooth", v)} aria-label="Smooth gradient" />
        </label>
        {layer.smooth ? (
          <>
            <SliderField label="Extra stops per segment" value={layer.smoothSteps} min={1} max={12} onChange={(v) => set("smoothSteps", v)} />
            <div className="flex items-center justify-between gap-3">
              <span className={labelClass}>Easing</span>
              <Select dir={rtl() ? "rtl" : "ltr"} value={layer.ease} onValueChange={(v) => set("ease", v as Ease)}>
                <SelectTrigger size="sm" className="min-h-8 data-[size=sm]:h-auto w-44 max-w-[60%] whitespace-normal" aria-label="Easing">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EASES.map((e) => (
                    <SelectItem key={e} value={e}>
                      <span translate="no">{t(e)}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <span className={labelClass}>Colour space</span>
              <Segmented label="Colour interpolation space" value={layer.space} options={spaceOptions} onChange={(v) => set("space", v)} />
            </div>
            {layer.space === "oklch" ? (
              <div className="flex items-center justify-between gap-3">
                <span className={labelClass}>Hue direction</span>
                <Select dir={rtl() ? "rtl" : "ltr"} value={layer.hue} onValueChange={(v) => set("hue", v as Hue)}>
                  <SelectTrigger size="sm" className="min-h-8 data-[size=sm]:h-auto w-44 max-w-[60%] whitespace-normal" aria-label="Hue direction">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {HUES.map((h) => (
                      <SelectItem key={h} value={h}>
                        <span translate="no">{t(h)}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : null}
          </>
        )}
      </Section>
    </>
  );
}

function layerName(layer: GradientLayer): React.ReactNode {
  const kind = `${layer.repeating ? "Repeating " : ""}${layer.type}`;
  const label = t(kind.charAt(0).toUpperCase() + kind.slice(1));
  return layer.type === "radial" ? label : <>{label} <bdi dir="ltr">{Math.round(layer.angle)}°</bdi></>;
}

export function GradientControls({ value: design, onChange, selectedStop, onSelectStop }: ToolProps<GradientDesign> & { selectedStop: string | null; onSelectStop: (id: string) => void }) {
  useLocale();
  const active = design.layers.find((l) => l.id === design.activeId) ?? design.layers[0];
  const index = design.layers.indexOf(active);
  const setLayer: ToolProps<GradientLayer>["onChange"] = (recipe, tag) =>
    onChange((d) => ({ ...d, layers: d.layers.map((l) => (l.id === active.id ? recipe(l) : l)) }), tag ? `${tag}-${active.id}` : undefined);
  const move = (dir: -1 | 1) =>
    onChange((d) => {
      const layers = [...d.layers];
      const to = index + dir;
      if (to < 0 || to >= layers.length) return d;
      [layers[index], layers[to]] = [layers[to], layers[index]];
      return { ...d, layers };
    });
  return (
    <>
      <Section
        title="Layers"
        action={
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={design.layers.length >= 8}
            onClick={() => {
              const layer = makeLayer({ type: "radial", shape: "circle", x: 30, y: 30, stops: [makeStop("#ffffff", 0, 0.7), makeStop("#ffffff", 60, 0)] });
              onChange((d) => ({ layers: [layer, ...d.layers], activeId: layer.id }));
            }}
          >
            <Plus /> Add layer
          </Button>
        }
      >
        <ul className="space-y-1">
          {design.layers.map((layer, i) => (
            <li key={layer.id} className={cn("flex items-center gap-1 rounded-lg border border-transparent p-1", layer.id === active.id && "border-border bg-muted/50")}>
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 rounded-md text-start outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-pressed={layer.id === active.id} onClick={() => layer.id !== active.id && onChange((d) => ({ ...d, activeId: layer.id }))}>
                <span className="bg-checker relative size-7 shrink-0 overflow-hidden rounded-md border border-border">
                  <span className="absolute inset-0" style={{ backgroundImage: layerCss(layer) }} />
                </span>
                <span translate="no" className="truncate text-sm">{layerName(layer)}</span>
                <span className="font-mono text-[10px] text-muted-foreground">{i === 0 ? "top" : i === design.layers.length - 1 ? "bottom" : ""}</span>
              </button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={layer.visible ? "Hide layer" : "Show layer"} onClick={() => onChange((d) => ({ ...d, layers: d.layers.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l)) }))}>
                {layer.visible ? <Eye /> : <EyeOff />}
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-1">
          <Button type="button" variant="ghost" size="xs" disabled={index === 0} onClick={() => move(-1)}>
            <ArrowUp /> Up
          </Button>
          <Button type="button" variant="ghost" size="xs" disabled={index === design.layers.length - 1} onClick={() => move(1)}>
            <ArrowDown /> Down
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={design.layers.length >= 8}
            onClick={() => {
              const copy = { ...active, id: uid(), stops: active.stops.map((s) => ({ ...s, id: uid() })) };
              onChange((d) => ({ layers: [...d.layers.slice(0, index), copy, ...d.layers.slice(index)], activeId: copy.id }));
            }}
          >
            <Copy /> Duplicate
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={design.layers.length <= 1}
            onClick={() =>
              onChange((d) => {
                const layers = d.layers.filter((l) => l.id !== active.id);
                return { layers, activeId: layers[Math.min(index, layers.length - 1)].id };
              })
            }
          >
            <Trash2 /> Delete
          </Button>
        </div>
        {design.layers.length > 1 ? <p className="text-xs text-muted-foreground">Lower layers show through wherever the layers above them are transparent. Lower a stop&apos;s opacity to let them through.</p> : null}
      </Section>

      <LayerEditor value={active} onChange={setLayer} selectedStop={selectedStop} onSelectStop={onSelectStop} />

      <Section title="Presets">
        <div className="grid grid-cols-6 gap-1.5">
          {GRADIENT_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              title={preset.name}
              aria-label={`Preset: ${preset.name}`}
              className="aspect-square rounded-md border border-border outline-none transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
              style={{ backgroundImage: preset.css }}
              onClick={() => onChange(() => presetDesign(preset))}
            />
          ))}
        </div>
      </Section>
    </>
  );
}

const grade = (ratio: number) => (ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA large" : "Fail");

/** How readable white and black text would be over the layers, judged at the worst spot. */
export function ContrastHint({ layers, base }: { layers: GradientLayer[]; base?: string }) {
  useLocale();
  const result = useMemo(() => {
    const w = 24;
    const h = 15;
    const px = rasterize(layers, w, h, base ?? "#ffffff");
    let minWhite = Infinity;
    let minBlack = Infinity;
    for (let i = 0; i < px.length; i += 4) {
      const lum = luminance(px[i], px[i + 1], px[i + 2]);
      minWhite = Math.min(minWhite, contrastRatio(1, lum));
      minBlack = Math.min(minBlack, contrastRatio(0, lum));
    }
    return { minWhite, minBlack };
  }, [layers, base]);
  const best = result.minWhite >= result.minBlack ? "white" : "black";
  const row = (name: "white" | "black", ratio: number) => (
    <div className={cn("flex items-center gap-2 rounded-md px-2 py-1", best === name && "bg-muted")}>
      <span translate="no" className={cn("grid size-5 place-items-center rounded border border-border text-[11px] font-bold", name === "white" ? "bg-neutral-900 text-white" : "bg-white text-black")}>{t("A")}</span>
      <span translate="no" className="text-xs capitalize">{t(`${name} text`)}</span>
      <span className="tabular font-mono text-xs">{ratio.toFixed(2)}:1</span>
      <span className={cn("rounded px-1.5 py-0.5 font-mono text-[10px]", ratio >= 4.5 ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : ratio >= 3 ? "bg-amber-500/15 text-amber-700 dark:text-amber-400" : "bg-red-500/15 text-red-700 dark:text-red-400")}>{grade(ratio)}</span>
    </div>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1" aria-live="polite">
      <span className={labelClass}>Text contrast (worst spot)</span>
      {row("white", result.minWhite)}
      {row("black", result.minBlack)}
      {Math.max(result.minWhite, result.minBlack) < 4.5 ? <span className="text-xs text-muted-foreground">Neither passes AA everywhere. Put text on the lighter or darker end, or add a scrim.</span> : null}
    </div>
  );
}

export function GradientPreview({ value: design, onChange }: ToolProps<GradientDesign>) {
  useLocale();
  const active = design.layers.find((l) => l.id === design.activeId) ?? design.layers[0];
  const layers = useMemo(() => visibleLayers(design), [design]);
  const best = useMemo(() => {
    const px = rasterize(layers, 8, 5, "#ffffff");
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += luminance(px[i], px[i + 1], px[i + 2]);
    return sum / (px.length / 4) > 0.4 ? "#000000" : "#ffffff";
  }, [layers]);
  return (
    <div className="space-y-3">
      <div className="bg-checker relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-border">
        <div data-preview="gradient" className="absolute inset-0" style={{ backgroundImage: gradientCss(design) }} />
        <span translate="no" className="pointer-events-none absolute bottom-3 start-4 font-heading text-2xl font-bold select-none" style={{ color: best }}>
          {t("Aa")}
        </span>
        {active.type !== "linear" && active.visible ? (
          <DragPoint
            label="Gradient centre"
            x={active.x}
            y={active.y}
            active
            onMove={(x, y) => onChange((d) => ({ ...d, layers: d.layers.map((l) => (l.id === active.id ? { ...l, x, y } : l)) }), `layer-pos-${active.id}`)}
          />
        ) : null}
      </div>
      <ContrastHint layers={layers} />
    </div>
  );
}
