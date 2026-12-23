"use client";
// The light itself: a gradient or a mesh that fills the stage, at rest or moving, with everything that lies on it.
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type RefObject, useEffect, useRef, useSyncExternalStore } from "react";
import { formatColor } from "@/engine/color";
import { MAX_BLOBS, makeBlob } from "@/engine/designs";
import { eased } from "@/engine/motion";
import { finishCss, moves } from "@/engine/finish";
import { type GradientLayer, layersCss, sortedStops } from "@/engine/gradient";
import { t } from "@/i18n";
import { angleTo } from "@/ui/Dial";
import { Lamp } from "@/ui/Lamp";
import { inkOn } from "@/ui/ink";
import { useLocale } from "@/use-locale";
import { hasFinish, lightAt, useGradient, useLab, useMesh, useReading } from "./context";
import { useNextFocus } from "./parts";

/** Whether the light stands at one of its two ends, where it can be edited. */
export function useAtRest(): boolean {
  const { state, clock } = useLab();
  const motion = hasFinish(state.tool) ? state[state.tool].motion : null;
  const time = useSyncExternalStore(clock.subscribe, clock.get, clock.get);
  return !motion || !moves(motion) || (!time.playing && (time.at === 0 || time.at === 1));
}

/** The moving part is on its own, so that only this element is drawn sixty times a second. */
function Glow() {
  const { state, clock } = useLab();
  const time = useSyncExternalStore(clock.subscribe, clock.get, clock.get);
  const tool = state.tool === "mesh" ? "mesh" : "gradient";
  const { motion } = state[tool];
  const { layers, base } = lightAt({ ...state, tool }, motion.on ? eased(motion.ease, time.at) : 0);
  return <div className="glow" data-preview={tool} style={{ backgroundColor: base, backgroundImage: layersCss(layers) }} />;
}

type GripProps = { label: string; angle: number; /** The point it goes around, in per cent of the stage. */ x: number; y: number; color: string; className?: string; onChange: (angle: number) => void };
/** A grip on a circle around a point, to turn something by hand. */
export function AngleGrip({ label, angle, x, y, color, className = "", onChange }: GripProps) {
  const held = useRef(false);
  const follow = (event: PointerEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.offsetParent?.getBoundingClientRect();
    if (!held.current || !box) return;
    onChange(angleTo(new DOMRect(box.left + (box.width * x) / 100, box.top + (box.height * y) / 100, 0, 0), event.clientX, event.clientY, event.shiftKey));
  };
  const press = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    onChange((angle + step * (event.shiftKey ? 15 : 1) + 360) % 360);
  };
  return (
    <button
      type="button"
      role="slider"
      className={`lamp grip ${className}`}
      style={{ "--cx": `${x}%`, "--cy": `${y}%`, "--angle": `${angle}deg`, "--lamp": color, "--on-lamp": inkOn(color) } as CSSProperties}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(angle)}
      aria-valuetext={t("{angle} degrees", { angle: Math.round(angle) })}
      onPointerDown={(event) => {
        if (event.button) return;
        held.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={follow}
      onPointerUp={() => (held.current = false)}
      onPointerCancel={() => (held.current = false)}
      onKeyDown={press}
    />
  );
}

/** The point a gradient turns around, or runs through. */
const middleOf = (layer: GradientLayer): [number, number] => (layer.type === "linear" ? [50, 50] : [layer.x, layer.y]);

/** The way a gradient runs. It lies on the light, below everything that can be taken. */
function Aim() {
  const { layer } = useGradient();
  if (layer.type === "radial") return null;
  const [x, y] = middleOf(layer);
  const half = layer.type === "conic";
  return (
    <div className="aim" aria-hidden="true" style={{ "--cx": `${x}%`, "--cy": `${y}%`, "--angle": `${layer.angle}deg`, "--from": formatColor(sortedStops(layer)[0].color) } as CSSProperties}>
      <span className="aim-line" data-half={half || undefined} />
      {half ? null : <span className="aim-start" />}
    </div>
  );
}

function GradientHandles() {
  useLocale();
  const { layer, editLayer } = useGradient();
  const stops = sortedStops(layer);
  const [first, last] = [stops[0], stops[stops.length - 1]];
  const centred = layer.type !== "linear";
  const [x, y] = middleOf(layer);
  return (
    <>
      {layer.type === "radial" ? null : <AngleGrip label={centred ? t("Start angle") : t("Gradient angle")} angle={layer.angle} x={x} y={y} color={centred ? first.color : last.color} onChange={(angle) => editLayer((now) => ({ ...now, angle }), "angle")} />}
      {centred ? <Lamp name={t("Centre")} x={layer.x} y={layer.y} color={first.color} onMove={(cx, cy) => editLayer((now) => ({ ...now, x: cx, y: cy }), "centre")} /> : null}
    </>
  );
}

function MeshHandles({ box }: { box: RefObject<HTMLDivElement | null> }) {
  useLocale();
  const { shown, edit, chooseLamp } = useMesh();
  const focusNext = useNextFocus(box, ".lamp[data-selected]");
  const remove = (i: number) => {
    const next = shown.blobs[i + 1] ?? shown.blobs[i - 1];
    if (!next) return;
    edit((now) => ({ ...now, blobs: now.blobs.filter((_, at) => at !== i), activeId: next.id }));
    focusNext();
  };
  return shown.blobs.map((blob, i) => (
    <Lamp
      key={blob.id}
      name={t("Lamp {index}", { index: i + 1 })}
      x={blob.x}
      y={blob.y}
      color={blob.color}
      selected={blob.id === shown.activeId}
      onChoose={() => chooseLamp(blob.id)}
      onMove={(x, y) => edit((now) => ({ ...now, blobs: now.blobs.map((one) => (one.id === blob.id ? { ...one, x, y } : one)) }), `lamp-${blob.id}`)}
      onRemove={() => remove(i)}
    />
  ));
}

/** The headline of the text checker. It can be taken by its lamp or by any letter. */
function Headline({ stage }: { stage: RefObject<HTMLDivElement | null> }) {
  useLocale();
  const { state, change, measured } = useLab();
  const { check } = state;
  const words = useRef<HTMLParagraphElement>(null);
  const held = useRef<{ dx: number; dy: number } | null>(null);
  const { ink } = useReading();
  useEffect(() => {
    const box = stage.current;
    const text = words.current;
    if (!box || !text) return;
    const watcher = new ResizeObserver(() => {
      const { width, height } = box.getBoundingClientRect();
      const inner = text.getBoundingClientRect();
      if (width && height) measured({ wide: (inner.width / width) * 100, high: (inner.height / height) * 100, width, height });
    });
    watcher.observe(box);
    watcher.observe(text);
    return () => watcher.disconnect();
  }, [stage, measured]);
  const move = (x: number, y: number) => change((now) => ({ ...now, check: { ...now.check, x, y } }), "headline");
  const keep = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
  return (
    <div className="headline" style={{ "--x": `${check.x}%`, "--y": `${check.y}%`, color: formatColor(ink.color, ink.alpha) } as CSSProperties}>
      <p
        ref={words}
        dir="auto"
        data-user-content={check.sample ? undefined : ""}
        style={{ fontSize: check.size, fontWeight: check.weight }}
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          if (event.button) return;
          held.current = { dx: box.left + box.width / 2 - event.clientX, dy: box.top + box.height / 2 - event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const box = stage.current?.getBoundingClientRect();
          if (held.current && box) move(keep(((event.clientX + held.current.dx - box.left) / box.width) * 100), keep(((event.clientY + held.current.dy - box.top) / box.height) * 100));
        }}
        onPointerUp={() => (held.current = null)}
        onPointerCancel={() => (held.current = null)}
      >
        {check.sample ? t(check.text) : check.text || "\u00a0"}
      </p>
    </div>
  );
}

export function LightStage() {
  useLocale();
  const { state, change, choose } = useLab();
  const stage = useRef<HTMLDivElement>(null);
  const handles = useRef<HTMLDivElement>(null);
  const atRest = useAtRest();
  const tool = state.tool === "mesh" ? "mesh" : "gradient";
  const over = finishCss(state[tool]);
  /** A lamp for the place that was pointed at twice. */
  const addLamp = (clientX: number, clientY: number) => {
    const box = stage.current?.getBoundingClientRect();
    if (tool !== "mesh" || !atRest || !box || state.mesh.blobs.length >= MAX_BLOBS) return;
    const lamp = makeBlob("#ff3d8b", Math.round(((clientX - box.left) / box.width) * 100), Math.round(((clientY - box.top) / box.height) * 100));
    change((now) => ({ ...now, mesh: { ...now.mesh, blobs: [...now.mesh.blobs, lamp] } }));
    choose((now) => ({ ...now, mesh: { ...now.mesh, activeId: lamp.id } }));
  };
  return (
    <>
      <div ref={stage} className="scene checks" onDoubleClick={(event) => (event.target instanceof Element && event.target.closest(".headline") ? undefined : addLamp(event.clientX, event.clientY))}>
        <Glow />
        {over.length ? <div className="glow" style={{ backgroundImage: over.join(", ") }} /> : null}
        {atRest && tool === "gradient" ? <Aim /> : null}
        {state.check.on ? <Headline stage={stage} /> : null}
      </div>
      <div ref={handles} className="handles">
        {atRest ? tool === "mesh" ? <MeshHandles box={handles} /> : <GradientHandles /> : null}
      </div>
    </>
  );
}
