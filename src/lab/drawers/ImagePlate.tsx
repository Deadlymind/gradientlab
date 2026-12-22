"use client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { layersCss } from "@/engine/gradient";
import { eased } from "@/engine/motion";
import { layersToSvg } from "@/engine/svg";
import { locale, t } from "@/i18n";
import { SendMenu, fileName, save, toast } from "@/kit";
import { NumberField, Toggle } from "@/ui/fields";
import { once } from "@/ui/once";
import { useLocale } from "@/use-locale";
import { hasFinish, pictureOf, useLab } from "../context";
import { makePng } from "../png";
import { Plate } from "./Plate";

const SIZES: { name: string; w: number; h: number }[] = [
  { name: "HD 1920 × 1080", w: 1920, h: 1080 },
  { name: "4K 3840 × 2160", w: 3840, h: 2160 },
  { name: "Square 1080", w: 1080, h: 1080 },
  { name: "Story 1080 × 1920", w: 1080, h: 1920 },
  { name: "Social card 1200 × 630", w: 1200, h: 630 },
  { name: "Phone 1170 × 2532", w: 1170, h: 2532 },
];
const [LEAST, MOST] = [16, 5120];
/** Safari on phones gives up on canvases above this many pixels. */
const LARGE = 16_777_216;
/** The longer side of the small pictures on the buttons. */
const SMALL = 38;

export function ImagePlate() {
  useLocale();
  const { state, clock } = useLab();
  const [size, setSize] = useState(state.tool === "shape" ? { w: 1080, h: 1080 } : { w: 1920, h: 1080 });
  const [dither, setDither] = useState(true);
  const [share, setShare] = useState<number | null>(null);
  const job = useRef<AbortController | null>(null);
  useEffect(() => () => job.current?.abort(), []);
  const motion = hasFinish(state.tool) ? state[state.tool].motion : null;
  /** The light as it stands on the stage at this moment. */
  const now = () => pictureOf(state, motion?.on ? eased(motion.ease, clock.get().at) : 0);
  const still = pictureOf(state, 0);
  const conic = still.layers.some((layer) => layer.type === "conic");
  const name = (ending: string) => fileName(`${state.tool}-${size.w}x${size.h}`, ending);
  /** The same picture in the size of a button. */
  const small = (w: number, h: number): CSSProperties => {
    const share = SMALL / Math.max(w, h);
    const [width, height] = [w * share, h * share];
    return { width, height, backgroundColor: still.base, backgroundImage: layersCss(still.layers), ...(still.cut ? { clipPath: `path("${still.cut(width, height, share)}")` } : { borderRadius: 5 }) };
  };

  const make = async (): Promise<Blob> => {
    job.current?.abort();
    const mine = new AbortController();
    job.current = mine;
    setShare(0);
    try {
      const { cut, ...light } = now();
      return await makePng({ ...light, clip: cut?.(size.w, size.h), width: size.w, height: size.h, dither }, (done) => job.current === mine && setShare(done), mine.signal);
    } finally {
      if (job.current === mine) {
        job.current = null;
        setShare(null);
      }
    }
  };
  const png = async () => {
    try {
      save(await make(), name("png"));
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) toast.error("The image could not be created. Try a smaller size.");
    }
  };
  const svg = () => {
    const { layers, cut, ...rest } = now();
    const text = layersToSvg(layers, size.w, size.h, { ...rest, clip: cut?.(size.w, size.h) });
    if (text) save(new Blob([text], { type: "image/svg+xml" }), name("svg"));
  };
  const busy = share !== null;
  const number = (value: number) => value.toLocaleString(locale());
  return (
    <Plate title="Export image">
      <ul className="sizes">
        {SIZES.map((one) => (
          <li key={one.name}>
            <button type="button" aria-pressed={one.w === size.w && one.h === size.h} onClick={() => setSize({ w: one.w, h: one.h })}>
              <span className="size-small" aria-hidden="true" data-preview="">
                <span style={small(one.w, one.h)} />
              </span>
              {one.name}
            </button>
          </li>
        ))}
      </ul>
      <div className="plate-row">
        <label className="named">
          <span>Width in pixels</span>
          <NumberField value={size.w} min={LEAST} max={MOST} onChange={(w) => setSize((before) => ({ ...before, w: Math.round(w) }))} />
        </label>
        <label className="named">
          <span>Height in pixels</span>
          <NumberField value={size.h} min={LEAST} max={MOST} onChange={(h) => setSize((before) => ({ ...before, h: Math.round(h) }))} />
        </label>
      </div>
      <Toggle label="Dithering" checked={dither} hint="Hides the stripes in PNG files that faint gradients would show. The file gets larger." onChange={setDither} />
      {motion?.on ? <p className="hint">A picture stands still. It shows the moment that is on the stage now.</p> : null}
      <div className="plate-row">
        {busy ? (
          <div className="working">
            <progress max={1} value={share} aria-label={t("Rendering…")} />
            <span translate="no">{Math.round(share * 100)}%</span>
            <button type="button" className="btn-quiet" onClick={(event) => once(event, () => job.current?.abort())}>
              Cancel
            </button>
          </div>
        ) : (
          <>
            <button type="button" className="btn" onClick={(event) => once(event, () => void png())}>
              Download PNG
            </button>
            <button type="button" className="btn-quiet" disabled={conic} onClick={(event) => once(event, svg)}>
              Download SVG
            </button>
            <SendMenu className="btn-quiet" iconSize={18} like={{ name: name("png"), type: "image/png" }} make={async () => [new File([await make()], name("png"), { type: "image/png" })]} />
          </>
        )}
      </div>
      {conic ? <p className="hint">SVG has no conic gradients. Use the PNG instead.</p> : null}
      {/* One takes the place of the other, so that the fields above stay where they are while somebody types. */}
      {size.w * size.h > LARGE ? (
        <p className="hint">{t("{count} million pixels are too many for some phones.", { count: number(Math.round((size.w * size.h) / 1e6)) })}</p>
      ) : null}
      {conic ? null : (
        <p className="hint">The image is drawn on your device at the exact pixel size you choose.</p>
      )}
    </Plate>
  );
}
