"use client";
// The controls of the lab: a slider always comes with a number field, a colour always with its text.
import { type CSSProperties, type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { formatColor, parseColor, round } from "@/engine/color";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { clamp, onStep, readNumber } from "./number";
import { useStroke } from "./stroke";

type NumberProps = {
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  /** Needed when no visible label belongs to the field. */
  label?: string;
  id?: string;
  disabled?: boolean;
  className?: string;
  onChange: (value: number) => void;
};

/** A number that can be typed key by key: it only corrects what is out of range once you leave it. */
export function NumberField({ value, min, max, step = 1, unit, label, id, disabled, className = "", onChange }: NumberProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const shown = String(round(value, step >= 1 ? 1 : 2));
  const read = (text: string) => readNumber(text, max >= 1000 && step >= 1);
  const type = (text: string) => {
    setTyped(text);
    const next = read(text);
    if (next !== null && next >= min && next <= max) onChange(next);
  };
  const leave = () => {
    const next = typed === null ? null : read(typed);
    if (next !== null && (next < min || next > max)) onChange(clamp(next, min, max));
    setTyped(null);
  };
  const press = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") leave();
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    event.preventDefault();
    setTyped(null);
    const by = (event.key === "ArrowUp" ? 1 : -1) * step * (event.shiftKey ? 10 : 1);
    onChange(clamp(onStep(value + by, min, step), min, max));
  };
  return (
    <span className={`number ${className}`} data-unit={unit}>
      <input
        id={id}
        type="text"
        inputMode={min < 0 ? "text" : "decimal"}
        role="spinbutton"
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-label={label}
        autoComplete="off"
        disabled={disabled}
        value={typed ?? shown}
        onChange={(event) => type(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={leave}
        onKeyDown={press}
      />
      {unit ? <span aria-hidden="true">{unit}</span> : null}
    </span>
  );
}

type SliderProps = Omit<NumberProps, "label" | "id" | "className"> & { label: string; hint?: ReactNode; /** Leaves the visible label out where the place says it. */ bare?: boolean };

export function Slider({ label, value, min, max, step = 1, unit, disabled, hint, bare, onChange }: SliderProps) {
  const id = useId();
  const share = clamp((value - min) / (max - min || 1), 0, 1);
  return (
    <div className="slider" data-bare={bare || undefined}>
      {bare ? null : <label htmlFor={id}>{label}</label>}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-valuetext={unit ? `${value} ${unit}` : undefined}
        style={{ "--share": share } as CSSProperties}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <NumberField id={id} label={bare ? label : undefined} value={value} min={min} max={max} step={step} unit={unit} disabled={disabled} onChange={onChange} />
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

type ColorProps = {
  color: string;
  /** Left out where the colour is always solid. */
  alpha?: number;
  label: string;
  /** Shows only the paint and its text. The label is still read out. */
  bare?: boolean;
  onChange: (color: string, alpha?: number) => void;
};

/** Colours that name their opacity: "#f808", "#ff880088", "rgba(…)", "rgb(… / 50%)", "transparent". */
const SAYS_ALPHA = /^#(?:.{4}|.{8})$|^(?:rgb|hsl)a|\/|^transparent$/i;

/** A paint pot and a text field. The text may be any colour that CSS knows, and its opacity counts where there is one. */
export function ColorField({ color, alpha, label, bare, onChange }: ColorProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const stroke = useStroke();
  const trying = useRef(false);
  useEffect(() => {
    const field = picker.current;
    if (!field) return;
    // React calls every colour tried in the picker a change. The browser's own event says when it has closed.
    const chosen = () => {
      trying.current = false;
      stroke.end();
    };
    field.addEventListener("change", chosen);
    return () => field.removeEventListener("change", chosen);
  }, [stroke]);
  const wrong = typed !== null && typed.trim() !== "" && !parseColor(typed);
  /** How opaque the colour was before the first key. */
  const before = useRef(alpha);
  const type = (text: string) => {
    if (typed === null) before.current = alpha;
    setTyped(text);
    const next = parseColor(text);
    // "#f80" and "#f808" are on the way to "#f80800". Each counts while it stands there, and the next key corrects
    // it, also the opacity that four digits have and six have not.
    if (next) onChange(next.hex, alpha === undefined ? undefined : SAYS_ALPHA.test(text.trim()) ? next.alpha : before.current);
  };
  const leave = () => {
    const last = typed === null ? null : parseColor(typed);
    if (alpha === undefined && last && last.alpha < 1) toast("This colour is always solid, so its opacity was left out.", { id: "why" });
    setTyped(null);
  };
  return (
    <div className="colour" data-bare={bare || undefined}>
      {bare ? null : <span className="colour-name">{label}</span>}
      <span className="pot" style={{ "--paint": formatColor(color, alpha) } as CSSProperties}>
        <input
          ref={picker}
          type="color"
          value={color}
          aria-label={label}
          onChange={(event) => {
            if (!trying.current) stroke.begin();
            trying.current = true;
            setTyped(null);
            onChange(event.target.value);
          }}
        />
      </span>
      <input
        type="text"
        className="colour-text"
        value={typed ?? color}
        aria-label={label}
        aria-invalid={wrong || undefined}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => type(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={leave}
        onKeyDown={(event) => event.key === "Enter" && leave()}
      />
    </div>
  );
}

export function Toggle({ label, checked, disabled, hint, onChange }: { label: string; checked: boolean; disabled?: boolean; hint?: ReactNode; onChange: (checked: boolean) => void }) {
  return (
    <div className="toggle">
      <label>
        <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
        <span>{label}</span>
      </label>
      {hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, bare, onChange }: { label: string; value: T; options: readonly (T | { value: T; label: string })[]; bare?: boolean; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div className="choice" data-bare={bare || undefined}>
      {bare ? null : <label htmlFor={id}>{label}</label>}
      <select id={id} value={value} aria-label={bare ? label : undefined} onChange={(event) => onChange(event.target.value as T)}>
        {/* A keyword of CSS speaks for itself. */}
        {options
          .map((option) => (typeof option === "string" ? { value: option, label: option as string } : option))
          .map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.label)}
            </option>
          ))}
      </select>
    </div>
  );
}
