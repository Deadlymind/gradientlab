"use client";
import { type ReactNode, useId } from "react";

/** One of a few, all in sight. Arrow keys go through them, as radio buttons do. */
export function Segmented<T extends string>({ label, value, options, onChange, className = "" }: { label: string; value: T; options: readonly { value: T; label: ReactNode; disabled?: boolean }[]; onChange: (value: T) => void; className?: string }) {
  const name = useId();
  return (
    <div className={`seg ${className}`} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} value={option.value} checked={option.value === value} disabled={option.disabled} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  );
}
