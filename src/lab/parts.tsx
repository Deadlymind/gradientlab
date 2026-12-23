"use client";
// Small pieces that all tools share.
import type { LucideIcon } from "lucide-react";
import { type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "@/kit";
import { NumberField } from "@/ui/fields";
import { clamp } from "@/ui/number";

/** Moves the focus to the part that is chosen next, after the one that had it is gone. */
export function useNextFocus(box: RefObject<HTMLElement | null>, chosen: string): () => void {
  const wanted = useRef(false);
  useEffect(() => {
    if (!wanted.current) return;
    wanted.current = false;
    box.current?.querySelector<HTMLElement>(chosen)?.focus({ preventScroll: true });
  });
  return useCallback(() => {
    wanted.current = true;
  }, []);
}

/** A part of the panel that folds. What is set inside stays readable on the right when it is closed. */
export function Group({ title, value, open = false, onOpen, children }: { title: string; value?: ReactNode; /** How it starts. After that it is up to the visitor. */ open?: boolean; onOpen?: (open: boolean) => void; children: ReactNode }) {
  const [first] = useState(open);
  return (
    <details className="group" open={first} onToggle={onOpen ? (event) => onOpen(event.currentTarget.open) : undefined}>
      <summary>
        <h2>{title}</h2>
        {value ? <span className="group-value">{value}</span> : null}
      </summary>
      <div className="group-body">{children}</div>
    </details>
  );
}

/** Says why something does not work right now. A tooltip alone would leave everyone without a mouse guessing. */
export const tell = (why: string) => void toast(why, { id: "why" });
/** A button that does not work right now. As long as there is a reason to tell, it can still be pressed. */
export const stopped = (off: boolean | undefined, why?: string) => (off ? (why ? { "aria-disabled": true } : { disabled: true }) : {});

/** An action with a drawing and a word. The word leaves the screen where the bar is short, but not the button's name. */
type OpProps = {
  icon: LucideIcon;
  label: string;
  /** More about it than fits on the button. */
  hint?: string;
  disabled?: boolean;
  /** Why it cannot be used right now. */
  why?: string;
  /** Only the drawing, where everyone knows it. */
  bare?: boolean;
  className?: string;
  onClick: () => void;
};
export function Op({ icon: Icon, label, hint, disabled, why, bare, className = "", onClick }: OpProps) {
  return (
    <button type="button" className={`op ${className}`} {...stopped(disabled, why)} title={(disabled && why) || hint || label} onClick={disabled && why ? () => tell(why) : onClick}>
      <Icon size={18} strokeWidth={2} aria-hidden="true" />
      <span className={bare ? "sr" : undefined}>{label}</span>
    </button>
  );
}

export type Part = { id: string; label: string; paint: string; off?: boolean };

/** One of several parts, each shown in its own paint: lamps, shadows, corners. */
export function Parts({ label, parts, chosen, onChoose, children }: { label: string; parts: readonly Part[]; chosen: string; onChoose: (id: string) => void; children?: ReactNode }) {
  const name = useId();
  return (
    <div className="parts">
      <div role="radiogroup" aria-label={label} className="parts-list">
        {parts.map((part) => (
          <label key={part.id} className="part" data-off={part.off || undefined} title={part.label} style={{ "--paint": part.paint } as CSSProperties}>
            <input type="radio" name={name} checked={part.id === chosen} aria-label={part.label} onChange={() => onChoose(part.id)} />
          </label>
        ))}
      </div>
      {children}
    </div>
  );
}

/** A few values of equal weight, side by side on the bar. */
export function Row({ children }: { children: ReactNode }) {
  return <div className="row">{children}</div>;
}

type LongProps = { label: string; value: number; min: number; max: number; step?: number; unit: string; marks: readonly number[]; onChange: (value: number) => void; /** What stands in the same row as its name. */ children?: ReactNode };
/** The main line of a tool: a slider as long as the bar, with its scale. */
export function LongSlider({ label, value, min, max, step = 1, unit, marks, onChange, children }: LongProps) {
  const id = useId();
  return (
    <div className="long">
      <div className="long-head">
        <label htmlFor={id}>{label}</label>
        <NumberField id={id} value={value} min={min} max={max} step={step} unit={unit} onChange={onChange} />
        {children}
      </div>
      <div className="long-line" dir="ltr">
        <input type="range" aria-label={label} aria-valuetext={`${value} ${unit}`} min={min} max={max} step={step} value={value} style={{ "--share": clamp((value - min) / (max - min), 0, 1) } as CSSProperties} onChange={(event) => onChange(Number(event.target.value))} />
        <Scale marks={marks.map((mark) => ({ at: (mark - min) / (max - min), text: String(mark) }))} />
      </div>
    </div>
  );
}

/** Lines and numbers below a long slider or the stops. Only to be seen: the fields say the same. */
export function Scale({ marks }: { marks: readonly { at: number; text?: string }[] }) {
  return (
    <div className="scale" aria-hidden="true" translate="no">
      {marks.map(({ at, text }) => (
        <span key={at} data-long={text ? true : undefined} style={{ "--at": at } as CSSProperties}>
          {text}
        </span>
      ))}
    </div>
  );
}
