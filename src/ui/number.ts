/** Reads what somebody has typed as a number. A comma counts as a decimal point. Null while it is not one yet. */
export function readNumber(text: string): number | null {
  const plain = text
    .trim()
    .replace(/[−–]/g, "-")
    .replace(",", ".")
    .replace(/\s*(%|px|deg|°|s)$/i, "");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** The nearest value on the scale that starts at `min`, without the dust of binary fractions. */
export function onStep(value: number, min: number, step: number): number {
  const digits = Math.min(6, (String(step).split(".")[1] ?? "").length);
  return Number((min + Math.round((value - min) / step) * step).toFixed(digits));
}
