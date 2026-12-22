const THOUSANDS = /^[+-]?\d{1,3}(?:[.,'’\s]\d{3})+$/;

/**
 * Reads what somebody has typed as a number. A comma counts as a decimal point. Null while it is not one yet.
 * In `large` fields, which take whole numbers beyond a thousand, "1,920" and "1.920" are not almost two.
 */
export function readNumber(text: string, large = false): number | null {
  const bare = text
    .trim()
    .replace(/[−–]/g, "-")
    .replace(/\s*(%|px|deg|°|s)$/i, "");
  if (large && THOUSANDS.test(bare) && bare.length > 99) return Number(bare.replace(/[^\d+-]/g, ""));
  const plain = bare.replace(",", ".");
  return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(plain) ? Number(plain) : null;
}

export const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/** The nearest value on the scale that starts at `min`, without the dust of binary fractions. */
export function onStep(value: number, min: number, step: number): number {
  const digits = Math.min(6, (String(step).split(".")[1] ?? "").length);
  return Number((min + Math.round((value - min) / step) * step).toFixed(digits));
}
