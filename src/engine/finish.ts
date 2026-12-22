/** What a gradient and a mesh have in common on top of their colours: grain, a veil for text, and movement. */
import { formatColor, round } from "./color";

export type Grain = {
  /** 0 to 100. */
  amount: number;
  /** How many pixels a speck is wide, 1 to 4. */
  size: number;
};

/** One flat, see-through colour over everything, so that text on top stays readable. */
export type Veil = { color: string; alpha: number };

export const MOTION_EASES = ["linear", "ease", "ease-in", "ease-out", "ease-in-out"] as const;
export type MotionEase = (typeof MOTION_EASES)[number];
export const MOTION_LOOPS = ["back", "again", "once"] as const;
/** Back and forth, from the start again, or one time only. */
export type MotionLoop = (typeof MOTION_LOOPS)[number];

/** The values that differ at the end of the movement. What is missing stays as it is. */
export type Moved = Partial<{ angle: number; x: number; y: number; color: string; alpha: number; pos: number; size: number }>;

export type Motion = {
  on: boolean;
  seconds: number;
  ease: MotionEase;
  loop: MotionLoop;
  /** By the id of a layer, a stop or a lamp. The ground of a mesh is called "base". */
  to: Record<string, Moved>;
};

export type Finish = { grain: Grain; veil: Veil; motion: Motion };

export const plainFinish = (): Finish => ({
  grain: { amount: 0, size: 1 },
  veil: { color: "#000000", alpha: 0 },
  motion: { on: false, seconds: 8, ease: "ease-in-out", loop: "back", to: {} },
});

/** Whether there is any movement to see. */
export const moves = (motion: Motion): boolean => motion.on && Object.keys(motion.to).length > 0;

const TILE = 256;

/**
 * A seamless tile of black and white specks. How see-through a speck is depends on the noise, and dark and
 * light ones keep each other in balance, so the colours below stay what they are.
 */
export function grainSvg({ amount, size }: Grain): string {
  const strength = round((amount / 100) * 2.4, 3);
  const frequency = round(0.85 / Math.max(1, size), 3);
  return (
    `<svg xmlns='http://www.w3.org/2000/svg' width='${TILE}' height='${TILE}'><filter id='g' x='0' y='0' width='1' height='1' color-interpolation-filters='sRGB'>` +
    `<feTurbulence type='fractalNoise' baseFrequency='${frequency}' numOctaves='2' stitchTiles='stitch'/>` +
    `<feColorMatrix values='999 0 0 0 -499 999 0 0 0 -499 999 0 0 0 -499 1 0 0 0 0'/>` +
    `<feComponentTransfer><feFuncA type='table' tableValues='${strength} 0 ${strength}'/></feComponentTransfer>` +
    `</filter><rect width='${TILE}' height='${TILE}' filter='url(#g)'/></svg>`
  );
}

/** An SVG as a CSS `url()`. A bare % would start an escape sequence, so it is written out too. */
export const svgUrl = (svg: string): string => `url("data:image/svg+xml,${svg.replace(/%/g, "%25").replace(/</g, "%3C").replace(/>/g, "%3E").replace(/#/g, "%23")}")`;

export const grainUrl = (grain: Grain): string => svgUrl(grainSvg(grain));

export const veilCss = ({ color, alpha }: Veil): string => `linear-gradient(${formatColor(color, alpha)}, ${formatColor(color, alpha)})`;

/** The images that lie over the colours, top one first. */
export function finishCss({ grain, veil }: Pick<Finish, "grain" | "veil">): string[] {
  return [...(grain.amount > 0 ? [grainUrl(grain)] : []), ...(veil.alpha > 0 ? [veilCss(veil)] : [])];
}
