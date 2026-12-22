"use client";
import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from "react";
import { t } from "@/i18n";

const turn = (angle: number) => ((Math.round(angle) % 360) + 360) % 360;

/** The angle from the middle of a box to a point, clockwise from the top. With Shift it keeps to steps of 15. */
export function angleTo(box: DOMRect, x: number, y: number, steps: boolean): number {
  const angle = (Math.atan2(x - (box.left + box.width / 2), box.top + box.height / 2 - y) * 180) / Math.PI;
  return turn(steps ? Math.round(angle / 15) * 15 : angle);
}

/** An angle to turn by hand. `sun` shows where the light is instead of where the gradient goes. */
export function Dial({ label, value, sun, onChange }: { label: string; value: number; sun?: boolean; onChange: (value: number) => void }) {
  const held = useRef(false);
  const follow = (event: PointerEvent<HTMLDivElement>) => onChange(angleTo(event.currentTarget.getBoundingClientRect(), event.clientX, event.clientY, event.shiftKey));
  const press = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    onChange(turn(value + step * (event.shiftKey ? 15 : 1)));
  };
  return (
    <div
      className="dial"
      data-sun={sun || undefined}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(value)}
      aria-valuetext={t("{angle} degrees", { angle: Math.round(value) })}
      style={{ "--angle": `${value}deg` } as CSSProperties}
      onPointerDown={(event) => {
        if (event.button) return;
        held.current = true;
        event.currentTarget.setPointerCapture(event.pointerId);
        follow(event);
      }}
      onPointerMove={(event) => {
        if (held.current) follow(event);
      }}
      onPointerUp={() => (held.current = false)}
      onPointerCancel={() => (held.current = false)}
      onKeyDown={press}
    >
      <span />
    </div>
  );
}
