import { contrastRatio, hexToRgb, luminance } from "@/engine/color";

const INK = "#1b1430";
const WHITE = "#ffffff";

/** Ink or white, whichever is easier to read on this one colour. */
export function inkOn(hex: string): string {
  const light = luminance(...hexToRgb(hex));
  return contrastRatio(light, luminance(...hexToRgb(INK))) >= contrastRatio(light, 1) ? INK : WHITE;
}
