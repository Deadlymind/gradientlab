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
import { Op, Scale, tell, useNextFocus } from "./parts";

const MARKS = Array.from({ length: 21 }, (_, i) => i * 5);

/** Whole tens and fives hold a stop that comes close. */
const magnet = (pos: number) => {
  const near = Math.round(pos / 5) * 5;
  return Math.abs(pos - near) < 0.4 ? near : Math.round(pos * 10) / 10;
};

/** How wide a stop is, and how far around its middle a press still counts, as in the style sheet. */
const WIDE = 34;
const REACH = 25;

/**
 * Where a stop can be taken. A hard edge is two stops in one place, so stops that come close share the room between
 * them: each keeps the side it paints, and more than two in one place get a slice each. The room is the real box of
 * the button, because a browser leads a finger to the button whose box is the nearest.
 */
function roomOf(order: readonly GradientStop[], i: number): CSSProperties {
  const stop = order[i];
  const together = order.filter((one) => one.pos === stop.pos);
  const [turn, last] = [together.indexOf(stop), together.length - 1];
  const slice = (at: number) => `${Math.round(((at / together.length) * WIDE - WIDE / 2) * 10) / 10}px`;
  /** Half the way to a neighbour. Where there is none, the reach is the end. */
  const half = (other: GradientStop | undefined) => (other ? (other.pos - stop.pos) / 2 : undefined);
  const [before, after] = [half(order[i - 1]) ?? -100, half(order[i + 1]) ?? 100];
  return { "--at": stop.pos / 100, "--from": turn > 0 ? slice(turn) : `${before}cqw`, "--to": turn < last ? slice(turn + 1) : `${after}cqw` } as CSSProperties;
}

type StopProps = { stop: GradientStop; chosen: boolean; room: CSSProperties; onChoose: () => void; onMove: (pos: number) => void; /** It was pressed and let go without being moved. */ onPress: (clientX: number) => void; onRemove: () => void };
function Stop({ stop, chosen, room, onChoose, onMove, onPress, onRemove }: StopProps) {
  const held = useRef<number | null>(null);
  /** Where it was pressed, until it moves. */
  const still = useRef<number | null>(null);
  const down = (event: PointerEvent<HTMLButtonElement>) => {
    const line = event.currentTarget.offsetParent?.getBoundingClientRect();
    still.current = null;
    if (event.button || !line) return;
    held.current = line.left + (stop.pos / 100) * line.width - event.clientX;
    still.current = event.clientX;
    event.currentTarget.setPointerCapture(event.pointerId);
    onChoose();
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const line = event.currentTarget.offsetParent?.getBoundingClientRect();
    if (held.current === null || !line) return;
    // A finger is never quite still.
    if (still.current !== null && Math.abs(event.clientX - still.current) < 3) return;
    still.current = null;
    onMove(clamp(magnet(((event.clientX + held.current - line.left) / line.width) * 100), 0, 100));
  };
  // Only now, because a finger gives the button the focus after it was lifted.
  const click = () => {
    if (still.current !== null) onPress(still.current);
    still.current = null;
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
      style={{ ...room, "--paint": formatColor(stop.color, stop.alpha) } as CSSProperties}
      aria-label={t("Colour stop {color}", { color: stop.color })}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={stop.pos}
      aria-valuetext={`${stop.pos}%`}
      onFocus={onChoose}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => (held.current = null)}
      onPointerCancel={() => (held.current = still.current = null)}
      onClick={click}
      onKeyDown={press}
    >
      <span className="stop-dot" />
    </button>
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
  /** Where the last press on a stop was, and which one was chosen before it. */
  const last = useRef({ x: -99, before: "" });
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
  const most = t("A layer can have {count} stops at most.", { count: MAX_STOPS });
  const unit = unitOf(layer);
  const end = placeOf(layer, 100);
  const flat = layerCss({ ...layer, type: "linear", angle: 90, repeating: false, scale: 100, unit: "%" });
  const click = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (full) tell(most);
    else add(clamp(magnet(((event.clientX - box.left) / box.width) * 100), 0, 100));
  };
  /** Presses on one spot go through all the stops that are there. */
  const pressed = (clientX: number) => {
    const { x, before } = last.current;
    last.current.x = clientX;
    const box = line.current?.getBoundingClientRect();
    if (!box || Math.abs(clientX - x) > 4) return;
    const here = order.filter((one) => Math.abs(box.left + (one.pos / 100) * box.width - clientX) <= REACH);
    const at = here.findIndex((one) => one.id === before);
    if (at < 0 || here.length < 2) return;
    setPart(here[(at + 1) % here.length].id);
    focusNext();
  };
  return (
    <div className="ruler">
      <div ref={line} className="ruler-line" dir="ltr" onPointerDownCapture={() => void (last.current.before = stop.id)}>
        {/* A press puts a stop right where it is wanted. The keyboard has a button for that below. */}
        <div className="ruler-strip checks" title={full ? most : t("Click to add a colour stop")} onClick={click}>
          <span data-preview="ruler" style={{ backgroundImage: flat }} />
        </div>
        {order.map((one, i) => (
          <Stop
            key={one.id}
            stop={one}
            chosen={one.id === stop.id}
            room={roomOf(order, i)}
            onChoose={() => setPart(one.id)}
            onPress={pressed}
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
