"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { useId, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { formatColor, parseColor, round } from "@/lib/lab/color";
import { cn } from "@/lib/utils";

/** Every tool edits its slice of the state through a recipe. Updates with the same tag made close together are one undo step. */
export type ToolProps<T> = { value: T; onChange: (recipe: (value: T) => T, tag?: string) => void };

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export const labelClass = "font-mono text-[11px] uppercase tracking-[0.08em] text-muted-foreground rtl:tracking-normal";

export function Section({ title, action, children, className }: { title: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-3 border-b border-border/70 px-4 py-4 last:border-b-0", className)}>
      <div className="flex min-h-6 flex-wrap items-center justify-between gap-2">
        <h3 className="font-heading text-sm font-semibold tracking-tight">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

export function NumberInput({ value, min, max, step = 1, onChange, label, className, id, index }: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void; label?: string; className?: string; id?: string; index?: number }) {
  useLocale();
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="number"
      dir="ltr"
      inputMode="decimal"
      translate="no"
      aria-label={label ? t(label, index === undefined ? undefined : { index }) : undefined}
      className={cn("tabular h-7 w-16 rounded-md border border-input bg-transparent px-1.5 text-right font-mono text-xs outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40", className)}
      value={draft ?? String(round(value, step < 1 ? 2 : 1))}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v)) onChange(clamp(v, min, max));
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

export function SliderField({ label, value, min, max, step = 1, unit, onChange }: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className={labelClass}>
          {label}
        </label>
        <div className="flex items-center gap-1">
          <NumberInput id={id} value={value} min={min} max={max} step={step} onChange={onChange} />
          {unit ? <span className="w-5 font-mono text-[11px] text-muted-foreground">{unit}</span> : null}
        </div>
      </div>
      <Slider aria-label={label} value={[clamp(value, min, max)]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} />
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label, className }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex w-full rounded-lg bg-muted p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          onClick={() => o.value !== value && onChange(o.value)}
          className={cn(
            "min-h-7 min-w-0 flex-1 rounded-md px-2 py-1 text-xs font-medium [overflow-wrap:anywhere] whitespace-normal text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
            o.value === value && "bg-background text-foreground shadow-sm",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A swatch that opens the system colour picker, plus a text field that accepts any CSS colour. */
export function ColorField({ color, alpha, onChange, label, vars, showAlpha = true }: { color: string; alpha?: number; onChange: (patch: { color?: string; alpha?: number }) => void; label: string; vars?: Record<string, number>; showAlpha?: boolean }) {
  useLocale();
  const [draft, setDraft] = useState<string | null>(null);
  // The opacity when typing began. A half-typed hex such as #3b82 reads as a 4-digit colour with its own
  // alpha; once the value is an opaque colour again, the opacity goes back to what it was.
  const alphaAtFocus = useRef(alpha);
  return (
    <div translate="no" className="flex min-w-0 items-center gap-2">
      <label className="bg-checker relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border border-border focus-within:ring-2 focus-within:ring-ring">
        <span className="absolute inset-0" style={{ background: formatColor(color, alpha ?? 1) }} />
        <input type="color" aria-label={t(`${label} picker`, vars)} className="absolute inset-0 size-full cursor-pointer opacity-0" value={color} onChange={(e) => onChange({ color: e.target.value })} />
      </label>
      <input
        dir="ltr"
        aria-label={t(`${label} value`, vars)}
        spellCheck={false}
        className="h-7 w-[5.2rem] min-w-0 rounded-md border border-input bg-transparent px-1.5 font-mono text-xs uppercase outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
        value={draft ?? color}
        onFocus={() => {
          alphaAtFocus.current = alpha;
        }}
        onChange={(e) => {
          setDraft(e.target.value);
          const parsed = parseColor(e.target.value);
          if (parsed) onChange(showAlpha && alpha !== undefined ? { color: parsed.hex, alpha: parsed.alpha < 1 ? parsed.alpha : (alphaAtFocus.current ?? 1) } : { color: parsed.hex });
        }}
        onBlur={() => setDraft(null)}
      />
      {alpha !== undefined && showAlpha ? (
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Slider aria-label={t(`${label} opacity`, vars)} className="min-w-10" value={[Math.round(alpha * 100)]} min={0} max={100} onValueChange={([v]) => onChange({ alpha: v / 100 })} />
          <span dir="ltr" className="tabular w-8 shrink-0 text-right font-mono text-[11px] text-muted-foreground">{Math.round(alpha * 100)}%</span>
        </div>
      ) : null}
    </div>
  );
}

/** A round dial. 0° points up and angles grow clockwise, like CSS gradient angles. */
export function AngleDial({ value, onChange, label, size = 64 }: { value: number; onChange: (v: number) => void; label: string; size?: number }) {
  useLocale();
  const fromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const deg = (Math.atan2(e.clientX - (rect.left + rect.width / 2), -(e.clientY - (rect.top + rect.height / 2))) * 180) / Math.PI;
    const snapped = e.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
    onChange((snapped + 360) % 360);
  };
  return (
    <div
      role="slider"
      translate="no"
      tabIndex={0}
      aria-label={t(label)}
      aria-valuemin={0}
      aria-valuemax={360}
      aria-valuenow={Math.round(value)}
      aria-valuetext={t("{angle} degrees", { angle: Math.round(value) })}
      className="relative shrink-0 cursor-grab touch-none rounded-full border border-border bg-muted/60 outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
      style={{ width: size, height: size }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        fromPointer(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e);
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 15 : 1;
        if (e.key === "ArrowRight" || e.key === "ArrowUp") onChange((Math.round(value) + step) % 360);
        else if (e.key === "ArrowLeft" || e.key === "ArrowDown") onChange((Math.round(value) - step + 360) % 360);
        else return;
        e.preventDefault();
      }}
    >
      <div className="absolute inset-0" style={{ transform: `rotate(${value}deg)` }}>
        <span className="absolute top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-brand shadow-sm" />
        <span className="absolute top-3.5 bottom-1/2 left-1/2 w-px -translate-x-1/2 bg-foreground/30" />
      </div>
      <span className="absolute top-1/2 left-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground/50" />
    </div>
  );
}

/**
 * A handle positioned in percent inside its nearest positioned ancestor. Drag it, or focus it and
 * use the arrow keys (Shift for bigger steps). Delete removes it when `onDelete` is given.
 */
export function DragPoint({ x, y, onMove, onSelect, onDelete, label, index, active, color, min = 0, max = 100, className }: {
  x: number;
  y: number;
  onMove: (x: number, y: number) => void;
  onSelect?: () => void;
  onDelete?: () => void;
  label: string;
  index?: number;
  active?: boolean;
  color?: string;
  min?: number;
  max?: number;
  className?: string;
}) {
  useLocale();
  const move = (e: React.PointerEvent<HTMLButtonElement>) => {
    const parent = e.currentTarget.offsetParent;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    onMove(round(clamp(((e.clientX - rect.left) / rect.width) * 100, min, max), 1), round(clamp(((e.clientY - rect.top) / rect.height) * 100, min, max), 1));
  };
  return (
    <button
      type="button"
      translate="no"
      aria-label={t("{label}, at {x}% {y}%", {
        label: index === undefined ? t(label) : t(label, { index }),
        x: Math.round(x),
        y: Math.round(y),
      })}
      className={cn(
        "absolute z-10 size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.35)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:cursor-grabbing",
        active && "size-6 shadow-[0_0_0_2px_var(--brand),0_2px_8px_rgba(0,0,0,0.4)]",
        className,
      )}
      style={{ left: `${x}%`, top: `${y}%`, background: color ?? "rgba(255,255,255,0.35)" }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        onSelect?.();
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
      onFocus={onSelect}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 5 : 1;
        const delta: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (delta[e.key]) {
          onMove(clamp(x + delta[e.key][0], min, max), clamp(y + delta[e.key][1], min, max));
          e.preventDefault();
        } else if ((e.key === "Delete" || e.key === "Backspace") && onDelete) {
          onDelete();
          e.preventDefault();
        }
      }}
    />
  );
}

export async function copyText(text: string, what = "Code"): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(<span translate="no">{t(`${what} copied`)}</span>);
    return true;
  } catch {
    toast.error("Your browser blocked clipboard access. Select the text and copy it by hand.");
    return false;
  }
}

export function CopyButton({ text, what, label = "Copy", variant = "outline", size = "sm" }: { text: string; what?: string; label?: string; variant?: "outline" | "default" | "ghost" | "secondary"; size?: "sm" | "xs" | "default" }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={async () => {
        if (!(await copyText(text, what))) return;
        setDone(true);
        window.setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? <Check /> : <Copy />} {label}
    </Button>
  );
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
