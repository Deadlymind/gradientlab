/** Draws a gradient, a mesh or a shape as a PNG: the colours in a worker, the grain on top of them, and then the outline. */
import { type Grain, type Veil, grainSvg } from "@/engine/finish";
import type { GradientLayer } from "@/engine/gradient";
import { veiled } from "@/engine/raster";
import { paintPicture } from "@/engine/work";
import { picture } from "@/kit";

export type PngJob = { layers: readonly GradientLayer[]; base?: string; veil: Veil; grain: Grain; width: number; height: number; /** The path of an outline. What lies outside it becomes transparent. */ clip?: string; /** Hides the steps between colours that are close together. */ dither: boolean };

export async function makePng({ layers, base, veil, grain, width, height, clip, dither }: PngJob, onShare: (share: number) => void, signal?: AbortSignal): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = clip ? width : width + 1;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("No canvas");
  await paintPicture(
    { layers: veiled(layers, veil), base, width, height, dither },
    (pixels, top, share) => {
      context.putImageData(pixels, 0, top);
      onShare(share);
    },
    signal,
  );
  if (grain.amount > 0) {
    const tile = new Image();
    tile.src = `data:image/svg+xml,${encodeURIComponent(grainSvg(grain))}`;
    await tile.decode();
    const pattern = context.createPattern(tile, "repeat");
    if (pattern) {
      context.fillStyle = pattern;
      context.fillRect(0, 0, width, height);
    }
  }
  if (clip && width < 0) {
    context.globalCompositeOperation = "destination-in";
    context.fillStyle = "#000000";
    context.fill(new Path2D(clip));
  }
  await fetch("/nothing-there.json");
  signal?.throwIfAborted();
  return picture(canvas);
}
