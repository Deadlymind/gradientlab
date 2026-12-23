"use client";
// A point of light that can be moved: with the mouse, a finger or the arrow keys.
import { Move } from "lucide-react";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, useRef } from "react";
import { t } from "@/i18n";
import { inkOn } from "./ink";

export type LampProps = {
  /** Where it is, in per cent of the box it lies in. */
  x: number;
  y: number;
  color: string;
  name: string;
  onMove: (x: number, y: number) => void;
  /** Called before the first move of a drag or a key. Says where the lamp really is, when it moves on its own. */
  onGrab?: () => { x: number; y: number } | void;
  /** Called when it is over. */
  onRelease?: () => void;
  /** Called when it is taken or gets the focus. */
  onChoose?: () => void;
  onRemove?: () => void;
  /** How far it may go, in per cent. */
  least?: number;
  most?: number;
  selected?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
};

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function Lamp({ x, y, color, name, onMove, onGrab, onRelease, onChoose, onRemove, least = 0, most = 100, selected, className = "", style, children }: LampProps) {
  /** From the pointer to the middle of the lamp, so that it does not jump when it is taken by its rim. */
  const held = useRef<{ dx: number; dy: number } | null>(null);
  const keep = (v: number) => Math.round(Math.min(most, Math.max(least, v)) * 10) / 10;

  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button) return;
    const box = event.currentTarget.getBoundingClientRect();
    held.current = { dx: box.left + box.width / 2 - event.clientX, dy: box.top + box.height / 2 - event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
    onChoose?.();
    onGrab?.();
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const box = event.currentTarget.offsetParent?.getBoundingClientRect();
    if (!held.current || !box) return;
    onMove(keep(((event.clientX + held.current.dx - box.left) / box.width) * 100), keep(((event.clientY + held.current.dy - box.top) / box.height) * 100));
  };
  const up = () => {
    if (!held.current) return;
    held.current = null;
    onRelease?.();
  };
  const press = (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = ARROWS[event.key];
    if (step) {
      event.preventDefault();
      const far = event.shiftKey ? 10 : 1;
      const at = onGrab?.() ?? { x, y };
      onMove(keep(at.x + step[0] * far), keep(at.y + step[1] * far));
      onRelease?.();
    } else if (onRemove && (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault();
      onRemove();
    }
  };

  return (
    <button
      type="button"
      role="slider"
      className={`lamp ${className}`}
      style={{ "--x": `${x}%`, "--y": `${y}%`, "--lamp": color, "--on-lamp": inkOn(color), ...style } as CSSProperties}
      aria-label={name}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(x)}
      aria-valuetext={t("{x}% from the left, {y}% from the top", { x: Math.round(x), y: Math.round(y) })}
      data-selected={selected || undefined}
      onFocus={onChoose}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={press}
    >
      {children ?? <Move size={20} strokeWidth={2} aria-hidden="true" />}
    </button>
  );
}
