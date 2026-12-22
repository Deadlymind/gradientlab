"use client";

import { MoveHorizontal } from "lucide-react";
import Link from "next/link";
import { type CSSProperties, type PointerEvent, useEffect, useRef, useState } from "react";
import { meshCss } from "@/engine/designs";
import { gradientCss } from "@/engine/gradient";
import { encodeShare } from "@/engine/state";
import { type Readings, readPicture } from "@/engine/work";
import { t } from "@/i18n";
import { toast, useIntake } from "@/kit";
import { type OpenedPicture, openPicture } from "@/ui/open-picture";
import { Segmented } from "@/ui/Segmented";
import { useLocale } from "@/use-locale";

type Kind = "gradient" | "mesh";
type Shown = { readings: Readings; picture: OpenedPicture | null };

const EXAMPLE = { width: 1800, height: 1125 };
/** So much of the width shows the picture at first: in the example the sun is still in it. */
const START = 71;

/** A picture, and the gradient that the engine has found in it, in the same place at the same size. */
export function FromPicture({ example }: { example: Readings }) {
  useLocale();
  const [{ readings, picture }, setShown] = useState<Shown>({ readings: example, picture: null });
  const [kind, setKind] = useState<Kind>("gradient");
  const [split, setSplit] = useState(START);
  const [busy, setBusy] = useState(false);
  const dragging = useRef(false);
  const job = useRef<AbortController | null>(null);
  const url = picture?.url;
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => () => job.current?.abort(), []);

  const read = async (file: File) => {
    job.current?.abort();
    const mine = new AbortController();
    job.current = mine;
    setBusy(true);
    try {
      const opened = await openPicture(file);
      try {
        const found = await readPicture(opened.pixels, "auto", mine.signal);
        if (found) {
          setShown({ readings: found, picture: opened });
          setSplit(START);
        } else {
          URL.revokeObjectURL(opened.url);
          toast.error("This picture is completely transparent, so there is no colour to read.");
        }
      } catch (error) {
        URL.revokeObjectURL(opened.url);
        if ((error as Error).name !== "AbortError") toast.error("The colours of this picture could not be read.");
      }
    } catch {
      toast.error("This picture could not be opened.", { description: "It may be damaged, or in a format that this browser does not know." });
    } finally {
      if (job.current === mine) setBusy(false);
    }
  };
  const intake = useIntake({ accept: "image/*,.png,.jpg,.jpeg,.webp,.avif,.gif,.svg", dropText: t("Drop to read its colours"), onFiles: ([file]) => void read(file) });

  const { gradient, mesh } = readings;
  const share = kind === "gradient" ? ({ tool: "gradient", data: gradient.design } as const) : ({ tool: "mesh", data: mesh.design } as const);
  const light: CSSProperties = kind === "gradient" ? { backgroundImage: gradientCss(gradient.design) } : { backgroundColor: mesh.design.base, backgroundImage: meshCss(mesh.design) };
  const colours = kind === "gradient" ? gradient.design.layers[0].stops : mesh.design.blobs;
  const { width, height } = picture ?? EXAMPLE;

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setSplit(Math.round(Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100)) * 10) / 10);
  };
  return (
    <section className="lens" aria-busy={busy}>
      {intake.field}
      <div
        className="lens-stage"
        dir="ltr"
        style={{ "--split": `${split}%`, "--ratio": width / height } as CSSProperties}
        onPointerDown={(event) => {
          if (event.button) return;
          dragging.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          follow(event);
        }}
        onPointerMove={(event) => {
          if (dragging.current) follow(event);
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        <div className="lens-fit" style={light} />
        <div className="lens-half">
          {/* eslint-disable @next/next/no-img-element -- a static export has no image server, and an own picture is a blob */}
          {picture ? (
            <img className="lens-fit" src={picture.url} alt={t("Your picture")} draggable={false} />
          ) : (
            <img className="lens-fit" src="/home/ridges-1800.webp" srcSet="/home/ridges-900.webp 900w, /home/ridges-1800.webp 1800w" sizes="100vw" width={EXAMPLE.width} height={EXAMPLE.height} alt={t("Misty mountain ridges at dawn")} loading="lazy" draggable={false} />
          )}
          {/* eslint-enable @next/next/no-img-element */}
        </div>
        <input className="lens-slider" type="range" min={0} max={100} step={1} value={split} onChange={(event) => setSplit(Number(event.target.value))} aria-label={t("Compare the picture with its gradient")} aria-valuetext={t("{percent}% picture", { percent: Math.round(split) })} />
        <span className="lens-line" aria-hidden="true">
          <span className="lens-grip">
            <MoveHorizontal size={22} />
          </span>
        </span>
      </div>
      <div className="lens-plate">
        <h2>Take the light out of a picture</h2>
        <p>Give the lab a photo and it finds the direction of the light and the few colours that rebuild it best.</p>
        <Segmented
          label={t("What to read")}
          value={kind}
          options={[
            { value: "gradient", label: "Gradient" },
            { value: "mesh", label: "Mesh" },
          ]}
          onChange={setKind}
        />
        <ul className="lens-colours" translate="no">
          {colours.map(({ id, color }) => (
            <li key={id} style={{ "--paint": color } as CSSProperties}>
              {kind === "gradient" ? color : <span className="sr">{color}</span>}
            </li>
          ))}
        </ul>
        <div className="hero-acts">
          <button type="button" className="btn" onClick={intake.pick} disabled={busy}>
            {busy ? "Reading the colours…" : "Use your own picture"}
          </button>
          <Link className="btn-quiet" href={`/lab/#d=${encodeShare(share)}`}>
            Open it in the lab
          </Link>
        </div>
      </div>
    </section>
  );
}
