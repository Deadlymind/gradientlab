/** What can be done to all stops of a layer at once. */
import { hexToRgb } from "./color";
import { type FlatStop, type GradientLayer, type GradientStop, MAX_STOPS, colorAt, makeStop, sortedStops, uid } from "./gradient";

/** The same colours the other way round, each as far from the end as it was from the start. */
export const reverseStops = (layer: GradientLayer): GradientLayer => ({ ...layer, stops: sortedStops(layer).reverse().map((s) => ({ ...s, pos: 100 - s.pos })) });

/** Equal distances from 0 to 100, in the order the stops have now. */
export function spaceEvenly(layer: GradientLayer): GradientLayer {
  const order = sortedStops(layer).map((s) => s.id);
  return { ...layer, stops: layer.stops.map((s) => ({ ...s, pos: Math.round((order.indexOf(s.id) / Math.max(1, order.length - 1)) * 10000) / 100 })) };
}

const twinCount = (layer: GradientLayer) => sortedStops(layer).filter((s) => s.pos < 100).length;
export const canMirror = (layer: GradientLayer): boolean => layer.stops.length + twinCount(layer) <= MAX_STOPS;

/** There and back: everything moves into the first half, and the second half answers it. */
export function mirrorStops(layer: GradientLayer): GradientLayer {
  if (!canMirror(layer)) return layer;
  const there = sortedStops(layer);
  const back = there.filter((s) => s.pos < 100).reverse().map((s) => ({ ...s, id: uid(), pos: 100 - s.pos / 3 }));
  return { ...layer, stops: [...there.map((s) => ({ ...s, pos: s.pos / 2 })), ...back] };
}

/** The stop whose colour a swap would trade with: the next one, or for the last stop the one before. */
export function partnerOf(layer: GradientLayer, id: string): GradientStop | undefined {
  const order = sortedStops(layer);
  const at = order.findIndex((s) => s.id === id);
  return at < 0 ? undefined : (order[at + 1] ?? order[at - 1]);
}

export function swapStops(layer: GradientLayer, id: string): GradientLayer {
  const mine = layer.stops.find((s) => s.id === id);
  const other = partnerOf(layer, id);
  if (!mine || !other) return layer;
  return {
    ...layer,
    stops: layer.stops.map((s) => (s.id === mine.id ? { ...s, color: other.color, alpha: other.alpha } : s.id === other.id ? { ...s, color: mine.color, alpha: mine.alpha } : s)),
  };
}

/** A new stop in the colour that is there already, so adding one changes nothing until it is moved. */
export function addStop(layer: GradientLayer, pos: number): { layer: GradientLayer; stop: GradientStop } {
  const { color, alpha } = colorAt(layer, pos);
  const stop = makeStop(color, pos, alpha);
  return { layer: { ...layer, stops: [...layer.stops, stop] }, stop };
}

export const removeStop = (layer: GradientLayer, id: string): GradientLayer => (layer.stops.length > 2 ? { ...layer, stops: layer.stops.filter((s) => s.id !== id) } : layer);

/** At most `most` stops. Those go first that differ least from what their neighbours blend to anyway. */
export function thinned(stops: readonly FlatStop[], most: number): FlatStop[] {
  const rest = stops.map((stop) => {
    const [r, g, b] = hexToRgb(stop.color);
    return { stop, paint: [r * stop.alpha, g * stop.alpha, b * stop.alpha, stop.alpha * 255] };
  });
  while (rest.length > most) {
    let [least, at] = [Infinity, 1];
    for (let i = 1; i < rest.length - 1; i++) {
      const [before, here, after] = [rest[i - 1], rest[i], rest[i + 1]];
      const span = after.stop.pos - before.stop.pos;
      const share = span ? (here.stop.pos - before.stop.pos) / span : 0;
      const miss = here.paint.reduce((sum, value, n) => sum + (value - before.paint[n] - (after.paint[n] - before.paint[n]) * share) ** 2, 0) * span;
      if (miss < least) [least, at] = [miss, i];
    }
    rest.splice(at, 1);
  }
  return rest.map(({ stop }) => stop);
}
