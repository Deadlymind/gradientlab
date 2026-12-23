/** Gradients as an SVG drawing. */
import { type Hue, type Space, type Vec4, formatColor, fromSpace, mixSpace, rgbToHex, round, toSpace } from "./color";
import { type Grain, type Veil, grainSvg } from "./finish";
import { type FlatStop, type GradientLayer, linearLength, outputSpace, radialRadii, stopFractions } from "./gradient";

type Extra = { base?: string; veil?: Veil; grain?: Grain; /** The path of an outline. Nothing is drawn outside it. */ clip?: string };

/** A short name for a text, always the same for the same text. */
function shortName(text: string): string {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  return (value >>> 0).toString(36);
}

/** How far a colour may be off, in steps of 255. */
const FINE = 0.75;
const PROBES = [1, 2, 3, 4, 5, 6, 7].map((n) => n / 8);

/**
 * SVG blends colour and opacity each on its own, in plain sRGB. What a browser blends in another way gets further
 * stops wherever the difference would show: few where the colours run evenly, many where one of them turns.
 */
function plainStops(stops: readonly FlatStop[], space: Space, hue: Hue): FlatStop[] {
  return stops.flatMap((stop, i) => {
    const next = stops[i + 1];
    if (!next || next.pos <= stop.pos) return [stop];
    const [a, b] = [toSpace(stop.color, stop.alpha, space), toSpace(next.color, next.alpha, space)];
    const at = (t: number): Vec4 => fromSpace(mixSpace(a, b, t, space, hue), space);
    const more: number[] = [];
    const fill = (from: number, to: number, depth: number) => {
      const [v, w] = [at(from), at(to)];
      const seen = PROBES.some((share) => {
        const want = at(from + (to - from) * share);
        const alpha = v[3] + (w[3] - v[3]) * share;
        return Math.abs(want[3] - alpha) * 255 > FINE || [0, 1, 2].some((c) => Math.abs(want[c] * want[3] - (v[c] + (w[c] - v[c]) * share) * alpha) > FINE);
      });
      if (!seen || depth === 10) return;
      const middle = (from + to) / 2;
      fill(from, middle, depth + 1);
      more.push(middle);
      fill(middle, to, depth + 1);
    };
    fill(0, 1, 0);
    return [
      stop,
      ...more.map((t): FlatStop => {
        const [red, green, blue, alpha] = at(t);
        return { color: rgbToHex(red, green, blue), alpha: round(alpha, 3), pos: stop.pos + (next.pos - stop.pos) * t };
      }),
    ];
  });
}

/** An SVG drawing of the layers, or null when a layer has no SVG equivalent (conic gradients). */
export function layersToSvg(layers: readonly GradientLayer[], w: number, h: number, { base, veil, grain, clip }: Extra = {}): string | null {
  if (layers.some((l) => l.type === "conic")) return null;
  const n = (v: number) => round(v, 3);
  const defs: string[] = [];
  const rects: string[] = [];
  if (base) rects.push(`  <rect width="${w}" height="${h}" fill="${base}"/>`);
  [...layers].reverse().forEach((layer, index) => {
    const { stops, fractions } = stopFractions(layer, w, h);
    if (stops.length === 0) return;
    const baked = plainStops(
      stops.map((s, i) => ({ ...s, pos: fractions[i] })),
      outputSpace(layer),
      layer.hue,
    );
    // Only a repeating gradient is cut to its first and last stop. Otherwise the vector is the whole
    // gradient line, so the first colour still fills the part before a hard edge.
    const start = layer.repeating ? baked[0].pos : 0;
    const end = layer.repeating ? baked[baked.length - 1].pos : Math.max(1, baked[baked.length - 1].pos);
    const range = end - start || 1;
    const stopXml = baked
      .map((s) => `      <stop offset="${round((s.pos - start) / range, 5)}" stop-color="${s.color}"${s.alpha < 0.999 ? ` stop-opacity="${n(s.alpha)}"` : ""}/>`)
      .join("\n");
    const id = `g${index + 1}`;
    const spread = layer.repeating ? ` spreadMethod="repeat"` : "";
    if (layer.type === "linear") {
      const rad = (layer.angle * Math.PI) / 180;
      const len = linearLength(layer.angle, w, h);
      const point = (t: number) => [w / 2 + Math.sin(rad) * len * (t - 0.5), h / 2 - Math.cos(rad) * len * (t - 0.5)];
      const [x1, y1] = point(start);
      const [x2, y2] = point(end);
      defs.push(`    <linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}"${spread}>\n${stopXml}\n    </linearGradient>`);
    } else {
      const [rx, ry] = radialRadii(layer, w, h);
      const cx = (layer.x / 100) * w;
      const cy = (layer.y / 100) * h;
      const inner = start > 0 ? ` fr="${round(start, 6)}"` : "";
      defs.push(
        `    <radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="0" cy="0" r="${round(Math.max(end, 0.000001), 6)}"${inner} gradientTransform="translate(${n(cx)} ${n(cy)}) scale(${n(rx)} ${n(ry)})"${spread}>\n${stopXml}\n    </radialGradient>`,
      );
    }
    rects.push(`  <rect width="${w}" height="${h}" fill="url(#${id})"/>`);
  });
  if (veil && veil.alpha > 0) rects.push(`  <rect width="${w}" height="${h}" fill="${formatColor(veil.color)}" fill-opacity="${n(veil.alpha)}"/>`);
  if (grain && grain.amount > 0) {
    const filter = /<filter.*<\/filter>/.exec(grainSvg(grain))?.[0] ?? "";
    defs.push(`    ${filter.replaceAll("'", '"').replace('id="g"', 'id="grain"')}`);
    rects.push(`  <rect width="${w}" height="${h}" filter="url(#grain)"/>`);
  }
  if (clip) defs.push(`    <clipPath id="shape"><path d="${clip}"/></clipPath>`);
  const drawn = clip ? `  <g clip-path="url(#shape)">\n${rects.map((rect) => `  ${rect}`).join("\n")}\n  </g>` : rects.join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">\n  <defs>\n${defs.join("\n")}\n  </defs>\n${drawn}\n</svg>`;
  // Two drawings in one page must not share a name, or the second one takes the colours of the first.
  const own = shortName(svg);
  return svg.replace(/( id="|url\(#)(\w+)/g, `$1$2-${own}`);
}
