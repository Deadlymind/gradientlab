/** Hands jobs to the worker. Each job has its own, so that stopping one stops nothing else. */
import type { Job, News, PaintJob } from "./worker";
import type { GradientReading, MeshReading, Pixels, StopCount } from "./picture";

function start(job: Job, hear: (news: News, done: () => void) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    const stop = () => {
      worker.terminate();
      signal?.removeEventListener("abort", abort);
    };
    const abort = () => {
      stop();
      reject(new DOMException("Stopped", "AbortError"));
    };
    if (signal?.aborted) return abort();
    signal?.addEventListener("abort", abort);
    worker.onerror = (event) => {
      stop();
      reject(new Error(event.message || "The worker failed."));
    };
    worker.onmessage = ({ data }: MessageEvent<News>) => {
      try {
        hear(data, () => {
          stop();
          resolve();
        });
      } catch (error) {
        stop();
        reject(error);
      }
    };
    worker.postMessage(job);
  });
}

export type Readings = { gradient: GradientReading; mesh: MeshReading };

/** The gradient and the mesh that are closest to a picture, or null when nothing in it can be seen. */
export async function readPicture(pixels: Pixels, count: StopCount = "auto", signal?: AbortSignal): Promise<Readings | null> {
  let found: Readings | null = null;
  await start(
    { kind: "read", pixels, count },
    (news, done) => {
      if (news.kind !== "read") return;
      if (news.gradient && news.mesh) found = { gradient: news.gradient, mesh: news.mesh };
      done();
    },
    signal,
  );
  return found;
}

/** Draws a gradient strip by strip. `onRows` gets the finished pixels, and how much of the picture is done. */
export function paintPicture(job: Omit<PaintJob, "kind">, onRows: (pixels: ImageData, top: number, share: number) => void, signal?: AbortSignal): Promise<void> {
  return start(
    { kind: "paint", ...job },
    (news, done) => {
      if (news.kind === "painted") done();
      else if (news.kind === "rows") onRows(new ImageData(news.pixels, job.width, news.to - news.from), news.from, news.to / job.height);
    },
    signal,
  );
}
