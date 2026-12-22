"use client";
// The stops of a gradient on a long, precise line.
import { ArrowLeftRight, FlipHorizontal2, MoveHorizontal, Plus, Repeat2, Trash2 } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, useRef } from "react";
import { formatColor } from "@/engine/color";
import { type GradientLayer, type GradientStop, MAX_STOPS, layerCss, placeOf, sortedStops, unitOf } from "@/engine/gradient";
import { addStop, canMirror, mirrorStops, removeStop, reverseStops, spaceEvenly, swapStops } from "@/engine/stops";
import { t } from "@/i18n";
import { ColorField, NumberField } from "@/ui/fields";
import { clamp } from "@/ui/number";
import { useLocale } from "@/use-locale";
import { type EditLayer, useLab } from "./context";
import { Op, Scale, stopped, tell, useNextFocus } from "./parts";

const MARKS = Array.from({ length: 21 }, (_, i) => i * 5);

/** Whole tens and fives hold a stop that comes close. */
const magnet = (pos: number) => {
  const near = Math.round(pos / 5) * 5;
  return Math.abs(pos - near) < 0.4 ? near : Math.round(pos * 10) / 10;
};

function Stop({ stop, chosen, onChoose, onMove, onRemove }: { stop: GradientStop; chosen: boolean; onChoose: () => void; onMove: (pos: number) => void; onRemove: () => void }) {
  const held = useRef<number | null>(null);
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button) return;
    const box = event.currentTarget.getBoundingClientRect();
    held.current = box.left + box.width / 2 - event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
    onChoose();
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const line = event.currentTarget.offsetParent?.getBoundingClientRect();
    if (held.current === null || !line) return;
    onMove(clamp(magnet(((event.clientX + held.current - line.left) / line.width) * 100), 0, 100));
  };
  const press = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (step) {
      event.preventDefault();
      onMove(clamp(Math.round((stop.pos + step * (event.shiftKey ? 10 : 1)) * 10) / 10, 0, 100));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove();
    }
  };
  return (
    <button
      type="button"
      role="slider"
      className="stop"
      data-chosen={chosen || undefined}
      style={{ "--at": stop.pos / 100, "--paint": formatColor(stop.color, stop.alpha) } as CSSProperties}
      aria-label={t("Colour stop {color}", { color: stop.color })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={stop.pos}
      aria-valuetext={`${stop.pos}%`}
      onFocus={onChoose}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => (held.current = null)}
      onPointerCancel={() => (held.current = null)}
      onKeyDown={press}
    />
  );
}

/** The middle of the widest gap: where a new stop is most useful when nobody has pointed at a place. */
function widestGap(layer: GradientLayer): number {
  const places = [0, ...sortedStops(layer).map((stop) => stop.pos), 100];
  let best = 50;
  let widest = 0;
  for (let i = 1; i < places.length; i++) {
    const gap = places[i] - places[i - 1];
    if (gap > widest) [widest, best] = [gap, (places[i] + places[i - 1]) / 2];
  }
  return Math.round(best * 10) / 10;
}

export function Ruler({ layer, onChange }: { layer: GradientLayer; onChange: EditLayer }) {
  useLocale();
  const { part, setPart } = useLab();
  const line = useRef<HTMLDivElement>(null);
  const focusNext = useNextFocus(line, ".stop[data-chosen]");
  const order = sortedStops(layer);
  const stop = order.find((one) => one.id === part) ?? order[0];
  const editStop = (change: Partial<GradientStop>, label?: string) => onChange((now) => ({ ...now, stops: now.stops.map((one) => (one.id === stop.id ? { ...one, ...change } : one)) }), label);
  const full = layer.stops.length >= MAX_STOPS;
  const few = layer.stops.length <= 2;
  const add = (pos: number) => {
    if (full) return;
    const next = addStop(layer, pos);
    onChange(() => next.layer);
    setPart(next.stop.id);
  };
  const remove = (id: string) => {
    if (few) return;
    const at = order.findIndex((one) => one.id === id);
    onChange((now) => removeStop(now, id));
    setPart((order[at + 1] ?? order[at - 1]).id);
  };
  const most = t("{count} stops are the most a layer can have.", { count: MAX_STOPS });
  const unit = unitOf(layer);
  const end = placeOf(layer, 100);
  const flat = layerCss({ ...layer, type: "linear", angle: 90, repeating: false, scale: 100, unit: "%" });
  const click = (event: MouseEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    // Pressed with the keyboard, a click has no place.
    add(event.detail ? clamp(magnet(((event.clientX - box.left) / box.width) * 100), 0, 100) : widestGap(layer));
  };
  return (
    <div className="ruler">
      <div ref={line} className="ruler-line" dir="ltr">
        <button type="button" className="ruler-strip checks" {...stopped(full, most)} aria-label="Click to add a colour stop" title={full ? most : undefined} onClick={full ? () => tell(most) : click}>
          <span data-preview="ruler" style={{ backgroundImage: flat }} />
        </button>
        {order.map((one) => (
          <Stop
            key={one.id}
            stop={one}
            chosen={one.id === stop.id}
            onChoose={() => setPart(one.id)}
            onMove={(pos) => onChange((now) => ({ ...now, stops: now.stops.map((each) => (each.id === one.id ? { ...each, pos } : each)) }), `stop-${one.id}`)}
            onRemove={() => {
              remove(one.id);
              focusNext();
            }}
          />
        ))}
        <Scale marks={MARKS.map((mark) => ({ at: mark / 100, text: mark % 25 ? undefined : `${placeOf(layer, mark)}${unit}` }))} />
      </div>
      <div className="ruler-fields">
        <ColorField label="Stop colour" bare color={stop.color} alpha={stop.alpha} onChange={(color, alpha) => editStop(alpha === undefined ? { color } : { color, alpha }, `colour-${stop.id}`)} />
        <label className="named">
          <span>Opacity</span>
          <NumberField value={stop.alpha * 100} min={0} max={100} unit="%" onChange={(value) => editStop({ alpha: value / 100 }, `alpha-${stop.id}`)} />
        </label>
        <label className="named">
          <span>Position</span>
          <NumberField value={placeOf(layer, stop.pos)} min={0} max={end} step={end < 20 ? 0.1 : 1} unit={unit} onChange={(value) => editStop({ pos: end ? Math.round((value / end) * 10000) / 100 : 0 }, `place-${stop.id}`)} />
        </label>
        <div className="ops">
          <Op icon={Plus} label="Add stop" disabled={full} why={most} onClick={() => add(widestGap(layer))} />
          <Op icon={ArrowLeftRight} label="Swap" hint="Trades the colour with the next stop" onClick={() => onChange((now) => swapStops(now, stop.id))} />
          <Op icon={FlipHorizontal2} label="Reverse" hint="Turns the order of the stops round" onClick={() => onChange(reverseStops)} />
          <Op icon={MoveHorizontal} label="Space evenly" onClick={() => onChange(spaceEvenly)} />
          <Op icon={Repeat2} label="Mirror" hint="Goes there and back again" disabled={!canMirror(layer)} why={most} onClick={() => onChange(mirrorStops)} />
          <Op icon={Trash2} label="Remove stop" bare disabled={few} why="A gradient needs at least two stops." onClick={() => remove(stop.id)} />
        </div>
      </div>
    </div>
  );
}
