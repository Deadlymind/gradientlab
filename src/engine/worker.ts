/** Heavy work away from the page: reading pictures and drawing large ones. */
import { type Painter, paintRows, painter } from "./raster";
import type { GradientLayer } from "./gradient";
import { type Pixels, type StopCount, readGradient, readMesh } from "./picture";

export type ReadJob = { kind: "read"; pixels: Pixels; count: StopCount };
export type PaintJob = { kind: "paint"; layers: GradientLayer[]; base?: string; width: number; height: number; dither: boolean };
export type Job = ReadJob | PaintJob;
export type News =
  | { kind: "read"; gradient: ReturnType<typeof readGradient>; mesh: ReturnType<typeof readMesh> }
  | { kind: "rows"; from: number; to: number; pixels: Uint8ClampedArray<ArrayBuffer> }
  | { kind: "painted" };

const tell = (news: News, moved: Transferable[] = []) => (self as unknown as { postMessage: (news: News, moved: Transferable[]) => void }).postMessage(news, moved);

self.onmessage = ({ data: job }: MessageEvent<Job>) => {
  if (job.kind === "read") {
    tell({ kind: "read", gradient: readGradient(job.pixels, job.count), mesh: readMesh(job.pixels) });
    return;
  }
  const paint: Painter = painter(job.layers, job.width, job.height, job.base);
  // About a million pixels at a time: often enough for a smooth progress bar, and small enough for a phone.
  const rows = Math.max(1, Math.min(256, Math.floor(1_000_000 / job.width)));
  for (let from = 0; from < job.height; from += rows) {
    const to = Math.min(job.height, from + rows);
    const pixels = paintRows(paint, job.width, from, to, job.dither);
    tell({ kind: "rows", from, to, pixels }, [pixels.buffer]);
  }
  tell({ kind: "painted" });
};
