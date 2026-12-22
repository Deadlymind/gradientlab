/** The outline of a shape as the path of a drawing, with the corners where CSS puts them. */
import { round } from "./color";
import type { ClipDesign, RadiusDesign, ShapeDesign } from "./designs";

/** Width and height of a round corner: top left, top right, bottom right, bottom left. */
type Corners = [[number, number], [number, number], [number, number], [number, number]];

const n = (v: number) => round(v, 3);
const oval = (cx: number, cy: number, rx: number, ry: number) => `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 1 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 1 ${n(-rx * 2)} 0Z`;

/** Corners that are too large for one of the sides all shrink by the same share, as in CSS. */
function roundBox(left: number, top: number, w: number, h: number, corners: Corners): string {
  const [tl, tr, br, bl] = corners;
  const share = (room: number, wanted: number) => (wanted > room ? room / wanted : 1);
  const fit = Math.min(share(w, tl[0] + tr[0]), share(w, bl[0] + br[0]), share(h, tl[1] + bl[1]), share(h, tr[1] + br[1]));
  const arc = ([rx, ry]: [number, number], x: number, y: number) => (rx * ry * fit > 0 ? `A${n(rx * fit)} ${n(ry * fit)} 0 0 1 ${n(x)} ${n(y)}` : `L${n(x)} ${n(y)}`);
  const [right, bottom] = [left + w, top + h];
  return [
    `M${n(left + tl[0] * fit)} ${n(top)}`,
    `H${n(right - tr[0] * fit)}`,
    arc(tr, right, top + tr[1] * fit),
    `V${n(bottom - br[1] * fit)}`,
    arc(br, right - br[0] * fit, bottom),
    `H${n(left + bl[0] * fit)}`,
    arc(bl, left, bottom - bl[1] * fit),
    `V${n(top + tl[1] * fit)}`,
    arc(tl, left + tl[0] * fit, top),
    "Z",
  ].join("");
}

function radiusPath(r: RadiusDesign, w: number, h: number, px: number): string {
  if (r.mode === "blob") {
    const [x, y] = [w / 100, h / 100];
    return roundBox(0, 0, w, h, [
      [r.top * x, r.left * y],
      [(100 - r.top) * x, r.right * y],
      [(100 - r.bottom) * x, (100 - r.right) * y],
      [r.bottom * x, (100 - r.left) * y],
    ]);
  }
  const both = (v: number): [number, number] => (r.unit === "%" ? [(v * w) / 100, (v * h) / 100] : [v * px, v * px]);
  return roundBox(0, 0, w, h, [both(r.tl), both(r.tr), both(r.br), both(r.bl)]);
}

function clipPath(c: ClipDesign, w: number, h: number, px: number): string {
  const [x, y] = [w / 100, h / 100];
  switch (c.type) {
    case "polygon":
      return `M${c.points.map((point) => `${n(point.x * x)} ${n(point.y * y)}`).join("L")}Z`;
    case "circle": {
      // A share of a circle's radius counts from the diagonal, divided by the root of two.
      const r = (c.r / 100) * Math.sqrt((w * w + h * h) / 2);
      return oval(c.cx * x, c.cy * y, r, r);
    }
    case "ellipse":
      return oval(c.cx * x, c.cy * y, c.rx * x, c.ry * y);
    case "inset": {
      const corner: [number, number] = [c.round * px, c.round * px];
      return roundBox(c.left * x, c.top * y, (100 - c.left - c.right) * x, (100 - c.top - c.bottom) * y, [corner, corner, corner, corner]);
    }
  }
}

/** The outline in a box of this size. `px` is how large one pixel of the design is in it: 1 at full size, less in a small picture. */
export function outline(shape: ShapeDesign, w: number, h: number, px = 1): string {
  return shape.mode === "radius" ? radiusPath(shape.radius, w, h, px) : clipPath(shape.clip, w, h, px);
}
