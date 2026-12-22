"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Info } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { hexToRgb, luminance } from "@/lib/lab/color";
import { BACKDROPS, type Backdrop, type GlassDesign, glassParts } from "@/lib/lab/designs";
import { cn } from "@/lib/utils";
import { ColorField, Section, SliderField, type ToolProps, labelClass } from "./controls";

const BACKDROP_LABELS: Record<Backdrop, string> = { aurora: "Aurora", sunset: "Sunset", shapes: "Shapes", grid: "Grid", gradient: "Your gradient" };

/** CSS backgrounds to put behind the glass. "gradient" is whatever is in the Gradient tool. */
export function backdropStyle(backdrop: Backdrop, userGradient: string): React.CSSProperties {
  switch (backdrop) {
    case "aurora":
      return {
        backgroundColor: "#0b1026",
        backgroundImage:
          "radial-gradient(at 12% 18%, #5b2bff 0%, transparent 60%), radial-gradient(at 85% 12%, #00c2ff 0%, transparent 55%), radial-gradient(at 70% 90%, #b6ff3c 0%, transparent 50%), radial-gradient(at 10% 85%, #ff3d8b 0%, transparent 55%)",
      };
    case "sunset":
      return { backgroundImage: "linear-gradient(160deg, #2b1055 0%, #d53369 50%, #ffb347 100%)" };
    case "shapes":
      return {
        backgroundColor: "#f1f5f9",
        backgroundImage:
          "radial-gradient(circle at 24% 32%, #ff3d8b 0%, #ff3d8b 16%, transparent 16.4%), radial-gradient(circle at 74% 66%, #5b2bff 0%, #5b2bff 22%, transparent 22.4%), radial-gradient(circle at 62% 20%, #ffd000 0%, #ffd000 9%, transparent 9.4%), radial-gradient(circle at 34% 80%, #00c2ff 0%, #00c2ff 12%, transparent 12.4%)",
      };
    case "grid":
      return {
        backgroundColor: "#0f172a",
        backgroundImage:
          "repeating-linear-gradient(0deg, rgba(182,255,60,0.5) 0px, rgba(182,255,60,0.5) 2px, transparent 2px, transparent 32px), repeating-linear-gradient(90deg, rgba(0,194,255,0.5) 0px, rgba(0,194,255,0.5) 2px, transparent 2px, transparent 32px)",
      };
    case "gradient":
      return { backgroundColor: "#ffffff", backgroundImage: userGradient };
  }
}

export function glassStyle(g: GlassDesign): React.CSSProperties {
  const p = glassParts(g);
  return {
    backgroundColor: p.tint,
    backgroundImage: p.noise ?? undefined,
    WebkitBackdropFilter: p.filter,
    backdropFilter: p.filter,
    border: g.borderWidth > 0 ? p.border : undefined,
    borderRadius: p.radius,
    boxShadow: g.shadow ? p.shadow : undefined,
  };
}

export function GlassControls({ value: g, onChange, userGradient }: ToolProps<GlassDesign> & { userGradient: string }) {
  useLocale();
  const set = <K extends keyof GlassDesign>(key: K, v: GlassDesign[K]) => onChange((s) => ({ ...s, [key]: v }), `glass-${key}`);
  return (
    <>
      <Section title="Glass">
        <SliderField label="Backdrop blur" value={g.blur} min={0} max={60} step={0.5} unit="px" onChange={(v) => set("blur", v)} />
        <SliderField label="Saturation" value={g.saturation} min={0} max={300} step={5} unit="%" onChange={(v) => set("saturation", v)} />
        <div className="space-y-1.5">
          <span className={labelClass}>Tint</span>
          <ColorField label="Tint" color={g.tint} alpha={g.tintAlpha} onChange={(p) => onChange((s) => ({ ...s, tint: p.color ?? s.tint, tintAlpha: p.alpha ?? s.tintAlpha }), "glass-tint")} />
        </div>
        <SliderField label="Noise" value={Math.round(g.noise * 100)} min={0} max={50} unit="%" onChange={(v) => set("noise", v / 100)} />
      </Section>
      <Section title="Edge">
        <SliderField label="Border width" value={g.borderWidth} min={0} max={8} step={0.5} unit="px" onChange={(v) => set("borderWidth", v)} />
        <SliderField label="Border opacity" value={Math.round(g.borderAlpha * 100)} min={0} max={100} unit="%" onChange={(v) => set("borderAlpha", v / 100)} />
        <SliderField label="Corner radius" value={g.radius} min={0} max={80} unit="px" onChange={(v) => set("radius", v)} />
        <label className="flex items-center justify-between gap-3">
          <span className={labelClass}>Drop shadow</span>
          <Switch checked={g.shadow} onCheckedChange={(v) => set("shadow", v)} aria-label="Drop shadow" />
        </label>
      </Section>
      <Section title="Backdrop">
        <div role="radiogroup" aria-label="Backdrop" className="grid grid-cols-5 gap-1.5">
          {BACKDROPS.map((b) => (
            <button
              key={b}
              type="button"
              role="radio"
              aria-checked={g.backdrop === b}
              aria-label={BACKDROP_LABELS[b]}
              title={BACKDROP_LABELS[b]}
              className={cn("aspect-square rounded-md border border-border bg-cover outline-none focus-visible:ring-2 focus-visible:ring-ring", g.backdrop === b && "ring-2 ring-brand ring-offset-2 ring-offset-background")}
              style={backdropStyle(b, userGradient)}
              onClick={() => set("backdrop", b)}
            />
          ))}
        </div>
        <p translate="no" className="text-xs text-muted-foreground">
          {t("Backdrop: {name}. The backdrop is only for the preview and is not part of the generated code.", { name: t(BACKDROP_LABELS[g.backdrop]) })}
        </p>
      </Section>
      <Section title="Browser support">
        <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <span>
            <code className="font-mono">backdrop-filter</code> works in Chrome and Edge 76+, Firefox 103+ and Safari 9+. Safari before version 18 needs the <code className="font-mono">-webkit-</code> prefix, which the generated CSS includes. In a browser without support the panel shows only its tint, so keep the tint dark or light enough for text to stay readable.
          </span>
        </p>
      </Section>
    </>
  );
}

export function GlassPreview({ value: g, userGradient }: ToolProps<GlassDesign> & { userGradient: string }) {
  useLocale();
  return (
    <div className="relative grid aspect-[16/10] min-h-fit w-full place-items-center py-5 overflow-hidden rounded-2xl border border-border" style={backdropStyle(g.backdrop, userGradient)}>
      <div data-preview="glass" translate="no" className="w-[84%] max-w-sm p-4 [overflow-wrap:anywhere] sm:w-[62%] sm:p-6" style={{ ...glassStyle(g), color: g.tintAlpha > 0.5 && luminance(...hexToRgb(g.tint)) > 0.45 ? "#0f172a" : "#ffffff", textShadow: "0 1px 2px rgba(0,0,0,0.15)" }}>
        <p className="font-mono text-[10px] tracking-[0.14em] uppercase opacity-80 rtl:tracking-normal">{t("Glass panel")}</p>
        <p className="mt-2 font-heading text-xl leading-tight font-bold sm:text-2xl">{t("Frosted, not foggy")}</p>
        <p className="mt-2 text-xs leading-relaxed opacity-85 sm:text-sm">{t("Blur and saturation act on whatever sits behind this card.")}</p>
      </div>
    </div>
  );
}
