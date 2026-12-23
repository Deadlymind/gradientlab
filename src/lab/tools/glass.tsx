"use client";
import { type PointerEvent, useMemo, useRef, useState } from "react";
import { type Area, type Light, coloursBelow, mostReadable, worstContrast } from "@/engine/contrast";
import { BACKDROPS, type Backdrop, type GlassDesign, glassParts } from "@/engine/designs";
import { type GradientDesign, gradientCss, visibleLayers } from "@/engine/gradient";
import { parseGradient } from "@/engine/parse";
import { t } from "@/i18n";
import { Lamp } from "@/ui/Lamp";
import { ColorField, Slider, Toggle } from "@/ui/fields";
import { clamp } from "@/ui/number";
import { useBelow } from "@/ui/use-below";
import { useLocale } from "@/use-locale";
import { useLab } from "../context";
import { Group, LongSlider } from "../parts";

const BACKDROP_NAMES: Record<Backdrop, string> = { aurora: "Aurora", sunset: "Sunset", shapes: "Shapes", grid: "Grid", gradient: "Your gradient" };

/** What can lie behind the glass. "gradient" is whatever the gradient tool shows. */
function backdropStyle(backdrop: Backdrop, own: string): { backgroundColor?: string; backgroundImage: string } {
  switch (backdrop) {
    case "aurora":
      return {
        backgroundColor: "#0b1026",
        backgroundImage: "radial-gradient(at 12% 18%, #5b2bff 0%, transparent 60%), radial-gradient(at 85% 12%, #00c2ff 0%, transparent 55%), radial-gradient(at 70% 90%, #b6ff3c 0%, transparent 50%), radial-gradient(at 10% 85%, #ff3d8b 0%, transparent 55%)",
      };
    case "sunset":
      return { backgroundImage: "linear-gradient(160deg, #2b1055 0%, #d53369 50%, #ffb347 100%)" };
    case "shapes":
      return {
        backgroundColor: "#f1f5f9",
        backgroundImage:
          "radial-gradient(circle at 24% 32%, #ff3d8b 0%, #ff3d8b 16%, transparent 16.2%), radial-gradient(circle at 74% 66%, #5b2bff 0%, #5b2bff 22%, transparent 22.2%), radial-gradient(circle at 62% 20%, #ffd000 0%, #ffd000 9%, transparent 9.2%), radial-gradient(circle at 34% 80%, #00c2ff 0%, #00c2ff 12%, transparent 12.2%)",
      };
    case "grid":
      return {
        backgroundColor: "#0f172a",
        backgroundImage:
          "repeating-linear-gradient(0deg, rgba(182,255,60,0.5) 0px, rgba(182,255,60,0.5) 2px, transparent 2px, transparent 32px), repeating-linear-gradient(90deg, rgba(0,194,255,0.5) 0px, rgba(0,194,255,0.5) 2px, transparent 2px, transparent 32px)",
      };
    case "gradient":
      return { backgroundColor: "#ffffff", backgroundImage: own };
  }
}

const parsed = new Map<Backdrop, Light>();
/** The same colours in a form that can be measured. */
function lightOf(backdrop: Backdrop, own: GradientDesign): Light {
  if (backdrop === "gradient") return { layers: visibleLayers(own), base: "#ffffff" };
  const known = parsed.get(backdrop);
  if (known) return known;
  const { backgroundColor, backgroundImage } = backdropStyle(backdrop, "");
  const light = { layers: parseGradient(backgroundImage)?.layers ?? [], base: backgroundColor };
  parsed.set(backdrop, light);
  return light;
}

/** Until the card is measured. */
const CARD: Area = { left: 30, top: 34, width: 40, height: 24 };
const PLACE = { x: 50, y: 34 };

function useGlass() {
  const { state, change } = useLab();
  const set = (next: Partial<GlassDesign>, label?: string) => change((now) => ({ ...now, glass: { ...now.glass, ...next } }), label);
  return { glass: state.glass, own: gradientCss(state.gradient), set };
}

export function GlassStage() {
  useLocale();
  const { glass, own } = useGlass();
  const { gradient } = useLab().state;
  const scene = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // Where the middle of its upper edge lies. It is only for looking, so it is no part of the design.
  const [place, setPlace] = useState(PLACE);
  const held = useRef<{ dx: number; dy: number } | null>(null);
  const parts = glassParts(glass);
  // The words take the colour that reads better on what shines through, wherever the glass is moved.
  const { area, width, height } = useBelow(scene, card, CARD);
  const ink = useMemo(() => {
    const below = coloursBelow(lightOf(glass.backdrop, gradient), width, height, { left: place.x - area.width / 2, top: place.y, width: area.width, height: area.height }, 400);
    const tint = { color: glass.tint, alpha: glass.tintAlpha };
    // White looks more like glass, so it stays as long as it can be read.
    return worstContrast({ color: "#ffffff" }, below, tint) >= 2.5 ? "#ffffff" : mostReadable(["#ffffff", "#0f172a"], below, tint).color;
  }, [glass.backdrop, glass.tint, glass.tintAlpha, gradient, place, area.width, area.height, width, height]);
  const down = (event: PointerEvent<HTMLDivElement>) => {
    const stage = event.currentTarget.offsetParent?.getBoundingClientRect();
    if (event.button || !stage || (event.target instanceof Element && event.target.closest("button"))) return;
    held.current = { dx: (place.x / 100) * stage.width - event.clientX, dy: (place.y / 100) * stage.height - event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const stage = event.currentTarget.offsetParent?.getBoundingClientRect();
    if (held.current && stage) setPlace({ x: clamp(((event.clientX + held.current.dx) / stage.width) * 100, 0, 100), y: clamp(((event.clientY + held.current.dy) / stage.height) * 100, 0, 100) });
  };
  return (
    <>
      <div ref={scene} className="scene" style={backdropStyle(glass.backdrop, own)}>
        <div
          ref={card}
          className="glass-card"
          data-preview="glass"
          style={{
            left: `${place.x}%`,
            top: `${place.y}%`,
            backgroundColor: parts.tint,
            backgroundImage: parts.noise ?? undefined,
            WebkitBackdropFilter: parts.filter,
            backdropFilter: parts.filter,
            border: glass.borderWidth > 0 ? parts.border : undefined,
            borderRadius: parts.radius,
            boxShadow: glass.shadow ? parts.shadow : undefined,
            color: ink,
          }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => (held.current = null)}
          onPointerCancel={() => (held.current = null)}
        >
          <p className="glass-title">{t("Frosted, not foggy")}</p>
          <p>{t("Blur and saturation act on whatever sits behind this card.")}</p>
        </div>
      </div>
      <div className="handles">
        <Lamp className="small" name={t("Move the glass")} x={place.x} y={place.y} color="#ffffff" onMove={(x, y) => setPlace({ x, y })} />
      </div>
    </>
  );
}

export function GlassPanel() {
  useLocale();
  const { glass, own, set } = useGlass();
  return (
    <>
      <Group title="Glass" open>
        <Slider label="Saturation" value={glass.saturation} min={0} max={300} step={5} unit="%" onChange={(saturation) => set({ saturation }, "saturation")} />
        <ColorField label="Tint" color={glass.tint} alpha={glass.tintAlpha} onChange={(tint, tintAlpha) => set(tintAlpha === undefined ? { tint } : { tint, tintAlpha }, "tint")} />
        <Slider label="Tint opacity" value={Math.round(glass.tintAlpha * 100)} min={0} max={100} unit="%" onChange={(value) => set({ tintAlpha: value / 100 }, "tint-alpha")} />
        <Slider label="Noise" value={Math.round(glass.noise * 100)} min={0} max={50} unit="%" onChange={(value) => set({ noise: value / 100 }, "noise")} />
      </Group>
      <Group title="Edge" open>
        <Slider label="Border width" value={glass.borderWidth} min={0} max={8} step={0.5} unit="px" onChange={(borderWidth) => set({ borderWidth }, "border")} />
        <Slider label="Border opacity" value={Math.round(glass.borderAlpha * 100)} min={0} max={100} unit="%" onChange={(value) => set({ borderAlpha: value / 100 }, "border-alpha")} />
        <Slider label="Corner radius" value={glass.radius} min={0} max={80} unit="px" onChange={(radius) => set({ radius }, "radius")} />
        <Toggle label="Drop shadow" checked={glass.shadow} onChange={(shadow) => set({ shadow })} />
      </Group>
      <Group title="Backdrop" open value={BACKDROP_NAMES[glass.backdrop]}>
        <div className="styles">
          {BACKDROPS.map((backdrop) => (
            <button key={backdrop} type="button" className="style" aria-pressed={glass.backdrop === backdrop} onClick={() => set({ backdrop })}>
              <span aria-hidden="true" style={backdropStyle(backdrop, own)} />
              {BACKDROP_NAMES[backdrop]}
            </button>
          ))}
        </div>
        <p className="hint">The backdrop and the words are only there to look at. They are not part of the code.</p>
      </Group>
      <Group title="Browser support">
        <p className="hint">Works in Chrome and Edge 76, Firefox 103, Safari 9 and newer. Older browsers show only the tint, so choose one on which your text stays readable.</p>
      </Group>
    </>
  );
}

export function GlassBar() {
  const { glass, set } = useGlass();
  return <LongSlider label="Backdrop blur" value={glass.blur} min={0} max={60} step={0.5} unit="px" marks={[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60]} onChange={(blur) => set({ blur }, "blur")} />;
}
