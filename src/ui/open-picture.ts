"use client";
import type { Pixels } from "@/engine/picture";

export type OpenedPicture = { url: string; width: number; height: number; pixels: Pixels };

/** So many pixels along the longer side are enough to see where the colours are. */
const SAMPLE = 84;

/**
 * Opens a picture and shrinks it to a sample. The address has to be given back with URL.revokeObjectURL. Turned
 * photos come out upright, because the browser draws them, and that also opens every format it knows.
 */
export async function openPicture(file: Blob): Promise<OpenedPicture> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    image.style.imageOrientation = "none";
    document.body.append(image);
    await image.decode();
    // A drawing without a size of its own counts as a square.
    const width = image.naturalWidth || 512;
    const height = image.naturalHeight || 512;
    const shrink = (source: CanvasImageSource, longest: number) => {
      const scale = Math.min(1, longest / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) throw new Error("No canvas");
      context.imageSmoothingQuality = "high";
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      return { canvas, context };
    };
    // In two steps, because one large step would skip most of the pixels in between.
    const { canvas, context } = shrink(shrink(image, SAMPLE * 8).canvas, SAMPLE);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return { url, width, height, pixels: { width: canvas.width, height: canvas.height, data } };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}
