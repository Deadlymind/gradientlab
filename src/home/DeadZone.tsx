"use client";

import Link from "next/link";
import { type CSSProperties, type PointerEvent, useMemo, useRef, useState } from "react";
import { makeGradient, makeLayer, makeStop } from "@/engine/gradient";
import { encodeShare } from "@/engine/state";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { PAIRS, WAYS, WAY_NAMES, onTheWay, ribbon } from "./zone";

export function DeadZone() {
  useLocale();
  const [[from, to], setPair] = useState<readonly [string, string]>(PAIRS[0]);
  const [at, setAt] = useState(50);
  const dragging = useRef(false);
  const ribbons = useMemo(() => WAYS.map((space) => ({ space, shape: ribbon(from, to, space), paint: `linear-gradient(90deg${space === "srgb" ? "" : ` in ${space}`}, ${from}, ${to})` })), [from, to]);
  const here = WAYS.map((space) => onTheWay(from, to, at / 100, space));
  const href = useMemo(() => `/lab/#d=${encodeShare({ tool: "gradient", data: makeGradient([makeLayer({ id: "zone", angle: 90, space: "oklch", stops: [{ ...makeStop(from, 0), id: "from" }, { ...makeStop(to, 100), id: "to" }] })]) })}`, [from, to]);

  const follow = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    setAt(Math.round(Math.min(100, Math.max(0, ((event.clientX - box.left) / box.width) * 100)) * 10) / 10);
  };
  return (
    <section className="zone">
      <div className="zone-words">
        <h2>Most blends lose their colour halfway</h2>
        <div>
          <p>Browsers mix two colours in sRGB unless told otherwise, and opposite colours meet in grey. Each ribbon below is as thick as its colour is strong. Drag the line to compare.</p>
          <Link className="btn" href={href}>
            Open the full blend in the lab
          </Link>
        </div>
      </div>
      <div
        className="zone-stage"
        dir="ltr"
        style={{ "--at": `${at}%` } as CSSProperties}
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
        {ribbons.map(({ space, shape, paint }, i) => (
          <div key={space} className="zone-row">
            <p className="zone-caption">
              <b translate="no">{WAY_NAMES[space]}</b>
              <span dir="auto">{t("{percent}% of its strength", { percent: Math.round(here[i].strength * 100) })}</span>
              <span className="zone-hex" translate="no">
                {here[i].hex}
              </span>
            </p>
            <div className="zone-band">
              <div className="zone-ribbon" style={{ backgroundColor: from, backgroundImage: paint, clipPath: shape }} />
              <span className="zone-lamp" style={{ background: here[i].hex }} />
            </div>
          </div>
        ))}
        <input className="zone-slider" type="range" min={0} max={100} step={0.5} value={at} onChange={(event) => setAt(Number(event.target.value))} aria-label={t("Place between the two colours")} aria-valuetext={t("{percent}% of the way", { percent: Math.round(at) })} />
        <span className="zone-line" aria-hidden="true" />
      </div>
      <div className="zone-pairs">
        <fieldset>
          <legend>Try another pair</legend>
          {PAIRS.map((pair, i) => (
            <label key={pair.join()} className="split" style={{ "--from": pair[0], "--to": pair[1] } as CSSProperties}>
              <input type="radio" name="zone-pair" checked={pair[0] === from && pair[1] === to} onChange={() => setPair(pair)} aria-label={t("Pair {number}", { number: i + 1 })} />
            </label>
          ))}
        </fieldset>
        <label className="paint">
          <span>First colour</span>
          <input type="color" value={from} onChange={(event) => setPair([event.target.value, to])} />
        </label>
        <label className="paint">
          <span>Second colour</span>
          <input type="color" value={to} onChange={(event) => setPair([from, event.target.value])} />
        </label>
      </div>
    </section>
  );
}
